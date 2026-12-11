package mausbot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Versao vai no User-Agent; o servidor da ponte a preenche com a dela.
var Versao = "dev"

const (
	prazoHTTP = 5 * time.Second
	maxCorpo  = 4 << 20
	// esperaMin e esperaMax limitam o retry-after do 429 e do 503 e o recuo das falhas.
	esperaMin = 5 * time.Second
	esperaMax = 5 * time.Minute

	maxNome = 40
)

var (
	// ErrTokenRecusado é o 401: o token foi revogado, nunca valeu, ou o servidor exige um e não há.
	ErrTokenRecusado = errors.New("mausbot: token recusado")
	// ErrNivel é a leitura recusada: 403, ou um endereço que não é de um OpenMausBot. Só muda com a config.
	ErrNivel = errors.New("mausbot: a leitura dos bots foi recusada")

	errFormato = errors.New("mausbot: resposta em formato inesperado")
)

// ErrEspera é o 429 ou o 503: nada antes de Depois.
type ErrEspera struct{ Depois time.Duration }

func (e ErrEspera) Error() string { return "mausbot: pediu para esperar " + e.Depois.String() }

// Bot é o que a ponte guarda de um bot; o resto da linha (título, descrição, tarefas, mensagens,
// transcrição, o texto da atividade) não entra em struct nenhuma.
type Bot struct {
	ID            string
	Nome          string
	Secao         string // o time
	Ocupado       bool
	EsperandoVoce bool
	EsperandoTime bool
}

// Cliente é o HTTP mínimo do OpenMausBot: um GET por chamada. Os erros trazem só frases da ponte e o
// código HTTP, nunca o corpo, os headers ou o texto do servidor.
type Cliente struct {
	c    Config
	http *http.Client
}

func NovoCliente(c Config) *Cliente {
	return &Cliente{c: c, http: &http.Client{Timeout: prazoHTTP,
		// nunca segue redirect: o token só vai ao host configurado
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}

// buscar é a lista fechada do que a ponte pede ao OpenMausBot: nada fora deste switch sai daqui.
func (c *Cliente) buscar(ctx context.Context, caminho string) ([]byte, error) {
	switch caminho {
	case "/api/health": // sonda pública: sem token
	case "/api/bots?messages=0": // a frota, sem transcrição
	default:
		return nil, errors.New("mausbot: chamada fora da lista")
	}
	pedido, err := http.NewRequestWithContext(ctx, http.MethodGet, c.c.URL+caminho, nil)
	if err != nil {
		return nil, errors.New("mausbot: endereço inválido")
	}
	if c.c.Token != "" && caminho != "/api/health" {
		pedido.Header.Set("Authorization", "Bearer "+c.c.Token)
	}
	pedido.Header.Set("Accept", "application/json")
	pedido.Header.Set("User-Agent", "firmopolis-ponte/"+Versao)
	resp, err := c.http.Do(pedido)
	if err != nil {
		return nil, errors.New("mausbot: sem resposta")
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusUnauthorized:
		return nil, ErrTokenRecusado
	case http.StatusForbidden:
		return nil, ErrNivel
	case http.StatusTooManyRequests, http.StatusServiceUnavailable:
		return nil, ErrEspera{min(EsperaHTTP(resp.Header.Get("Retry-After")), esperaMax)}
	default:
		return nil, fmt.Errorf("mausbot: respondeu %d", resp.StatusCode)
	}
	dados, err := io.ReadAll(io.LimitReader(resp.Body, maxCorpo+1))
	if err != nil {
		return nil, errors.New("mausbot: sem resposta")
	}
	if len(dados) > maxCorpo {
		return nil, errors.New("mausbot: resposta grande demais")
	}
	return dados, nil
}

// Iniciar confere que o endereço é de um OpenMausBot: a sonda pública devolve só o nome do app.
func (c *Cliente) Iniciar(ctx context.Context) error {
	dados, err := c.buscar(ctx, "/api/health")
	if err != nil {
		return err
	}
	var app struct {
		App string `json:"app"`
	}
	if json.Unmarshal(dados, &app) != nil {
		return errFormato
	}
	if app.App != "openmausbot" {
		return ErrNivel
	}
	return nil
}

// Bots lê a frota (GET /api/bots?messages=0). Só id, nome, time e os três sinais de presença são
// decodificados; o texto da atividade só vira o booleano "esperando você".
func (c *Cliente) Bots(ctx context.Context) ([]Bot, error) {
	dados, err := c.buscar(ctx, "/api/bots?messages=0")
	if err != nil {
		return nil, err
	}
	var bruto struct {
		Bots []struct {
			ID                  string `json:"id"`
			Name                string `json:"name"`
			Section             string `json:"section"`
			Activity            string `json:"activity"`
			Busy                bool   `json:"busy"`
			WaitingForTeammates bool   `json:"waitingForTeammates"`
		} `json:"bots"`
	}
	if json.Unmarshal(dados, &bruto) != nil {
		return nil, errFormato
	}
	bots := make([]Bot, 0, len(bruto.Bots))
	for _, b := range bruto.Bots {
		id := limpar(b.ID, maxNome)
		if id == "" {
			continue
		}
		nome := limpar(b.Name, maxNome)
		if nome == "" {
			nome = id
		}
		bots = append(bots, Bot{ID: id, Nome: nome, Secao: limpar(b.Section, maxNomeBand), Ocupado: b.Busy,
			EsperandoVoce: b.Activity == "waiting-on-you", EsperandoTime: b.WaitingForTeammates})
	}
	return bots, nil
}

// Testar confere o endereço (e o token, quando há) e conta os bots: é o que o setup roda.
func Testar(ctx context.Context, c Config) (bots int, err error) {
	cliente := NovoCliente(c)
	if err := cliente.Iniciar(ctx); err != nil {
		return 0, err
	}
	bs, err := cliente.Bots(ctx)
	return len(bs), err
}

// EsperaHTTP respeita os segundos ou a data do Retry-After. O cliente conserva seu teto de recuo.
func EsperaHTTP(valor string) time.Duration {
	const maxSegundos = math.MaxInt64 / int64(time.Second)
	s, err := strconv.ParseUint(valor, 10, 64)
	if err == nil || errors.Is(err, strconv.ErrRange) {
		return max(esperaMin, time.Duration(min(s, uint64(maxSegundos)))*time.Second)
	}
	if data, err := http.ParseTime(valor); err == nil {
		return max(esperaMin, time.Until(data))
	}
	return esperaMin
}

// limpar tira os controles e os espaços das pontas e corta em max runas.
func limpar(s string, max int) string {
	s = strings.TrimSpace(strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, s))
	if r := []rune(s); len(r) > max {
		s = strings.TrimSpace(string(r[:max]))
	}
	return s
}
