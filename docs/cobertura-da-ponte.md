# Cobertura da ponte: piloto no Tucano

A Cidade distingue uma leitura concluída **no recorte consultado** de uma
leitura parcial ou indisponível. O piloto começa no Tucano. A ponte consulta
a equipe e as execuções recentes separadamente: receber a equipe ou manter a
ponte conectada não comprova que as execuções foram lidas.

- **Observados:** agentes ativos distintos no retorno válido da fonte.
- **Visíveis:** moradores que entraram no retrato recebido pela Cidade.
- **Motivo:** limite do leitor da ponte para essa fonte, limite de transporte da ponte, ou
  leitura incompleta/indisponível. Só fale em corte quando ele foi observado.

Esses números se referem a agentes, não ao total de tarefas, permissões ou
execuções na conta. O Tucano devolve um recorte de até 100 execuções recentes;
o indicador não transforma esse recorte numa lista global nem em um histórico.
Quando falha a leitura das execuções, a Cidade não confirma que a fila está vazia
só porque a equipe respondeu.

Ponte antiga, campo ausente ou campo inválido não viram prova de leitura
completa. O indicador é adicional e não exige alterar tokens, permissões ou
destinos. Não transporta conteúdo de pedidos, nomes ou quais agentes ficaram
fora; não aprova, dispara nem reenvia tarefas.


## Como conferir a leitura

| Caso de teste (dados fictícios) | Resposta esperada |
| --- | --- |
| 24 agentes ativos lidos e os 24 representados, execuções válidas | Sem prova de corte por origem; recorte recente, não a fila global. |
| 25 agentes ativos lidos e 24 representados | Motivo: limite do leitor da ponte para essa fonte. |
| O teto geral da ponte corta moradores do Tucano | Motivo de transporte; o número visível acompanha o retrato. |
| Cadastro respondeu, execuções falharam ou vieram inválidas | Não provar zero; evidência incompleta ou indisponível. |
| Ponte antiga ou campo malformado | Manter compatibilidade sem reaproveitar evidência antiga. |

O indicador não é uma amostra de pessoas, horas, desempenho ou volume de tarefas.
