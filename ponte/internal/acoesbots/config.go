// Package acoesbots envia somente ações explícitas para destinos escolhidos no PC.
// As credenciais de leitura da fila e da frota não habilitam este pacote.
package acoesbots

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"firmopolis/ponte/internal/fontes/mausbot"
)

const Arquivo = "acoes-bots.json"

type Config struct {
	Externo     *Perfil   `json:"debate_externo,omitempty"`
	Origem      string    `json:"origem"`
	Destinos    []Destino `json:"destinos,omitempty"`
	ModeloLocal string    `json:"modelo_local,omitempty"`
}
type Destino struct {
	Nome     string `json:"nome"`
	Provedor string `json:"provedor"`
	URL      string `json:"url"`
	Chave    string `json:"chave"`
}

var (
	rotaOpen  = regexp.MustCompile(`^/v1/webhooks/[A-Za-z0-9_-]{1,256}$`)
	rotaMaus  = regexp.MustCompile(`^/hooks/api/bots/[A-Za-z0-9_-]{1,200}/messages$`)
	chaveMaus = regexp.MustCompile(`^[A-Za-z0-9_+=./-]{24,256}$`)
)

func (d Destino) valido() bool {
	if d.Nome == "" || strings.TrimSpace(d.Nome) != d.Nome || utf8.RuneCountInString(d.Nome) > 48 ||
		strings.IndexFunc(d.Nome, func(r rune) bool { return !unicode.IsPrint(r) }) >= 0 {
		return false
	}
	u, err := url.Parse(d.URL)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.ForceQuery || strings.Contains(d.URL, "#") || u.RawPath != "" || len(d.URL) > 1024 {
		return false
	}
	if u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "::1" || u.Hostname() == "localhost")) {
		return false
	}
	switch d.Provedor {
	case "MausBot":
		return rotaMaus.MatchString(u.Path) && chaveMaus.MatchString(d.Chave) && !strings.HasPrefix(d.Chave, "omb_sess_") && !strings.HasPrefix(d.Chave, "dmf_") && !strings.HasPrefix(d.Chave, "whsec_")
	case "OpenBot":
		chave, ok := strings.CutPrefix(d.Chave, "whsec_")
		b, err := base64.StdEncoding.DecodeString(chave)
		return ok && len(chave) == 44 && err == nil && len(b) == 32 && rotaOpen.MatchString(u.Path)
	}
	return false
}

func Ler(arquivo string) (Config, error) {
	var c Config
	info, err := os.Lstat(arquivo)
	if err != nil || !info.Mode().IsRegular() || !mausbot.ArquivoPrivado(arquivo) || info.Size() > 64<<10 {
		return c, errors.New("use um arquivo privado de até 64 KiB (0600 no Unix, ACL do usuário no Windows)")
	}
	f, err := os.Open(arquivo)
	if err != nil {
		return c, errors.New("não foi possível abrir o arquivo de ações")
	}
	defer f.Close()
	atual, err := f.Stat()
	if err != nil || !os.SameFile(info, atual) {
		return c, errors.New("o arquivo mudou durante a leitura")
	}
	b, err := io.ReadAll(io.LimitReader(f, 64<<10+1))
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	if err != nil || len(b) > 64<<10 || !utf8.Valid(b) || dec.Decode(&c) != nil || dec.Decode(new(any)) != io.EOF || c.Origem == "" || (len(c.Destinos) == 0 && c.ModeloLocal == "" && c.Externo == nil) || len(c.Destinos) > 24 {
		return Config{}, errors.New("informe a origem, até 24 destinos ou um modelo local no JSON de ações")
	}
	if c.Externo != nil && !c.Externo.Valido(c.ModeloLocal) {
		return Config{}, errors.New("perfil externo de debate inválido")
	}
	if c.ModeloLocal != "" && !ModeloValido(c.ModeloLocal) {
		return Config{}, errors.New("use o nome de um modelo instalado localmente no Ollama")
	}
	nomes := map[string]bool{}
	for _, d := range c.Destinos {
		nome := strings.ToLower(d.Nome)
		// Apenas o nome e o provedor saem para o navegador. Uma chave colada
		// por engano no nome de outro destino também deve barrar a lista.
		for _, outro := range c.Destinos {
			if outro.Chave != "" && strings.Contains(d.Nome, outro.Chave) {
				return Config{}, errors.New("remova credenciais dos nomes dos destinos")
			}
		}
		if !d.valido() || nomes[nome] {
			return Config{}, errors.New("confira nomes únicos, provedor, URL da Bot API ou do webhook e chave de cada destino")
		}
		nomes[nome] = true
	}
	return c, nil
}

// Gravar substitui a lista inteira. Nunca testa uma conexão fazendo um envio real.
func Gravar(dir string, c Config) error {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, "acoes-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(c)
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if !mausbot.ArquivoPrivado(f.Name()) {
		return errors.New("a pasta precisa de permissões privadas")
	}
	return os.Rename(f.Name(), filepath.Join(dir, Arquivo))
}
