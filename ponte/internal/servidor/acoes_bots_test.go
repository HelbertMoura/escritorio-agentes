package servidor

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"firmopolis/ponte/internal/acoesbots"
	"github.com/coder/websocket"
)

func TestBotsSomenteNaSessaoAutorizada(t *testing.T) {
	var envios atomic.Int32
	prov := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		envios.Add(1)
		fmt.Fprint(w, `{"thread":"segredo-da-conversa","reply":"Recebi!"}`)
	}))
	defer prov.Close()
	dir := t.TempDir()
	destino := acoesbots.Destino{Provedor: "MausBot", Nome: "Pesquisa", URL: prov.URL + "/hooks/api/bots/123/messages", Chave: strings.Repeat("q", 36)}
	cfg := acoesbots.Config{Origem: origemApp, Destinos: []acoesbots.Destino{destino}}
	if err := acoesbots.Gravar(dir, cfg); err != nil {
		t.Fatal(err)
	}
	arquivo := filepath.Join(dir, acoesbots.Arquivo)
	const outra = "https://outro.exemplo.org"
	a := subir(t, Opcoes{Origens: func() []string { return []string{origemApp, outra} }, AcoesBots: func() string { return arquivo }}, true)
	abrir := func(origem string) *websocket.Conn {
		c, _, err := a.conectarNavegador(t, origem, Subprotocolo, "token."+tokenTeste)
		if err != nil {
			t.Fatal(err)
		}
		return c
	}
	pedir := func(c *websocket.Conn, tipo, alvo, esperado string) map[string]any {
		escrever(t, c, fmt.Sprintf(`{"v":1,"id":"0123456789abcdef","tipo":"bots_%s","acao":"%s","texto":"teste"}`, tipo, alvo))
		m := lerTipo(t, c, "bots_resultado")
		b, _ := json.Marshal(m)
		if strings.Contains(string(b), destino.Chave) || strings.Contains(string(b), destino.URL) || strings.Contains(string(b), "segredo-da-conversa") {
			t.Fatal("vazou dado privado")
		}
		if m["estado"] != esperado {
			t.Fatalf("%s, veio %v", esperado, m["estado"])
		}
		return m
	}
	pedir(abrir(outra), "listar", "", "desligado")
	c := abrir(origemApp)
	m := pedir(c, "listar", "", "pronto")
	id := m["destinos"].([]any)[0].(map[string]any)["id"].(string)
	pedir(abrir(origemApp), "enviar", id, "desligado")
	pedir(c, "enviar", id, "resposta")
	if err := os.Remove(arquivo); err != nil {
		t.Fatal(err)
	}
	pedir(c, "enviar", id, "desligado")
	if envios.Load() != 1 {
		t.Fatal("envio fora da sessão")
	}
}

func TestDebateRestrito(t *testing.T) {
	dir := t.TempDir()
	const outra = "https://outra.exemplo.org"
	cfg := acoesbots.Config{Origem: origemApp, ModeloLocal: "teste:1b"}
	if err := acoesbots.Gravar(dir, cfg); err != nil {
		t.Fatal(err)
	}
	a := subir(t, Opcoes{Origens: func() []string { return []string{origemApp, outra} }, AcoesBots: func() string { return filepath.Join(dir, acoesbots.Arquivo) }}, true)
	// Nenhuma conexão ao Ollama, mesmo se o desenvolvedor já tiver um modelo instalado.
	a.s.debateAtivo.Store(true)
	for origem, esperado := range map[string]string{outra: "desligado", origemApp: "ocupado"} {
		c, _, err := a.conectarNavegador(t, origem, Subprotocolo, "token."+tokenTeste)
		if err != nil {
			t.Fatal(err)
		}
		escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_preparar","texto":"indevido"}`)
		if lerTipo(t, c, "bots_resultado")["estado"] != "invalido" {
			t.Fatal("preparo com texto")
		}
		escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_preparar"}`)
		if lerTipo(t, c, "bots_resultado")["estado"] != esperado {
			t.Fatal("preparo sem autorização ou concorrente")
		}
		escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_debater","texto":"pauta privada"}`)
		if lerTipo(t, c, "bots_resultado")["estado"] != esperado {
			t.Fatal("debate curto sem autorização ou concorrente")
		}
		escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_debater","acao":"duas_rodadas","texto":"pauta privada"}`)
		m := lerTipo(t, c, "bots_resultado")
		if m["estado"] != esperado || m["texto"] != nil || m["destinos"] != nil {
			t.Fatal("resposta inesperada")
		}
	}
}

// O que o navegador recebe do perfil é só o nome fixo dos provedores: uma chave colada no
// lugar do modelo não vai para a tela.
func TestPerfilNaoExpoeSegredoNaTela(t *testing.T) {
	dir := t.TempDir()
	const segredo = "CHAVE_COLADA_NO_LUGAR_DO_MODELO"
	cfg := acoesbots.Config{Origem: origemApp, Externo: &acoesbots.Perfil{Lia: "minimax:" + segredo, Bento: "codex"}}
	if err := acoesbots.Gravar(dir, cfg); err != nil {
		t.Fatal(err)
	}
	a := subir(t, Opcoes{Origens: func() []string { return []string{origemApp} }}, true)
	a.s.op.AcoesBots = func() string { return filepath.Join(dir, acoesbots.Arquivo) }
	c, _, err := a.conectarNavegador(t, origemApp, Subprotocolo, "token."+tokenTeste)
	if err != nil {
		t.Fatal(err)
	}
	escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_perfil"}`)
	m := lerTipo(t, c, "bots_resultado")
	if m["estado"] != "perfil" || m["texto"] != "Lia · MiniMax / Bento · Codex" {
		t.Fatalf("o perfil na tela não pode levar o texto do motor: %v", m)
	}
}

// Exercita a carga pelo WebSocket da ponte sem consultar a configuração de uso.
func TestPreparoReal(t *testing.T) {
	modelo := os.Getenv("PONTE_TESTE_OLLAMA")
	if modelo == "" {
		t.Skip("defina PONTE_TESTE_OLLAMA para carregar um modelo instalado")
	}
	dir := t.TempDir()
	if err := acoesbots.Gravar(dir, acoesbots.Config{Origem: origemApp, ModeloLocal: modelo}); err != nil {
		t.Fatal(err)
	}
	a := subir(t, Opcoes{Origens: func() []string { return []string{origemApp} }, AcoesBots: func() string { return filepath.Join(dir, acoesbots.Arquivo) }}, true)
	c, _, err := a.conectarNavegador(t, origemApp, Subprotocolo, "token."+tokenTeste)
	if err != nil {
		t.Fatal(err)
	}
	escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"bots_preparar"}`)
	ctx, cancelar := context.WithTimeout(context.Background(), 305*time.Second)
	defer cancelar()
	for _, estado := range []string{"preparando", "preparado"} {
		for {
			_, dados, err := c.Read(ctx)
			if err != nil {
				t.Fatal(err)
			}
			var r retornoBot
			if json.Unmarshal(dados, &r) != nil || r.Tipo != "bots_resultado" {
				continue
			}
			if r.ID != "0123456789abcdef" || r.Estado != estado || r.Texto != "" {
				t.Fatalf("esperava %s, veio %s", estado, r.Estado)
			}
			break
		}
	}
}

func TestPerfilExternoPorSessao(t *testing.T) {
	dir := t.TempDir()
	cfg := acoesbots.Config{Origem: origemApp, Externo: &acoesbots.Perfil{Lia: "codex", Bento: "agy"}}
	gravar := func() {
		if err := acoesbots.Gravar(dir, cfg); err != nil {
			t.Fatal(err)
		}
	}
	gravar()
	a := subir(t, Opcoes{Origens: func() []string { return []string{origemApp} }, AcoesBots: func() string { return filepath.Join(dir, acoesbots.Arquivo) }}, true)
	a.s.debateAtivo.Store(true)
	c, _, err := a.conectarNavegador(t, origemApp, Subprotocolo, "token."+tokenTeste)
	if err != nil {
		t.Fatal(err)
	}
	conferir := func(tipo, esperado string) {
		escrever(t, c, `{"v":1,"id":"0123456789abcdef","tipo":"`+tipo+`","acao":"curto"}`)
		m := lerTipo(t, c, "bots_resultado")
		if m["estado"] != esperado || esperado == "perfil" && m["texto"] != cfg.Externo.Rotulo() {
			t.Fatal(tipo, m["estado"])
		}
	}
	conferir("bots_debater", "desligado")
	conferir("bots_externo", "desligado")
	conferir("bots_perfil", "perfil")
	cfg.Externo.Bento = "claude"
	gravar()
	conferir("bots_externo", "desligado")
	conferir("bots_perfil", "perfil")
	conferir("bots_externo", "ocupado")
	conferir("bots_externo", "desligado")
}
