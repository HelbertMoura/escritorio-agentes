package acoesbots

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestMotores(t *testing.T) {
	if apis["go"].url != "https://opencode.ai/inference/go/openai/v1/chat/completions" {
		t.Fatal("rota de compatibilidade do Go incorreta")
	}
	for _, par := range [][2]string{{"openai", "gemini"}, {"go", "minimax"}} {
		perfil := Perfil{par[0] + ":modelo-a", par[1] + ":modelo-b"}
		for _, prov := range par {
			t.Setenv(apis[prov].chave, "teste-"+prov)
		}
		if !perfil.Valido("") || perfil.Disponivel() != nil {
			t.Fatal("perfil indisponível")
		}
		for _, revogar := range []bool{false, true} {
			n, publicadas := 0, 0
			cliente := &http.Client{Transport: transporteTeste(func(r *http.Request) (*http.Response, error) {
				prov := par[n%2]
				var req struct {
					Model    string
					Messages []struct{ Content string }
				}
				if r.Method != "POST" || r.URL.String() != apis[prov].url || r.Header.Get("Authorization") != "Bearer teste-"+prov || json.NewDecoder(r.Body).Decode(&req) != nil || req.Model != []string{"modelo-a", "modelo-b"}[n%2] || len(req.Messages) != 2 || !strings.Contains(req.Messages[1].Content, "questão") {
					t.Fatal("motor, chave ou pauta incorretos")
				}
				if n > 0 && !strings.Contains(req.Messages[1].Content, fmt.Sprint("fala", n)) {
					t.Fatal("turno anterior ausente")
				}
				n++
				texto := fmt.Sprint("fala", n)
				if n == 5 {
					texto = `{"verificar":"Conferir a entrega","responsavel":""}`
				}
				return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(fmt.Sprintf(`{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":%q}}]}`, texto)))}, nil
			})}
			err := executarDebate(context.Background(), cliente, "", "questão", true, perfil, func() bool { return !revogar || n < 2 }, func(estado, fala string) bool { publicadas++; return true })
			if revogar && (err == nil || n != 2 || publicadas != 1) || !revogar && (err != nil || publicadas != 5) {
				t.Fatal(n, publicadas, err)
			}
		}
	}
}

// O rótulo do perfil nunca devolve o texto digitado no arquivo: uma chave colada no lugar do
// modelo não pode aparecer no navegador.
func TestRotuloNaoEcoaOMotor(t *testing.T) {
	for _, c := range []struct {
		perfil Perfil
		quero  string
	}{
		{Perfil{"minimax:CHAVE_COLADA_AQUI", "claude"}, "Lia · MiniMax / Bento · Claude Code"},
		{Perfil{"ollama", "openai:gpt-4o-mini"}, "Lia · Ollama / Bento · OpenAI"},
		{Perfil{"codex", "agy"}, "Lia · Codex / Bento · Antigravity CLI"},
		{Perfil{"gemini:CHAVE_COLADA_AQUI", "go:modelo"}, "Lia · Gemini / Bento · OpenCode Go"},
		{Perfil{"futuro:segredo", "codex"}, "Lia · outro / Bento · Codex"},
	} {
		if got := c.perfil.Rotulo(); got != c.quero {
			t.Errorf("veio %q, queria %q", got, c.quero)
		}
	}
}

func TestPerfilRestrito(t *testing.T) {
	for _, motor := range []string{"bash", "codex --help", "go:../fora", "gemini:AIzaTeste", "openai:sk-teste", "https://teste", "ollama"} {
		if (Perfil{motor, "codex"}).Valido("") {
			t.Fatal("aceitou motor indevido")
		}
	}
	for _, motor := range []string{"codex", "claude", "agy"} {
		args, stdin, err := comando(motor, "pauta privada")
		if err != nil || strings.Contains(strings.Join(args, " "), "pauta privada") || !strings.Contains(stdin, "pauta privada") {
			t.Fatal("entrada fora do stdin")
		}
	}
	if _, _, err := comando("bash", ""); err == nil {
		t.Fatal("executável arbitrário")
	}
	if s, err := respostaAgy([]byte(`{"event":"result","result":{"status":"SUCCESS","response":"ok"}}`)); err != nil || s != "ok" {
		t.Fatal("resultado agy")
	}
	if _, err := respostaAgy([]byte(`{"event":"result","result":{"status":"ERROR","response":"erro"}}`)); err == nil {
		t.Fatal("aceitou erro")
	}
}

func TestMotorCLIIsolado(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fixture de executável POSIX")
	}
	bin := t.TempDir()
	t.Setenv("PATH", bin)
	t.Setenv("OPENAI_API_KEY", "somente-ponte")
	t.Setenv("ANTHROPIC_API_KEY", "somente-ponte")
	for _, motor := range []string{"claude", "codex", "agy"} {
		script := `#!/bin/sh
set -eu
[ -z "${OPENAI_API_KEY-}${ANTHROPIC_API_KEY-}" ] || exit 1
case "$PWD" in */firmopolis-debate-*) ;; *) exit 2 ;; esac
case "$*" in *confidencial*) exit 3 ;; esac
entrada=$(/bin/cat)
case "$entrada" in *confidencial*) ;; *) exit 4 ;; esac
case "$0" in
 */agy) printf '%s\n' '{"event":"result","result":{"status":"SUCCESS","response":"resposta"}}' ;;
 *) printf 'resposta' ;;
esac
`
		if err := os.WriteFile(filepath.Join(bin, motor), []byte(script), 0700); err != nil {
			t.Fatal(err)
		}
		s, err := pedirCLI(context.Background(), motor, "Lia", "pauta confidencial")
		if err != nil || s != "resposta" {
			t.Fatal(motor, err)
		}
	}
	var b saidaCurta
	if _, err := io.Copy(&b, strings.NewReader(strings.Repeat("a", 1<<20+1))); err == nil {
		t.Fatal("saída sem limite")
	}
}
