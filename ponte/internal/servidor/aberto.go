package servidor

import (
	"encoding/json"
	"net/http"
)

// estadoResumo entrega um resumo local do escritório para a CLI e o servidor MCP (`ponte mcp`).
// Loopback-only, exige Bearer token e recusa qualquer requisição com cabeçalho Origin (nunca exposto a navegadores).
func (s *Servidor) estadoResumo(w http.ResponseWriter, r *http.Request) {
	if len(r.Header.Values("Origin")) > 0 {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	if s.op.Token == "" || !iguais(r.Header.Get("Authorization"), "Bearer "+s.op.Token) {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	s.mu.Lock()
	snap := s.snapshot()
	s.mu.Unlock()

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"gerado_em": snap.GeradoEm,
		"moradores": snap.Moradores,
		"cobertura": snap.Cobertura,
	})
}
