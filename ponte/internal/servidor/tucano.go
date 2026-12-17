package servidor

import (
	"context"
	"reflect"

	"firmopolis/ponte/internal/fontes/tucano"
	"firmopolis/ponte/internal/mundo"
)

// Os tucaninhos não passam pelo registro (não têm processo, sessão nem terminal): o leitor
// entrega o conjunto inteiro, e aqui ele vira as mesmas mensagens dos outros moradores. Eles
// nunca viram pedido de terminal. As respostas privadas têm um relé próprio.

func init() { tucano.Versao = Versao }

// lerTucano liga o leitor (fora da demonstração). O HTTP roda na goroutine dele, nunca no
// consumidor único; com a fila cheia, o resultado se perde e o leitor o entrega de novo.
func (s *Servidor) lerTucano(ctx context.Context) {
	if s.op.Tucano == nil || s.demo != nil {
		return
	}
	op := tucano.Opcoes{Config: s.op.Tucano, Passo: s.op.TucanoPasso, PassoEquipe: s.op.TucanoEquipe, Fora: s.op.TucanoFora}
	tucano.Rodar(ctx, op, func(r tucano.Resultado) bool { return s.enfileirar(func() { s.definirTucano(r) }) })
}

// definirTucano troca o Ninho. Um quadro novo confirma a cobertura mesmo quando os IDs
// mudam mas o workspace e os números permanecem iguais.
func (s *Servidor) definirTucano(r tucano.Resultado) {
	s.mu.Lock()
	defer s.mu.Unlock()
	antes := s.tucano
	s.tucano = r
	sumiram := map[string]mundo.Morador{}
	for _, m := range antes.Moradores {
		sumiram[m.ID] = m
	}
	mudouComposicao := false
	for _, m := range r.Moradores {
		velho, ok := sumiram[m.ID]
		mudouComposicao = mudouComposicao || !ok
		if !ok || !reflect.DeepEqual(velho, m) {
			s.publicar(&m, "")
		}
		delete(sumiram, m.ID)
	}
	for _, m := range antes.Moradores { // na ordem de antes, não na do mapa
		if _, saiu := sumiram[m.ID]; saiu {
			mudouComposicao = true
			s.publicar(nil, m.ID)
		}
	}
	if !reflect.DeepEqual(antes.Workspace, r.Workspace) || antes.Cobertura != r.Cobertura ||
		(mudouComposicao && r.Cobertura.Estado != "") {
		s.transmitir(s.snapshot())
	}
}
