// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
"use strict";

(() => {
  const etapas = new Map(Array.from(document.querySelectorAll("[data-etapa]"), painel => [painel.dataset.etapa, painel]));
  const caminhos = {
    fila: { revisar: "pedido" },
    pedido: { aprovar: "retomada", voltar: "fila" },
    retomada: { recomecar: "fila" },
  };
  let atual = "fila";

  // Sem formulário, provedor, armazenamento ou relógio: o tour só troca o painel visível.
  for (const botao of document.querySelectorAll("[data-acao]")) {
    botao.disabled = false;
    botao.addEventListener("click", () => {
      const destino = caminhos[atual][botao.dataset.acao];
      if (!destino) return;
      etapas.get(atual).hidden = true;
      atual = destino;
      const painel = etapas.get(atual);
      painel.hidden = false;
      painel.querySelector("h2").focus();
    });
  }
})();
