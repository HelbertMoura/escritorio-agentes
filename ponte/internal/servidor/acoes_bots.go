package servidor

import (
	"context"
	"crypto/rand"
	"regexp"
	"slices"
	"time"

	"firmopolis/ponte/internal/acoesbots"
)

// Uma lista é vinculada ao cliente e à configuração que ele viu. Nem nomes de
// moradores nem ids do espelho servem de endereço. A chave nunca integra a resposta.
type destinoBot struct {
	ID       string `json:"id"`
	Nome     string `json:"nome"`
	Provedor string `json:"provedor"`
}
type retornoBot struct {
	V        int          `json:"v"`
	Tipo     string       `json:"tipo"`
	ID       string       `json:"id"`
	Estado   string       `json:"estado"`
	Destinos []destinoBot `json:"destinos,omitempty"`
	Texto    string       `json:"texto,omitempty"`
}
type alvoBot struct {
	destino  acoesbots.Destino
	conversa acoesbots.Conversa
}
type sessaoBots struct {
	alvos    map[string]*alvoBot
	ultimoID string
	perfil   *acoesbots.Perfil
	consulta string
}

var idBot = regexp.MustCompile(`^[a-zA-Z0-9]{16,64}$`)

func (s *Servidor) acaoBot(ctx context.Context, sessao *sessaoBots, origem, tipo, id, alvo, texto string) retornoBot {
	r := retornoBot{V: 1, Tipo: "bots_resultado", Estado: "desligado"}
	if !idBot.MatchString(id) {
		return r
	}
	r.ID = id
	if origem == "" || s.op.Demo || s.op.AcoesBots == nil || s.op.Origens == nil || !slices.Contains(s.op.Origens(), origem) {
		return r
	}
	cfg, err := acoesbots.Ler(s.op.AcoesBots())
	if err != nil || cfg.Origem != origem {
		sessao.alvos = nil
		return r
	}
	if tipo == "bots_listar" {
		sessao.alvos = make(map[string]*alvoBot)
		for _, d := range cfg.Destinos {
			codigo := rand.Text()
			sessao.alvos[codigo] = &alvoBot{destino: d}
			r.Destinos = append(r.Destinos, destinoBot{codigo, d.Nome, d.Provedor})
		}
		r.Estado = "pronto"
		return r
	}
	a := sessao.alvos[alvo]
	if a == nil || !slices.Contains(cfg.Destinos, a.destino) {
		return r
	}
	if tipo == "bots_nova" && a.destino.Provedor == "MausBot" {
		a.conversa = acoesbots.Conversa{}
		r.Estado = "nova"
		return r
	}
	// Uma chamada por segundo na ponte inteira, sem bloquear o consumidor do mapa.
	agora := time.Now().UnixNano()
	antes := s.ultimaAcaoBot.Load()
	if id == sessao.ultimoID || agora-antes < int64(time.Second) || !s.ultimaAcaoBot.CompareAndSwap(antes, agora) {
		r.Estado = "ocupado"
		return r
	}
	sessao.ultimoID = id
	r.Estado, r.Texto = a.conversa.Executar(ctx, a.destino, tipo, id, texto)
	return r
}

// A leitura do socket continua durante a geração. Ao fechar o diálogo, o
// cancelamento da conexão interrompe a requisição em curso e os próximos turnos.
func (s *Servidor) iniciarDebate(ctx context.Context, cl *cliente, origem string, sessao *sessaoBots, id, texto, tipo, acao string) {
	publicar := func(estado, fala string) bool {
		select {
		case cl.fila <- codificar(retornoBot{V: 1, Tipo: "bots_resultado", ID: id, Estado: estado, Texto: fala}):
			return true
		default:
			cl.fechar()
			return false
		}
	}
	ler := func() acoesbots.Config {
		if ctx.Err() == nil && origem != "" && !s.op.Demo && s.op.AcoesBots != nil && s.op.Origens != nil && slices.Contains(s.op.Origens(), origem) {
			if cfg, err := acoesbots.Ler(s.op.AcoesBots()); err == nil && cfg.Origem == origem {
				return cfg
			}
		}
		return acoesbots.Config{}
	}
	cfg := ler()
	modelo := cfg.ModeloLocal
	preparar, externo := tipo == "bots_preparar", tipo == "bots_externo"
	segundaRodada := acao == "duas_rodadas"
	if (preparar || tipo == "bots_perfil") && texto != "" {
		publicar("invalido", "")
		return
	}
	if tipo == "bots_perfil" {
		sessao.perfil, sessao.consulta = cfg.Externo, id
		if cfg.Externo == nil {
			publicar("sem_perfil", "")
			return
		}
		publicar("perfil", cfg.Externo.Rotulo())
		return
	}
	if externo {
		perfil := sessao.perfil
		sessao.perfil = nil
		if perfil == nil || sessao.consulta != id || cfg.Externo == nil || *perfil != *cfg.Externo || (acao != "curto" && !segundaRodada) {
			publicar("desligado", "")
			return
		}
	} else if modelo == "" {
		publicar("desligado", "")
		return
	}
	if !s.debateAtivo.CompareAndSwap(false, true) {
		publicar("ocupado", "")
		return
	}
	go func() {
		defer s.debateAtivo.Store(false)
		autorizado := func() bool {
			atual := ler()
			return atual.Origem == origem && atual.ModeloLocal == modelo && (!externo || (atual.Externo != nil && *atual.Externo == *cfg.Externo))
		}
		if preparar {
			if !publicar("preparando", "") {
				return
			}
			if acoesbots.Preparar(ctx, modelo, autorizado) {
				publicar("preparado", "")
			} else if ctx.Err() == nil {
				publicar("indisponivel", "")
			}
			return
		}
		var err error
		if externo {
			err = acoesbots.DebaterExterno(ctx, modelo, texto, segundaRodada, *cfg.Externo, autorizado, publicar)
		} else {
			err = acoesbots.Debater(ctx, modelo, texto, segundaRodada, autorizado, publicar)
		}
		if err != nil && ctx.Err() == nil {
			publicar("indisponivel", "")
		}
	}()
}
