package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"

	"firmopolis/ponte/internal/decisao"
	"firmopolis/ponte/internal/fontes/aberto"
	"firmopolis/ponte/internal/mcp"
	"firmopolis/ponte/internal/servidor"
)

type clienteLocalPonte struct {
	base  string
	token string
	http  *http.Client
}

func novoClienteLocal(porta int, token string) *clienteLocalPonte {
	return &clienteLocalPonte{
		base:  "http://127.0.0.1:" + strconv.Itoa(porta),
		token: token,
		http:  &http.Client{Timeout: 4 * time.Second},
	}
}

func (c *clienteLocalPonte) EnviarEvento(ctx context.Context, ev aberto.Evento) error {
	corpo, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/evento/aberto", bytes.NewReader(corpo))
	if err != nil {
		return err
	}
	nonce := novoNonce()
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Ponte-Nonce", nonce)
	req.Header.Set("X-Ponte-Assinatura", decisao.Assinar(c.token, []byte(nonce), decisao.Soma(corpo)))
	resp, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("ponte local inacessível em %s: %w", c.base, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		return fmt.Errorf("a ponte respondeu HTTP %d", resp.StatusCode)
	}
	return nil
}

func (c *clienteLocalPonte) LerResumo(ctx context.Context) (mcp.Resumo, error) {
	var out mcp.Resumo
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/estado/resumo", nil)
	if err != nil {
		return out, err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	resp, err := c.http.Do(req)
	if err != nil {
		return out, fmt.Errorf("ponte local inacessível em %s: %w", c.base, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return out, fmt.Errorf("a ponte respondeu HTTP %d", resp.StatusCode)
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&out); err != nil {
		return out, err
	}
	return out, nil
}

// avisar executa `ponte avisar` para qualquer script, CI ou agente externo anunciar estado na ponte local.
func avisar(args []string, saida io.Writer) error {
	fs := flag.NewFlagSet("avisar", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	porta := fs.Int("porta", servidor.PortaPadrao, "porta local da ponte")
	sessao := fs.String("sessao", "", "identificador da sessão/agente")
	nome := fs.String("nome", "", "nome exibido no escritório")
	projeto := fs.String("projeto", "", "nome do projeto")
	estado := fs.String("estado", "ocupado", "estado: ocupado, ocioso, aprovacao, pergunta, erro ou saiu")
	ferramenta := fs.String("ferramenta", "", "atividade/ferramenta atual")
	alvo := fs.String("alvo", "", "alvo curto sem segredos")
	inicio := fs.Bool("inicio", false, "marca início ou retomada da sessão")
	if err := fs.Parse(args); err != nil {
		return err
	}
	ev := aberto.Evento{
		SessaoID:   *sessao,
		Nome:       *nome,
		Projeto:    *projeto,
		Estado:     *estado,
		Ferramenta: *ferramenta,
		Alvo:       *alvo,
		Inicio:     *inicio,
	}
	bruto, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	if _, err := aberto.NormalizarAberto(bruto, ""); err != nil {
		return err
	}
	dir, err := servidor.DirConfig()
	if err != nil {
		return err
	}
	token := servidor.LerToken(dir)
	if token == "" {
		return errors.New("token da ponte não encontrado; inicie a ponte antes")
	}
	cli := novoClienteLocal(*porta, token)
	if err := cli.EnviarEvento(context.Background(), ev); err != nil {
		return err
	}
	fmt.Fprintln(saida, "ok")
	return nil
}

// rodarMCP executa `ponte mcp` (servidor MCP JSON-RPC 2.0 sobre stdio).
func rodarMCP(args []string, in io.Reader, out io.Writer) error {
	fs := flag.NewFlagSet("mcp", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	porta := fs.Int("porta", servidor.PortaPadrao, "porta local da ponte")
	if err := fs.Parse(args); err != nil {
		return err
	}
	dir, err := servidor.DirConfig()
	if err != nil {
		return err
	}
	token := servidor.LerToken(dir)
	if token == "" {
		return errors.New("token da ponte não encontrado; inicie a ponte antes")
	}
	cli := novoClienteLocal(*porta, token)
	return mcp.Servir(context.Background(), in, out, cli)
}
