"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Missoes = require("./static/missoes.js");
const Fluxo = require("./static/fluxo_cidade.js");

test("expande roteiros respeitando o limite de 120 caracteres de cidade.py", () => {
  const etapas = Fluxo.expandirRoteiro("entrega", "Nova barra");
  assert.equal(etapas.length, 4);
  assert.ok(etapas[0].startsWith("Nova barra: "));

  const longo = Fluxo.expandirRoteiro("bug", "X".repeat(140));
  assert.ok(longo.every(t => t.length <= 120));
});

test("calcula estágios, caminho crítico, cadeia conectada e conexões entre prédios", () => {
  const pA = { id: "a", nome: "Core", estilo: "torre", cor: Missoes.cores[0] };
  const pB = { id: "b", nome: "App", estilo: "oficina", cor: Missoes.cores[1] };
  let plano = Missoes.vazio();
  plano = Missoes.mudar(plano, { acao: "criar", id: "m1", titulo: "Contrato API", depende: "", equipe: ["a:1"], projeto: pA }, 100);
  plano = Missoes.mudar(plano, { acao: "criar", id: "m2", titulo: "Tela Mobile", depende: "m1", equipe: ["a:2"], projeto: pB }, 200);
  plano = Missoes.mudar(plano, { acao: "criar", id: "m3", titulo: "Testes E2E", depende: "m2", equipe: ["a:2"], projeto: pB }, 300);
  plano = Missoes.mudar(plano, { acao: "criar", id: "m4", titulo: "Docs antigas", depende: "", equipe: [], projeto: pA }, 400);
  plano = Missoes.mudar(plano, { acao: "entregar", id: "m4" }, 500);

  const analise = Fluxo.analisarFluxo(plano, {}, null, Missoes);
  assert.deepEqual(analise.critico, ["m1", "m2", "m3"]);
  assert.equal(analise.totais.prontas, 1);
  assert.equal(analise.totais.bloqueadas, 2);
  assert.equal(analise.totais.entregues, 1);
  assert.deepEqual(analise.conexoes, [{ de: "a", para: "b", bloqueada: true }]);

  const cadeia = analise.cadeiaDe("m2");
  assert.deepEqual([...cadeia].sort(), ["m1", "m2", "m3"]);

  const soAtivas = Fluxo.filtrarMissoes(plano.tarefas, plano, "ativas", Missoes);
  assert.deepEqual(soAtivas.map(m => m.id), ["m1"]);
  const soBloq = Fluxo.filtrarMissoes(plano.tarefas, plano, "bloqueadas", Missoes);
  assert.deepEqual(soBloq.map(m => m.id), ["m2", "m3"]);
  const soEnt = Fluxo.filtrarMissoes(plano.tarefas, plano, "entregues", Missoes);
  assert.deepEqual(soEnt.map(m => m.id), ["m4"]);
});

test("analisarFluxo resiste a plano corrompido com ciclo sem estourar pilha", () => {
  const pA = { id: "a", nome: "Core", estilo: "torre", cor: Missoes.cores[0] };
  const ciclico = {
    projetos: [pA],
    tarefas: [
      { id: "c1", titulo: "A", depende: "c2", eventos: [{ em: 1, acao: "criar", projeto: "a", equipe: [], bloqueada: false }] },
      { id: "c2", titulo: "B", depende: "c1", eventos: [{ em: 2, acao: "criar", projeto: "a", equipe: [], bloqueada: false }] },
    ],
  };
  const res = Fluxo.analisarFluxo(ciclico, {}, "a", Missoes);
  assert.equal(res.totais.total, 2);
});

test("expande roteiro detalhado com portões humanos customizáveis e marca no fluxo", () => {
  const etapas = Fluxo.expandirRoteiroDetalhado("entrega", "Auth", [false, true, false, true]);
  assert.equal(etapas.length, 4);
  assert.equal(etapas[0].portao, false);
  assert.equal(etapas[1].portao, true);
  assert.ok(etapas[1].titulo.startsWith("[Portão] "));
  assert.ok(etapas[1].titulo.length <= 120);

  const pA = { id: "a", nome: "Core", estilo: "torre", cor: Missoes.cores[0] };
  let plano = Missoes.vazio();
  plano = Missoes.mudar(plano, { acao: "criar", id: "p1", titulo: etapas[1].titulo, depende: "", equipe: [], projeto: pA }, 10);
  const analise = Fluxo.analisarFluxo(plano, {}, "a", Missoes);
  assert.equal(analise.colunas.prontas[0].portaoHumano, true);
});
