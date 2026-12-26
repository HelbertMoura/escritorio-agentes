"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Bolso = require("./static/bolso.js");

test("organiza pendências e separa missões bloqueadas e ativas sem perder aviso de cobertura", () => {
  const res = Bolso.organizarBolso({
    pendencias: [{ id: "run:1", titulo: "Duda · Aprovar", tipo: "Aprovação" }],
    missoes: [
      { id: "m1", titulo: "API", entregue: false, bloqueada: true },
      { id: "m2", titulo: "UI", entregue: false, bloqueada: false },
      { id: "m3", titulo: "Feita", entregue: true, bloqueada: false },
    ],
    cobertura: { completa: false, aviso: "Leitura parcial." },
  });
  assert.equal(res.pendencias.length, 1);
  assert.equal(res.bloqueadas.length, 1);
  assert.equal(res.ativas.length, 1);
  assert.equal(res.totalAcaoCidade, 2);
  assert.equal(res.cobertura.completa, false);
});
