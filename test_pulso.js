"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Pulso = require("./static/pulso.js");

test("calcula distribuição proporcional com soma coerente e tolerância a zeros", () => {
  const d = Pulso.calcularDistribuicao({ esp: 2, trab: 3, livres: 3, fora: 2 });
  assert.equal(d.total, 10);
  assert.deepEqual(d.segmentos.map(s => [s.chave, s.pct]), [["esp", 20], ["trab", 30], ["livres", 30], ["fora", 20]]);

  const vazio = Pulso.calcularDistribuicao({});
  assert.equal(vazio.total, 0);
  assert.ok(vazio.segmentos.every(s => s.pct === 0));
});

test("ordena salas quentes priorizando pendências, depois atividade e ocupação", () => {
  const top = Pulso.resumirSalasQuentes([
    { nome: "Cozinha", ocupados: 3, trabalhando: 0, esperando: 0 },
    { nome: "Dev", ocupados: 4, trabalhando: 4, esperando: 0 },
    { nome: "Produto", ocupados: 2, trabalhando: 1, esperando: 2 },
    { nome: "Vazia", ocupados: 0, trabalhando: 0, esperando: 0 },
    { nome: "Suporte", ocupados: 1, trabalhando: 0, esperando: 1 },
    { nome: "Extra", ocupados: 1, trabalhando: 1, esperando: 0 },
  ]);
  assert.deepEqual(top.map(s => s.nome), ["Produto", "Suporte", "Dev", "Extra"]);
});

test("rebaixa ponte para parcial quando Tucano está parcial ou indisponível", () => {
  const fontes = Pulso.montarFontes({ agentes: "pronto", ponte: "pronto" }, { tucano: { estado: "parcial" } });
  assert.deepEqual(fontes.map(f => [f.id, f.estado]), [["agentes", "pronto"], ["ponte", "parcial"]]);

  const sem = Pulso.montarFontes({ agentes: "desligada", ponte: "desligada" }, null);
  assert.equal(sem[0].id, "nenhuma");
});
