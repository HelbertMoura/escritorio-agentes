package mundo

// Cobertura descreve somente a amostra validada de um provedor no snapshot.
// Nenhuma contagem pretende ser o total do provedor; sem Estado, não há evidência.
type Cobertura struct {
	Estado     string `json:"estado"`
	Observados int    `json:"observados"`
	Visiveis   int    `json:"visiveis"`
	Motivo     string `json:"motivo,omitempty"`
}
