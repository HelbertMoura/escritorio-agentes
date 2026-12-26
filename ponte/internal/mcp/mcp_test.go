package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"

	"firmopolis/ponte/internal/fontes/aberto"
	"firmopolis/ponte/internal/mundo"
)

type clienteFalso struct {
	eventos []aberto.Evento
	resumo  Resumo
}

func (c *clienteFalso) EnviarEvento(_ context.Context, ev aberto.Evento) error {
	c.eventos = append(c.eventos, ev)
	return nil
}

func (c *clienteFalso) LerResumo(_ context.Context) (Resumo, error) {
	return c.resumo, nil
}

func TestServidorMCPCicloCompleto(t *testing.T) {
	cli := &clienteFalso{
		resumo: Resumo{
			Moradores: []mundo.Morador{
				{ID: "ponte_aberta:ag1", Nome: "Cursor · API", Provedor: mundo.ProvedorAberto, Estado: mundo.EsperandoPermissao, Projeto: "Checkout"},
			},
		},
	}
	entrada := strings.Join([]string{
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"firmopolis_entrar","arguments":{"sessao_id":"bot-1","nome":"Bot CI","projeto":"API","ferramenta":"Testes"}}}`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"firmopolis_pedir_atencao","arguments":{"sessao_id":"bot-1","tipo":"aprovacao","motivo":"Liberar deploy"}}}`,
		`{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"firmopolis_listar_pendentes","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"firmopolis_sair","arguments":{"sessao_id":"bot-1"}}}`,
	}, "\n") + "\n"

	var saida bytes.Buffer
	if err := Servir(context.Background(), strings.NewReader(entrada), &saida, cli); err != nil {
		t.Fatalf("erro ao servir MCP: %v", err)
	}
	linhas := strings.Split(strings.TrimSpace(saida.String()), "\n")
	if len(linhas) != 6 {
		t.Fatalf("esperadas 6 respostas (notificação sem resposta), vieram %d: %s", len(linhas), saida.String())
	}
	if len(cli.eventos) != 3 {
		t.Fatalf("esperados 3 eventos enviados, vieram %d", len(cli.eventos))
	}
	if cli.eventos[0].Inicio != true || cli.eventos[1].Estado != "esperando_permissao" || cli.eventos[2].Estado != "saiu" {
		t.Fatalf("sequência de eventos inesperada: %+v", cli.eventos)
	}
	var respPendentes struct {
		Result struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(linhas[4]), &respPendentes); err != nil {
		t.Fatalf("resposta pendentes inválida: %v", err)
	}
	if !strings.Contains(respPendentes.Result.Content[0].Text, "Cursor · API") {
		t.Fatalf("esperava Cursor · API nas pendências: %q", respPendentes.Result.Content[0].Text)
	}
}
