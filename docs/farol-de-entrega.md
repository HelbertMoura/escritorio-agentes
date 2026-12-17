# Farol de entrega

Na **Cidade**, abra um projeto que já foi salvo (por exemplo, ao salvar a fachada ou criar uma missão) e expanda **Farol de entrega**. Cole o link de um PR público, clique em **Vincular PR** e depois em **Verificar no GitHub**. O Farol consulta o commit que está no PR naquele momento, em vez de reutilizar o resultado do commit anterior.

- **Aguardando:** não há resultado conclusivo, ainda há tarefas pendentes ou uma execução exige intervenção. A assinatura do CLA, sozinha, não valida o CI.
- **Falha observada:** algum sinal consultado falhou. Abra o PR para ver detalhes obrigatórios ou não.
- **Sem verificações visíveis:** nenhuma fonte consultada retornou evidência suficiente para aprovar alguma coisa. Não trate isso como sucesso.
- **Resultado de um commit:** compare o SHA mostrado com o do PR. Uma leitura parcial, um erro, um limite do GitHub ou um commit trocado durante a consulta não autorizam reaproveitar o verde antigo.

Cada consulta pode usar até cinco requisições públicas do limite do GitHub. Não há consulta automática. O Farol é uma leitura manual de informação pública. Não pede token nem altera
o GitHub. O vínculo com o PR fica no plano privado; consultar não altera uma
missão nem confirma a entrega. O Farol não avalia as
regras de proteção da branch, aprovações humanas ou a fila de merge. Abra a
página original do PR para a decisão de merge. Não cole URL privada ou credencial.
