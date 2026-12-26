// Package mcp implementa o servidor Model Context Protocol (JSON-RPC 2.0 sobre stdio)
// da ponte local do Firmópolis (`ponte mcp`). Permite que qualquer agente compatível com MCP
// anuncie presença, atualize atividade, peça atenção humana e consulte o estado do escritório.
package mcp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sort"
	"strings"

	"firmopolis/ponte/internal/fontes/aberto"
	"firmopolis/ponte/internal/mundo"
)

const ProtocoloVersao = "2024-11-05"

// Cliente conecta o servidor MCP à ponte HTTP local em 127.0.0.1.
type Cliente interface {
	EnviarEvento(ctx context.Context, ev aberto.Evento) error
	LerResumo(ctx context.Context) (Resumo, error)
}

// Resumo é a foto devolvida por GET /estado/resumo.
type Resumo struct {
	Moradores []mundo.Morador            `json:"moradores"`
	Cobertura map[string]mundo.Cobertura `json:"cobertura,omitempty"`
}

type pedidoRPC struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type erroRPC struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type respostaRPC struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *erroRPC        `json:"error,omitempty"`
}

type definicaoTool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

var toolsOficiais = []definicaoTool{
	{
		Name:        "firmopolis_status",
		Description: "Consulta os agentes ativos agora no escritório do Firmópolis e o estado das fontes locais.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "firmopolis_listar_pendentes",
		Description: "Lista os agentes que estão aguardando aprovação, resposta ou com erro no Firmópolis agora.",
		InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
	},
	{
		Name:        "firmopolis_entrar",
		Description: "Anuncia a entrada de um agente externo no escritório do Firmópolis (Ponte Aberta).",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"sessao_id"},
			"properties": map[string]any{
				"sessao_id":  map[string]any{"type": "string", "description": "Identificador curto único do agente (ex.: cursor-api-1)"},
				"nome":       map[string]any{"type": "string", "description": "Nome exibido no mapa (ex.: Cursor · Backend)"},
				"projeto":    map[string]any{"type": "string", "description": "Nome do projeto/prédio (ex.: Checkout)"},
				"ferramenta": map[string]any{"type": "string", "description": "Atividade inicial curta"},
				"alvo":       map[string]any{"type": "string", "description": "Alvo curto sem segredos"},
			},
		},
	},
	{
		Name:        "firmopolis_atualizar",
		Description: "Atualiza estado (ocupado, ocioso, erro) e atividade de um agente no Firmópolis.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"sessao_id", "estado"},
			"properties": map[string]any{
				"sessao_id":  map[string]any{"type": "string"},
				"nome":       map[string]any{"type": "string"},
				"projeto":    map[string]any{"type": "string"},
				"estado":     map[string]any{"type": "string", "enum": []string{"ocupado", "ocioso", "erro"}},
				"ferramenta": map[string]any{"type": "string"},
				"alvo":       map[string]any{"type": "string"},
			},
		},
	},
	{
		Name:        "firmopolis_pedir_atencao",
		Description: "Acende o alerta de aprovação (!) ou pergunta (?) do agente no Firmópolis.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"sessao_id", "tipo"},
			"properties": map[string]any{
				"sessao_id": map[string]any{"type": "string"},
				"nome":      map[string]any{"type": "string"},
				"projeto":   map[string]any{"type": "string"},
				"tipo":      map[string]any{"type": "string", "enum": []string{"aprovacao", "pergunta"}},
				"motivo":    map[string]any{"type": "string", "description": "Resumo curto do pedido sem segredos"},
			},
		},
	},
	{
		Name:        "firmopolis_sair",
		Description: "Encerra a presença de um agente externo no Firmópolis.",
		InputSchema: map[string]any{
			"type":     "object",
			"required": []string{"sessao_id"},
			"properties": map[string]any{
				"sessao_id": map[string]any{"type": "string"},
			},
		},
	},
}

// Servir processa mensagens JSON-RPC 2.0 linha a linha (MCP stdio) até EOF ou cancelamento.
func Servir(ctx context.Context, in io.Reader, out io.Writer, cli Cliente) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 0, 64<<10), 1<<20)
	enc := json.NewEncoder(out)
	for scanner.Scan() {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		linha := strings.TrimSpace(scanner.Text())
		if linha == "" {
			continue
		}
		var req pedidoRPC
		if err := json.Unmarshal([]byte(linha), &req); err != nil {
			_ = enc.Encode(respostaRPC{
				JSONRPC: "2.0",
				ID:      json.RawMessage("null"),
				Error:   &erroRPC{Code: -32700, Message: "JSON inválido"},
			})
			continue
		}
		// Notificações (sem ID) não devolvem resposta.
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}
		resp := tratar(ctx, req, cli)
		if err := enc.Encode(resp); err != nil {
			return err
		}
	}
	return scanner.Err()
}

func textoTool(texto string, isError bool) map[string]any {
	return map[string]any{
		"content": []map[string]any{{"type": "text", "text": texto}},
		"isError": isError,
	}
}

func tratar(ctx context.Context, req pedidoRPC, cli Cliente) respostaRPC {
	base := respostaRPC{JSONRPC: "2.0", ID: req.ID}
	switch req.Method {
	case "initialize":
		base.Result = map[string]any{
			"protocolVersion": ProtocoloVersao,
			"capabilities":    map[string]any{"tools": map[string]any{}},
			"serverInfo":      map[string]any{"name": "firmopolis-ponte", "version": "1.0.0"},
		}
		return base
	case "ping":
		base.Result = map[string]any{}
		return base
	case "tools/list":
		base.Result = map[string]any{"tools": toolsOficiais}
		return base
	case "tools/call":
		var params struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := json.Unmarshal(req.Params, &params); err != nil {
			base.Error = &erroRPC{Code: -32602, Message: "parâmetros inválidos"}
			return base
		}
		txt, err := executarTool(ctx, params.Name, params.Arguments, cli)
		if err != nil {
			base.Result = textoTool("Erro: "+err.Error(), true)
			return base
		}
		base.Result = textoTool(txt, false)
		return base
	default:
		base.Error = &erroRPC{Code: -32601, Message: "método não suportado: " + req.Method}
		return base
	}
}

func avisosCobertura(cob map[string]mundo.Cobertura) []string {
	chaves := make([]string, 0, len(cob))
	for k := range cob {
		chaves = append(chaves, k)
	}
	sort.Strings(chaves)
	var avisos []string
	for _, fonte := range chaves {
		c := cob[fonte]
		if c.Estado == "parcial" || c.Estado == "indisponivel" {
			msg := fmt.Sprintf("Aviso (%s): cobertura %s", fonte, c.Estado)
			if c.Motivo != "" {
				msg += " (" + c.Motivo + ")"
			}
			avisos = append(avisos, msg+".")
		}
	}
	return avisos
}

func executarTool(ctx context.Context, nome string, args json.RawMessage, cli Cliente) (string, error) {
	switch nome {
	case "firmopolis_status":
		res, err := cli.LerResumo(ctx)
		if err != nil {
			return "", err
		}
		var b strings.Builder
		fmt.Fprintf(&b, "Moradores ativos na ponte: %d\n", len(res.Moradores))
		for _, m := range res.Moradores {
			fmt.Fprintf(&b, "- %s (%s) · estado=%s", m.Nome, m.Provedor, m.Estado)
			if m.Projeto != "" {
				fmt.Fprintf(&b, " · projeto=%s", m.Projeto)
			}
			if m.Atividade != nil && m.Atividade.Ferramenta != "" {
				fmt.Fprintf(&b, " · %s %s", m.Atividade.Ferramenta, m.Atividade.Alvo)
			}
			b.WriteByte('\n')
		}
		for _, av := range avisosCobertura(res.Cobertura) {
			b.WriteString(av)
			b.WriteByte('\n')
		}
		return strings.TrimSpace(b.String()), nil

	case "firmopolis_listar_pendentes":
		res, err := cli.LerResumo(ctx)
		if err != nil {
			return "", err
		}
		var linhas []string
		for _, m := range res.Moradores {
			if m.Estado == mundo.EsperandoPermissao || m.Estado == mundo.EsperandoResposta || m.Estado == mundo.Erro {
				linhas = append(linhas, fmt.Sprintf("- %s (%s): %s", m.Nome, m.Provedor, m.Estado))
			}
		}
		avisos := avisosCobertura(res.Cobertura)
		extra := ""
		if len(avisos) > 0 {
			extra = "\n" + strings.Join(avisos, "\n")
		}
		if len(linhas) == 0 {
			return "Nenhuma pendência observada nos agentes locais da ponte agora." + extra, nil
		}
		return fmt.Sprintf("Pendências observadas (%d):\n%s%s", len(linhas), strings.Join(linhas, "\n"), extra), nil

	case "firmopolis_entrar":
		var a struct {
			SessaoID   string `json:"sessao_id"`
			Nome       string `json:"nome"`
			Projeto    string `json:"projeto"`
			Ferramenta string `json:"ferramenta"`
			Alvo       string `json:"alvo"`
		}
		if err := json.Unmarshal(args, &a); err != nil {
			return "", errors.New("argumentos inválidos")
		}
		ev := aberto.Evento{
			SessaoID:   a.SessaoID,
			Nome:       a.Nome,
			Projeto:    a.Projeto,
			Estado:     "ocupado",
			Ferramenta: a.Ferramenta,
			Alvo:       a.Alvo,
			Inicio:     true,
		}
		if _, err := valido(ev); err != nil {
			return "", err
		}
		if err := cli.EnviarEvento(ctx, ev); err != nil {
			return "", err
		}
		return "Agente anunciado no Firmópolis.", nil

	case "firmopolis_atualizar":
		var a struct {
			SessaoID   string `json:"sessao_id"`
			Nome       string `json:"nome"`
			Projeto    string `json:"projeto"`
			Estado     string `json:"estado"`
			Ferramenta string `json:"ferramenta"`
			Alvo       string `json:"alvo"`
		}
		if err := json.Unmarshal(args, &a); err != nil {
			return "", errors.New("argumentos inválidos")
		}
		ev := aberto.Evento{
			SessaoID:   a.SessaoID,
			Nome:       a.Nome,
			Projeto:    a.Projeto,
			Estado:     a.Estado,
			Ferramenta: a.Ferramenta,
			Alvo:       a.Alvo,
		}
		if _, err := valido(ev); err != nil {
			return "", err
		}
		if err := cli.EnviarEvento(ctx, ev); err != nil {
			return "", err
		}
		return "Estado atualizado no Firmópolis.", nil

	case "firmopolis_pedir_atencao":
		var a struct {
			SessaoID string `json:"sessao_id"`
			Nome     string `json:"nome"`
			Projeto  string `json:"projeto"`
			Tipo     string `json:"tipo"`
			Motivo   string `json:"motivo"`
		}
		if err := json.Unmarshal(args, &a); err != nil {
			return "", errors.New("argumentos inválidos")
		}
		estado := "esperando_permissao"
		if a.Tipo == "pergunta" {
			estado = "esperando_resposta"
		} else if a.Tipo != "aprovacao" {
			return "", errors.New("tipo deve ser aprovacao ou pergunta")
		}
		ev := aberto.Evento{
			SessaoID:   a.SessaoID,
			Nome:       a.Nome,
			Projeto:    a.Projeto,
			Estado:     estado,
			Espera:     a.Tipo,
			Ferramenta: "Aguardando",
			Alvo:       a.Motivo,
		}
		if _, err := valido(ev); err != nil {
			return "", err
		}
		if err := cli.EnviarEvento(ctx, ev); err != nil {
			return "", err
		}
		return "Pedido de atenção publicado no Firmópolis.", nil

	case "firmopolis_sair":
		var a struct {
			SessaoID string `json:"sessao_id"`
		}
		if err := json.Unmarshal(args, &a); err != nil {
			return "", errors.New("argumentos inválidos")
		}
		ev := aberto.Evento{SessaoID: a.SessaoID, Estado: "saiu"}
		if _, err := valido(ev); err != nil {
			return "", err
		}
		if err := cli.EnviarEvento(ctx, ev); err != nil {
			return "", err
		}
		return "Presença encerrada no Firmópolis.", nil

	default:
		return "", errors.New("ferramenta desconhecida: " + nome)
	}
}

func valido(ev aberto.Evento) ([]mundo.Sinal, error) {
	bruto, err := json.Marshal(ev)
	if err != nil {
		return nil, err
	}
	return aberto.NormalizarAberto(bruto, "")
}
