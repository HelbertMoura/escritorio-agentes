package servidor

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestTucanoReleArquivoEOpcaoHTTPS(t *testing.T) {
	pasta := t.TempDir()
	c := ConfigTucanoRele{"https://firmopolis.test", strings.Repeat("ab", 32)}
	if err := GravarTucanoRele(pasta, c); err != nil {
		t.Fatal(err)
	}
	if volta, ok := LerTucanoRele(pasta); !ok || c != volta {
		t.Fatal("configuração não recuperada")
	}
	if os.PathSeparator == '/' {
		arquivo := filepath.Join(pasta, ArquivoTucanoRele)
		if info, err := os.Stat(arquivo); err != nil || info.Mode().Perm() != 0o600 {
			t.Fatal("arquivo do relé fora de 0600")
		}
		if err := os.Chmod(arquivo, 0o644); err != nil {
			t.Fatal(err)
		}
		if _, ok := LerTucanoRele(pasta); ok {
			t.Fatal("arquivo de relé que outros podem ler")
		}
	}
	for _, url := range []string{"http://127.0.0.1", "https://firmopolis.test/", "https://firmopolis.test/path",
		"https://firmopolis.test?#", "https://u:p@firmopolis.test", "https://firmopolis.test:443"} {
		if OrigemTucanoReleValida(url) {
			t.Fatalf("URL aceita: %s", url)
		}
	}
}

func TestTucanoReleTLSNaoRedirecionaNemMandaCookie(t *testing.T) {
	chave := strings.Repeat("ab", 32)
	var destino atomic.Int64
	target := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { destino.Add(1) }))
	defer target.Close()
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+chave || r.Header.Get("Origin") != "" || r.Header.Get("Cookie") != "" {
			t.Error("cabeçalho inesperado")
		}
		var d map[string]any
		if err := json.NewDecoder(r.Body).Decode(&d); err != nil {
			t.Error(err)
		}
		if r.URL.Path == rotaTucano+"retirar" {
			if len(d) != 1 || d["pronto"] != true || r.Header.Get("X-Tucano-DM") != "tucano:a" {
				t.Error("pedido de retirada inválido")
			}
			w.Header().Set("Retry-After", "30")
			w.WriteHeader(429)
			return
		}
		http.Redirect(w, r, target.URL, http.StatusTemporaryRedirect)
	}))
	defer srv.Close()

	cliente := clienteSemRedirect(time.Second)
	cliente.Transport = srv.Client().Transport // só aceita o certificado do servidor falso
	c := ConfigTucanoRele{srv.URL, chave}
	err := chamarTucanoRele(context.Background(), cliente, c, "retirar", map[string]any{"pronto": true}, &pedidoTucano{}, "tucano:a")
	if pausaRele(err) != 30*time.Second {
		t.Fatal(err)
	}
	err = chamarTucanoRele(context.Background(), cliente, c, "autorizar", map[string]any{"pedido_id": "teste"}, nil)
	var falha erroRele
	if !errors.As(err, &falha) || falha.status != 307 || destino.Load() != 0 {
		t.Fatal("relé seguiu redirecionamento")
	}
}
