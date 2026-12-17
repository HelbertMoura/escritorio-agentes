# Piloto de primeiro uso

[English](#english)

**Pergunta:** num dia comum com vários agentes, o Firmópolis ajuda alguém a perceber quem precisa de uma decisão?

Use o roteiro com **10 voluntários** que já usam dois ou mais agentes no trabalho. As metas abaixo são critérios do piloto, não resultados.

1. **Tour, no máximo 60 s.** Sirva o site localmente como no [README](../README.pt-BR.md#tour-local), mas comece na página inicial, antes de abrir o tour. A simulação aleatória da v3.2.0 não serve para este roteiro. Sem apontar botões, peça: “Descubra quem precisa de você, o que está esperando e onde você revisaria o pedido.” Cronometre a partir da página inicial pronta. Para quem aplica o teste: conte como sucesso quando a pessoa encontra Flora, explica a aprovação para agendar o post e localiza **Revisar pedido**; não precisa simular a aprovação.
2. **Uma fonte real, no máximo 15 min.** Use um escritório de teste já instalado e um workspace que a pessoa tenha autorização para ler. Cronometre desde **Conectar uma fonte** até ela encontrar um agente real no mapa e confirmar seu estado na origem. Callback, fonte vazia ou leitura ainda pendente não contam. Deixe ações, espelho e decisão remota desligados; anote barreiras de instalação à parte.
3. **Retorno voluntário, até D10.** Depois da primeira sessão (D0), conte uso voluntário em pelo menos dois dias diferentes, um deles entre D7 e D10 (inclusive), e um caso real em que foi útil notar uma pendência. Uma aba aberta e um retorno motivado por lembrete não contam. Use relato voluntário, não monitoramento.

**Metas:** 8/10 completam o tour no tempo, 6/10 confirmam a fonte no tempo e 5/10 retornam pelo critério acima. Use os 10 participantes no denominador; se uma etapa ficar em branco, não conte como sucesso. Se a ativação ficar abaixo da meta, corrija a barreira mais repetida antes de ampliar o piloto.

### Ficha para copiar, uma por voluntário

Não adicione telemetria. Anote só o necessário, com consentimento. Guarde a ficha em local restrito, fora do repositório, e descarte as fichas individuais após consolidar os resultados. Não guarde nomes, tokens, links privados, nomes de organizações, textos de tarefas nem capturas de ambientes reais. Publique apenas totais e tipos de barreira sem identificação.

| Campo | Registro |
| --- | --- |
| Código anônimo; revisão testada; tipo de dispositivo | |
| D0: tour (segundos; encontrou sem ajuda?); maior barreira | |
| D0: primeira leitura válida (minutos; confirmou o estado na origem?); maior barreira | |
| Retornos voluntários (dias relativos, D1 a D10); encontrou pendência útil (sim/não) | |

## English

**Question:** on a normal day with multiple agents, does Firmópolis help someone notice who needs a decision?

Use the script with **10 volunteers** who already use at least two agents at work. These targets are pilot criteria, not measured results.

1. **Tour, at most 60 s.** Serve the site locally as described in the [README](../README.md#local-tour), but start on the home page, before opening the tour. The randomized v3.2.0 simulation does not work for this script. Without pointing to buttons, ask: “Find who needs your attention, what they are waiting for, and where you would review the request.” Start timing when the home page is ready. For the facilitator: count success when the participant finds Flora, explains that she needs approval to schedule the post, and finds **Revisar pedido** (Review request); they do not need to simulate approval.
2. **One real source, at most 15 min.** Use an installed test office and a workspace the participant is authorized to read. Time from **Conectar uma fonte** (Connect a source) until they find a real agent on the map and match its status to the source. A callback, an empty source, or a read in progress does not count. Leave actions, mirroring, and remote decisions off; log installation barriers separately.
3. **Voluntary return by D10.** After the first session (D0), count voluntary use on at least two different days, one between D7 and D10 inclusive, plus one real instance where spotting a pending item was useful. An open tab or a reminder-driven visit does not count. Rely on voluntary reports, not monitoring.

**Targets:** 8/10 finish the tour in time, 6/10 confirm a source in time, and 5/10 return as defined above. Keep all 10 participants in the denominator; a blank step is not a success. If activation is below target, fix the most common barrier before expanding the pilot.

### Scorecard to copy, one per volunteer

Do not add telemetry. Record only what is necessary, with consent. Keep scorecards in a restricted location outside the repository and discard individual records after compiling results. Do not store names, tokens, private links, organization names, task text, or live workspace screenshots. Share only aggregate counts and anonymized barrier categories.

| Field | Record |
| --- | --- |
| Anonymous code; revision tested; device type | |
| D0: tour (seconds; found without help?); biggest barrier | |
| D0: first valid read (minutes; matched the source status?); biggest barrier | |
| Voluntary returns (relative days D1 through D10); useful pending item spotted (yes/no) | |
