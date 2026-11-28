# Capturas de tela do celular

Capturas reais do app instalado no emulador (Pixel 8, Android 15, 1080x2400), sem moldura de aparelho nem texto
sobreposto. Ficam em `/home/dm/projetos/firmopolis-pixellab-cenas/android-qa/` (fora do Git). A Play aceita de 2 a 8
capturas de celular, PNG ou JPEG, lado menor de 320 a 3840 px e proporção até 2:1; as de 1080x2400 (20:9) passam do
2:1 e por isso vão recortadas para **1080x2160** (`loja-*.png`), cortando só a barra de status e a de navegação.

Ordem sugerida na ficha (a primeira é a que mais aparece):
1. `loja-1-escritorio.png`: o prédio com os agentes trabalhando.
2. `loja-2-conversas.png`: as conversas da equipe.
3. `loja-3-aviso.png`: o aviso no celular chegando.
4. `loja-4-personalizar.png`: Personalizar.
5. `loja-5-mundo.png`: o Mundo.

Antes de subir: a conta usada no QA é de teste, num servidor local, sem dado de cliente. Se preferir capturas com os
agentes de verdade, repita no celular com a produção, conferindo que nenhum nome de cliente ou conversa privada aparece.
