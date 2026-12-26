"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Guerra = require("./static/guerra.js");

test("registra linha do tempo do incidente e gera Post-Mortem completo em Markdown", () => {
  const s = Guerra.criarSessao({ titulo: "Falha no deploy", severidade: "P1", inicio: 1_000_000 });
  Guerra.adicionarRegistro(s, { tipo: "sintoma", texto: "Healthcheck 502", em: 1_060_000 });
  Guerra.adicionarRegistro(s, { tipo: "acao", texto: "Rollback aprovado", em: 1_120_000 });
  Guerra.adicionarRegistro(s, { tipo: "prevencao", texto: "Adicionar smoke test antes do deploy", em: 1_180_000 });

  const md = Guerra.gerarPostMortemMarkdown(s, {
    cobertura: { completa: true },
    pendencias: [{ tipo: "Erro", titulo: "Terminal CI" }],
    bloqueiosCidade: [{ titulo: "Publicar v4" }],
  }, 1_300_000);

  assert.match(md, /# Post-Mortem · Falha no deploy/);
  assert.match(md, /P1 · Crítico/);
  assert.match(md, /5m 00s/);
  assert.match(md, /Healthcheck 502/);
  assert.match(md, /- \[ \] Adicionar smoke test antes do deploy/);
});
