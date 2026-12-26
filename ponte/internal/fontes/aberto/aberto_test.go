package aberto

import (
	"testing"

	"firmopolis/ponte/internal/mascara"
	"firmopolis/ponte/internal/mundo"
)

func TestNormalizarAbertoValidoEMascarado(t *testing.T) {
	corpo := []byte(`{
		"sessao_id": "cursor-api-1",
		"nome": "Cursor · Backend",
		"projeto": "Checkout",
		"estado": "trabalhando",
		"ferramenta": "Testes",
		"alvo": "rodando com token=sk-1234567890abcdef123456",
		"inicio": true
	}`)
	sinais, err := NormalizarAberto(corpo, "")
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if len(sinais) != 1 {
		t.Fatalf("esperado 1 sinal, veio %d", len(sinais))
	}
	s := sinais[0]
	if s.Fonte != mundo.ProvedorAberto || s.SessaoID != "cursor-api-1" || s.Estado != mundo.Ocupado {
		t.Fatalf("sinal inesperado: %+v", s)
	}
	if s.Nome != "Cursor · Backend" || s.Projeto != "Checkout" || !s.Inicio {
		t.Fatalf("metadados inesperados: %+v", s)
	}
	if s.Alvo == "" || s.Alvo != "rodando com token="+mascara.Marca {
		t.Fatalf("segredo não mascarado no alvo: %q", s.Alvo)
	}
}

func TestNormalizarAbertoEstadosESaida(t *testing.T) {
	casos := map[string]struct {
		estado mundo.Estado
		fim    bool
	}{
		"aprovacao": {mundo.EsperandoPermissao, false},
		"pergunta":  {mundo.EsperandoResposta, false},
		"livre":     {mundo.Ocioso, false},
		"erro":      {mundo.Erro, false},
		"saiu":      {"", true},
	}
	for entrada, esp := range casos {
		sinais, err := NormalizarAberto([]byte(`{"sessao_id":"ag-1","estado":"`+entrada+`"}`), "")
		if err != nil {
			t.Fatalf("%s: erro inesperado: %v", entrada, err)
		}
		if sinais[0].Estado != esp.estado || sinais[0].Fim != esp.fim {
			t.Fatalf("%s: obtido (%q, %v), esperado (%q, %v)", entrada, sinais[0].Estado, sinais[0].Fim, esp.estado, esp.fim)
		}
	}
}

func TestNormalizarAbertoRecusaInvalido(t *testing.T) {
	for _, corpo := range []string{
		`{}`,
		`{"sessao_id":"com espaco","estado":"ocupado"}`,
		`{"sessao_id":"ok","estado":"desconhecido"}`,
		`{"sessao_id":"../etc","estado":"ocupado"}`,
	} {
		if _, err := NormalizarAberto([]byte(corpo), ""); err == nil {
			t.Fatalf("esperava erro para %s", corpo)
		}
	}
}
