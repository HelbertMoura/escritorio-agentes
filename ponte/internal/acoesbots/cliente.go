package acoesbots

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// A conversa é exclusiva do WebSocket que a abriu. O id do thread não sai da ponte.
type Conversa struct {
	thread   string
	pendente bool
}

var cliente = &http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (c *Conversa) Executar(ctx context.Context, d Destino, acao, id, texto string) (string, string) {
	if !d.valido() || !utf8.ValidString(texto) || utf8.RuneCountInString(texto) > 1000 {
		return "invalido", ""
	}
	var req *http.Request
	var err error
	switch acao {
	case "bots_consultar":
		if d.Provedor != "MausBot" || c.thread == "" || texto != "" {
			return "invalido", ""
		}
		req, err = http.NewRequestWithContext(ctx, http.MethodGet, d.URL+"?thread="+url.QueryEscape(c.thread), nil)
	case "bots_enviar":
		if strings.TrimSpace(texto) == "" || c.pendente {
			return "invalido", ""
		}
		var corpo []byte
		if d.Provedor == "MausBot" {
			corpo, _ = json.Marshal(struct {
				Message string `json:"message"`
				Thread  string `json:"thread,omitempty"`
				Wait    int    `json:"wait"`
			}{texto, c.thread, 6})
		} else {
			corpo, _ = json.Marshal(map[string]any{"type": "firmopolis.task", "data": map[string]string{"message": texto}})
		}
		req, err = http.NewRequestWithContext(ctx, http.MethodPost, d.URL, bytes.NewReader(corpo))
		if err != nil {
			return "invalido", ""
		}
		req.Header.Set("Content-Type", "application/json")
		if d.Provedor == "OpenBot" {
			ts := strconv.FormatInt(time.Now().Unix(), 10)
			mac := hmac.New(sha256.New, []byte(d.Chave))
			mac.Write([]byte(ts + "." + id + "."))
			mac.Write(corpo)
			req.Header.Set("X-OpenBot-Timestamp", ts)
			req.Header.Set("X-OpenBot-Delivery-Id", id)
			req.Header.Set("X-OpenBot-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
		}
	default:
		return "invalido", ""
	}
	if err != nil {
		return "invalido", ""
	}
	if d.Provedor == "MausBot" {
		req.Header.Set("Authorization", "Bearer "+d.Chave)
	}
	req.Header.Set("Accept", "application/json")
	resp, err := cliente.Do(req)
	if err != nil {
		return "incerto", ""
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case 401, 403:
		return "recusado", ""
	case 404:
		return "ausente", ""
	case 409, 429:
		return "ocupado", ""
	case 400, 413, 415:
		return "invalido", ""
	case 200, 202:
	default:
		return "incerto", ""
	}
	if d.Provedor == "OpenBot" {
		if resp.StatusCode == 200 {
			return "duplicado", ""
		}
		return "recebido", ""
	}
	var r struct {
		Thread string
		Status string
		Reply  *string
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 256<<10+1))
	if err != nil || len(b) > 256<<10 || json.Unmarshal(b, &r) != nil || r.Thread == "" || len(r.Thread) > 512 ||
		(c.thread != "" && c.thread != r.Thread) || strings.Contains(r.Thread, d.Chave) {
		return "incerto", ""
	}
	if resp.StatusCode == 202 {
		if r.Status != "working" && r.Status != "needs_approval" {
			return "incerto", ""
		}
		c.thread = r.Thread
		c.pendente = true
		return r.Status, ""
	}
	if r.Reply == nil {
		return "incerto", ""
	}
	c.thread = r.Thread
	c.pendente = false
	texto = strings.ReplaceAll(*r.Reply, d.Chave, "[chave omitida]")
	if utf8.RuneCountInString(texto) > 20000 {
		texto = string([]rune(texto)[:20000]) + "…"
	}
	return "resposta", texto
}
