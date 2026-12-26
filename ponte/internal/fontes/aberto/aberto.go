// Package aberto normaliza eventos da Ponte Aberta Universal (CLI `ponte avisar`,
// servidor MCP `ponte mcp` ou integrações locais autenticadas em 127.0.0.1).
// Todo texto livre passa pelo mascaramento de segredos antes de entrar no mundo.
package aberto

import (
	"encoding/json"
	"errors"
	"strings"
	"unicode"

	"firmopolis/ponte/internal/mascara"
	"firmopolis/ponte/internal/mundo"
)

const (
	maxID         = 64
	maxNome       = 48
	maxProjeto    = 48
	maxFerramenta = 40
	maxAlvo       = 120
	maxEspera     = 40
)

// Evento é o contrato JSON aceito em POST /evento/aberto.
type Evento struct {
	SessaoID   string `json:"sessao_id"`
	Nome       string `json:"nome,omitempty"`
	Projeto    string `json:"projeto,omitempty"`
	Estado     string `json:"estado"` // ocupado | ocioso | esperando_permissao | esperando_resposta | erro | saiu
	Espera     string `json:"espera,omitempty"`
	Ferramenta string `json:"ferramenta,omitempty"`
	Alvo       string `json:"alvo,omitempty"`
	Cwd        string `json:"cwd,omitempty"`
	Inicio     bool   `json:"inicio,omitempty"`
}

func limparTexto(s string, max int) string {
	s = mascara.Mascarar(strings.TrimSpace(s))
	var b strings.Builder
	b.Grow(len(s))
	espaco := false
	n := 0
	for _, r := range s {
		if n >= max {
			break
		}
		if unicode.IsControl(r) || unicode.IsSpace(r) {
			if !espaco && b.Len() > 0 {
				b.WriteByte(' ')
				espaco = true
				n++
			}
			continue
		}
		b.WriteRune(r)
		espaco = false
		n++
	}
	return strings.TrimSpace(b.String())
}

func limparID(s string) string {
	s = strings.TrimSpace(s)
	if s == "" || len(s) > maxID {
		return ""
	}
	for _, r := range s {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_' || r == '.' || r == ':') {
			return ""
		}
	}
	return s
}

func traduzirEstado(e string) (mundo.Estado, bool, bool) {
	switch strings.ToLower(strings.TrimSpace(e)) {
	case "ocupado", "trabalhando", "working":
		return mundo.Ocupado, false, true
	case "ocioso", "livre", "idle":
		return mundo.Ocioso, false, true
	case "esperando_permissao", "aprovacao", "approval":
		return mundo.EsperandoPermissao, false, true
	case "esperando_resposta", "pergunta", "input":
		return mundo.EsperandoResposta, false, true
	case "erro", "error":
		return mundo.Erro, false, true
	case "saiu", "fim", "exit":
		return "", true, true
	default:
		return "", false, false
	}
}

// NormalizarAberto valida, mascara e converte um evento da Ponte Aberta em mundo.Sinal.
func NormalizarAberto(corpo []byte, terminalID string) ([]mundo.Sinal, error) {
	var ev Evento
	if err := json.Unmarshal(corpo, &ev); err != nil {
		return nil, err
	}
	id := limparID(ev.SessaoID)
	if id == "" {
		return nil, errors.New("sessao_id inválido")
	}
	estado, fim, ok := traduzirEstado(ev.Estado)
	if !ok {
		return nil, errors.New("estado inválido")
	}
	s := mundo.Sinal{
		Fonte:      mundo.ProvedorAberto,
		SessaoID:   id,
		TerminalID: terminalID,
		Nome:       limparTexto(ev.Nome, maxNome),
		Projeto:    limparTexto(ev.Projeto, maxProjeto),
		Estado:     estado,
		Espera:     limparTexto(ev.Espera, maxEspera),
		Ferramenta: limparTexto(ev.Ferramenta, maxFerramenta),
		Alvo:       limparTexto(ev.Alvo, maxAlvo),
		Cwd:        strings.TrimSpace(ev.Cwd),
		Inicio:     ev.Inicio,
		Fim:        fim,
	}
	return []mundo.Sinal{s}, nil
}
