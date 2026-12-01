# Firmópolis

Leia o [CONTRIBUTING.md](CONTRIBUTING.md) para as regras de contribuição e o [README em português](README.pt-BR.md#desenvolvimento) para o fluxo de desenvolvimento. Se mudar comportamento ou instalação, atualize os dois READMEs. Encaminhe relatos de segurança conforme [SECURITY.md](SECURITY.md).

## Projeto e dados locais

- O servidor em `escritorio.py` usa Python 3.10+ e mantém o núcleo na biblioteca padrão. WebAuthn tem dependências opcionais fixadas por hash em `requirements-webauthn.txt`. O front-end em `static/` usa JavaScript e canvas sem etapa de build. Registre os novos estáticos servidos pelo aplicativo em `ARQUIVOS` de `escritorio.py`.
- Trabalhe com arquivos do checkout atual. Para subir o servidor completo em desenvolvimento, aponte `ESCRITORIO_DADOS` para uma pasta temporária isolada. Para a prévia, use os exemplos versionados e o diretório temporário criado pelo próprio script.
- Use dados fictícios em testes, capturas, logs compartilhados e commits. Preserve os dados de instalações existentes e mantenha credenciais, IDs de organizações reais e arquivos de configuração locais fora de alterações versionadas.

## Validação

Use [.github/workflows/imagem.yml](.github/workflows/imagem.yml) como referência dos jobs e versões. A CI usa Python 3.12, Node.js 22 e a versão declarada em [ponte/go.mod](ponte/go.mod) (Go 1.27.4). Rode os testes focados da área alterada. Para reproduzir as suítes da CI a partir da raiz, use um ambiente Python isolado:

```bash
python3 -m pip install --require-hashes -r requirements-webauthn.txt
python3 -B -c 'import acesso_webauthn; assert acesso_webauthn.webauthn is not None'
python3 -m pip install pillow==10.2.0 numpy==1.26.4
python3 -B -I -m unittest discover -p 'test_[!m]*.py'
python3 -B -I -m unittest discover -p 'test_m[!o]*.py'
python3 -B -I -m unittest discover -p 'test_montar_cenas.py'
python3 -B -I -m unittest discover -p 'test_montar_mundo.py'
for teste in test_*.js; do node "$teste" || exit 1; done
for arquivo in static/*.js site/site.js; do node --check "$arquivo" || exit 1; done
(cd ponte && go test ./...)
```

Pillow e NumPy atendem aos testes de geração de arte. A CI deixa `test_montar_tema.py` fora da suíte. Para a checagem de segurança local e a validação do instalador, siga o [CONTRIBUTING.md](CONTRIBUTING.md#antes-de-abrir-um-pull-request).

## Skills do repositório

Procure os guias em `.agents/skills/<nome>/SKILL.md`. Quando a sessão oferecer descoberta de skills, selecione a skill pelo nome. Em outros ambientes, abra o arquivo diretamente.

- [testar-previa-firmopolis](.agents/skills/testar-previa-firmopolis/SKILL.md) para reproduzir fluxos do escritório, do Mundo e do modo construção com dados fictícios e validar a prévia por HTTP.
