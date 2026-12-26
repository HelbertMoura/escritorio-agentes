"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Paleta = require("./static/paleta.js");

const amostra = [
  { categoria: "pendencia", titulo: "Duda · Aprovar paleta", subtitulo: "Aprovação · agentes.chat", prioridade: 20, palavras: "duda aprovacao" },
  { categoria: "agente", titulo: "Cora", subtitulo: "Trabalhando · Novos", prioridade: 10, palavras: "cora dev" },
  { categoria: "agente", titulo: "Terminal Maestri", subtitulo: "Maestri · EscritorioAgentes", prioridade: 9, palavras: "maestri terminal ponte" },
  { categoria: "lugar", titulo: "Recepção", subtitulo: "Sala do andar", prioridade: 6, palavras: "sala recepcao" },
  { categoria: "lugar", titulo: "Corrigir checkout", subtitulo: "Missão · Bloqueada", prioridade: 10, palavras: "missao cidade checkout" },
  { categoria: "comando", titulo: "Abrir Cidade (Sala de comando)", subtitulo: "Prédios e fluxo", prioridade: 12, palavras: "cidade projetos" },
];

test("normaliza acentos e ordena pendências primeiro quando a consulta está vazia", () => {
  assert.equal(Paleta.normalizar("Recepção Ágil"), "recepcao agil");
  const { resultados } = Paleta.filtrarItens(amostra, "");
  assert.equal(resultados[0].categoria, "pendencia");
  assert.equal(resultados[0].titulo, "Duda · Aprovar paleta");
});

test("suporta prefixos !, @, # e > para filtrar por categoria", () => {
  const p = Paleta.filtrarItens(amostra, "!duda");
  assert.equal(p.categoria, "pendencia");
  assert.equal(p.resultados.length, 1);
  assert.equal(p.resultados[0].titulo, "Duda · Aprovar paleta");

  const a = Paleta.filtrarItens(amostra, "@maestri");
  assert.equal(a.categoria, "agente");
  assert.equal(a.resultados[0].titulo, "Terminal Maestri");

  const l = Paleta.filtrarItens(amostra, "#recepcao");
  assert.equal(l.categoria, "lugar");
  assert.equal(l.resultados[0].titulo, "Recepção");

  const c = Paleta.filtrarItens(amostra, ">cidade");
  assert.equal(c.categoria, "comando");
  assert.equal(c.resultados[0].titulo, "Abrir Cidade (Sala de comando)");
});

test("suporta busca por múltiplos tokens e agrupa mantendo ordem canônica", () => {
  const m = Paleta.filtrarItens(amostra, "cidade checkout");
  assert.equal(m.resultados.length, 1);
  assert.equal(m.resultados[0].titulo, "Corrigir checkout");

  const grupos = Paleta.agrupar(Paleta.filtrarItens(amostra, "").resultados);
  assert.deepEqual(grupos.map(g => g.categoria), ["pendencia", "agente", "lugar", "comando"]);
});
