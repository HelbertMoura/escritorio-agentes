---
name: testar-previa-firmopolis
description: Use ao reproduzir ou validar a prévia web do Firmópolis, incluindo os estados da conexão, as telas do escritório e do Mundo e o modo construção.
---

# Testar a prévia do Firmópolis

Na raiz do checkout, suba a prévia com Python 3.10+ em um terminal. Ela escuta apenas em loopback, sem login, e imprime a URL e a pasta de dados temporária. Encerre com Ctrl+C ou SIGTERM para remover essa pasta. Se a porta estiver ocupada, defina `PREVIA_PORTA` e use a URL impressa nos checks, inclusive no cabeçalho `Origin`.

```bash
ESCRITORIO_TIMES=times.exemplo.json python3 -B ferramentas/previa.py ferramentas/previa.exemplo.json
```

A fixture contém `agents` e `tasks` fictícios no formato das respostas MCP. O arquivo de times associa os handles às salas. Para simular transições, faça uma cópia temporária da fixture, passe essa cópia à prévia e altere os status com o servidor aberto. A prévia relê o arquivo quando muda.

## Fumaça sem navegador

Em outro terminal, use `curl` e Python com a biblioteca padrão. Os checks abaixo esperam a configuração do comando de partida e dispensam MCP, OAuth, Node.js e Chrome.

```bash
set -o pipefail
base=http://127.0.0.1:7372
curl -fsS "$base/" -o /dev/null
curl -fsS "$base/api/config" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["previa"] is True and d["times"] and "planta" in d'
curl -fsS "$base/api/estado" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["conexao"] == "conectado" and d["agentes"] and d["tarefas"]'
```

| Fluxo | Rota e condição |
| --- | --- |
| Escritório e conexão | `/` e `GET /api/estado`. Para a faixa de conexão, reinicie com `--conexao carregando`, `sem_conexao`, `recusada`, `pausa` ou `falha` e confira o campo `conexao`. `recusada` e `pausa` simulam falhas do serviço de origem no JSON da prévia. `--visitantes N` (0 a 8) preenche `visitantes`. |
| Conversas | `/#conversas`. Requer `"conversas": "ler"` e tarefas com URLs de canal fictícias que correspondam à origem e à organização configuradas. A fixture versionada vem com os links vazios. Consulte a receita abaixo. |
| Construção | `/construir.html`. Leia a planta em `GET /api/config`. `POST /api/planta` exige JSON com a revisão vigente e `Origin` igual à base. O salvamento usa a pasta temporária. Use `test_planta.py` para verificar o contrato e a persistência. |
| Jornal e vida social | `/#jornal` lê `GET /api/jornal`. `--jornal` preenche a semana atual e a anterior. A vida social usa `/api/estado`; `--greve` semeia reclamações e depende de expediente e agentes livres. |
| Mundo e clima | `/mundo.html`. Consulte `POST /api/mundo/clima` com corpo `{}`, `Content-Type: application/json` e `Origin` igual à base. O clima das cidades é preenchido pela prévia. O clima do prédio com cidade configurada e `GET /api/clima/busca?q=<cidade>` podem chamar o Open-Meteo. Para reproduzir aparência, use `?hora=10.5&clima=chuva` na página. |
| Avisos | `GET /api/push/chave` e `GET /api/avisos` retornam 404 por padrão. `--push` habilita as rotas e usa um destino de push fictício local. |

Para preencher Conversas, faça cópias temporárias de `times.exemplo.json` e da fixture. Na cópia dos times, adicione `"conversas": "ler"` e passe o caminho em `ESCRITORIO_TIMES`. Inicie a prévia com a cópia da fixture, `AGENTES_URL=https://agentes.example` e `AGENTES_ORG=00000000-0000-4000-8000-000000000001`. Na cópia da fixture, dê à tarefa de Gaia a URL `https://agentes.example/org/00000000-0000-4000-8000-000000000001/c/00000000-0000-4000-8000-000000000002`. Leia o ID do item em `GET /api/estado` → `conversas` e consulte `GET /api/conversa?id=<id>`. Para a ficha, use `GET /api/conversa?agente=exemplo-gaia`. As mensagens são geradas localmente. Use `--resolvidos` para semear transições anteriores e dê URLs fictícias também às tarefas em andamento para que os itens terminados apareçam em Conversas.

Para rodar sem saída de rede, retire o campo `clima` de uma cópia temporária de `times.exemplo.json`, use a cópia em `ESCRITORIO_TIMES` e dispense a busca de cidades. O modo `?demo=1`, inclusive sob um servidor estático, simula o escritório no cliente. Use a URL sem esse parâmetro ao verificar a integração com a API da prévia. Para exercitar OAuth fictício, siga o fluxo de `ferramentas/agentes_falso.py --escritorio` no [README](../../../README.pt-BR.md#desenvolvimento). Para sessões e permissões, use os testes do servidor, como `test_demo.py` e `test_planta.py`.

## Verificação de interface

Com a prévia no ar, `node ferramentas/checar_planta_mapa.mjs "$base/?hora=10.5" --ref <ref>` compara o mapa com uma referência Git local compatível. `node ferramentas/estresse_vida.mjs "$base/?hora=10.5"` verifica a simulação do escritório por 40 minutos de tempo virtual acelerado por padrão. Ajuste a duração com `--minutos`. O script só exercita brigas e greves com `--brigas N` e `--greves N`, respectivamente. Ambos usam Node.js 22, Chrome/Chromium ou Edge headless e um perfil temporário. Defina `NAVEGADOR` se o executável estiver fora dos caminhos detectados pelo script. A verificação de visitas em `ferramentas/checar_visitas.py` sobe um servidor e cria um convite próprios. Ela exige Python, Node.js 22 (`node`) e `google-chrome` no PATH.

Se o ambiente só oferecer HTTP, valide status e campos da rota e rode os testes focados, por exemplo `python3 -B -m unittest test_planta test_mundo_clima` e `node test_mundo_mapa.js`. Registre quais rotas e modos foram exercitados. Canvas, interação e aparência ficam pendentes até a verificação em um navegador.
