package servidor

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"firmopolis/ponte/internal/decisao"
	"firmopolis/ponte/internal/mundo"
)

func TestPonteAbertaEventoEEstadoResumo(t *testing.T) {
	token := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	srv := Novo(Opcoes{Token: token, Passo: time.Hour})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go srv.Consumir(ctx)

	h := srv.Handler()
	corpo := []byte(`{"sessao_id":"cursor-1","nome":"Cursor · API","projeto":"Checkout","estado":"esperando_permissao","ferramenta":"Deploy","alvo":"staging","inicio":true}`)
	nonce := "0123456789abcdef0123456789abcdef"
	req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:47820/evento/aberto", bytes.NewReader(corpo))
	req.Host = "127.0.0.1:47820"
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Ponte-Nonce", nonce)
	req.Header.Set("X-Ponte-Assinatura", decisao.Assinar(token, []byte(nonce), decisao.Soma(corpo)))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("esperado 204, veio %d", rec.Code)
	}

	// Aguarda fila do consumidor processar.
	prazo := time.Now().Add(2 * time.Second)
	var achou bool
	for time.Now().Before(prazo) {
		getReq := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:47820/estado/resumo", nil)
		getReq.Host = "127.0.0.1:47820"
		getReq.Header.Set("Authorization", "Bearer "+token)
		getRec := httptest.NewRecorder()
		h.ServeHTTP(getRec, getReq)
		if getRec.Code != http.StatusOK {
			t.Fatalf("esperado 200 em /estado/resumo, veio %d", getRec.Code)
		}
		var resp struct {
			Moradores []mundo.Morador `json:"moradores"`
		}
		if err := json.Unmarshal(getRec.Body.Bytes(), &resp); err != nil {
			t.Fatalf("JSON inválido: %v", err)
		}
		for _, m := range resp.Moradores {
			if m.Provedor == mundo.ProvedorAberto && m.Nome == "Cursor · API" && m.Estado == mundo.EsperandoPermissao {
				achou = true
				break
			}
		}
		if achou {
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if !achou {
		t.Fatalf("morador da fonte aberta não apareceu em /estado/resumo")
	}

	// Origem de navegador e token inválido devem ser recusados em /estado/resumo.
	for _, caso := range []struct {
		nome   string
		auth   string
		origin string
	}{
		{"sem token", "", ""},
		{"token errado", "Bearer errado", ""},
		{"com origin", "Bearer " + token, "https://escritorio.devmaniacs.com.br"},
	} {
		r := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:47820/estado/resumo", nil)
		r.Host = "127.0.0.1:47820"
		if caso.auth != "" {
			r.Header.Set("Authorization", caso.auth)
		}
		if caso.origin != "" {
			r.Header.Set("Origin", caso.origin)
		}
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, r)
		if rr.Code != http.StatusForbidden {
			t.Fatalf("%s: esperado 403, veio %d", caso.nome, rr.Code)
		}
	}
}
