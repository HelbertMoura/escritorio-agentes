"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Turno = require("./static/turno.js");

const p1 = { id: "run:1", origem: "agentes", tipos: ["aprovacao"], dado: { rotulo: "Aprovar post" } };
const p2 = { id: "run:2", origem: "agentes", tipos: ["pergunta"], dado: { rotulo: "Escolher horário" } };
const p3 = { id: "term:t1", origem: "ponte", tipos: ["aprovacao"], dado: { nome: "Claude · API" } };

test("mantém o item focado enquanto continua na fila e navega ciclicamente", () => {
  const st = Turno.criarEstado();
  st.ativo = true;
  let r = Turno.sincronizarFila(st, [p1, p2, p3]);
  assert.equal(r.atual.id, "run:1");
  assert.equal(Turno.progresso(st).indice, 1);

  assert.equal(Turno.mover(st, 1).id, "run:2");
  assert.equal(Turno.mover(st, -1).id, "run:1");
  assert.equal(Turno.mover(st, -1).id, "term:t1");

  r = Turno.sincronizarFila(st, [p1, p2, p3]);
  assert.equal(r.mudouFoco, false);
  assert.equal(r.destravado, false);
  assert.equal(st.atualId, "term:t1");
});

test("detecta pendência destravada, incrementa contador e avança para o próximo item", () => {
  const st = Turno.criarEstado();
  st.ativo = true;
  const nomes = new Map([["run:1", "Duda · Aprovar post"], ["run:2", "Gaia · Escolher horário"]]);
  Turno.sincronizarFila(st, [p1, p2], nomes);
  assert.equal(st.atualId, "run:1");

  const r = Turno.sincronizarFila(st, [p2], nomes);
  assert.equal(r.destravado, true);
  assert.equal(r.mudouFoco, true);
  assert.equal(st.resolvidos, 1);
  assert.equal(st.ultimoDestravado, "Duda · Aprovar post");
  assert.equal(r.atual.id, "run:2");
  assert.equal(Turno.progresso(st).percentual, 50);

  const fim = Turno.sincronizarFila(st, [], nomes, { situacao: "pronto", fontes: { agentes: "pronto" } });
  assert.equal(fim.destravado, true);
  assert.equal(fim.atual, null);
  assert.equal(st.resolvidos, 2);
  assert.equal(Turno.progresso(st).percentual, 100);
});

test("queda de fonte ou leitura indisponível nunca conta pendência como resolvida", () => {
  const st = Turno.criarEstado();
  st.ativo = true;
  Turno.sincronizarFila(st, [p3], null, { situacao: "pronto", fontes: { ponte: "pronto" } });
  assert.equal(st.atualId, "term:t1");

  // Ponte caiu: item some, mas origem não está "pronto".
  const queda = Turno.sincronizarFila(st, [], null, { situacao: "indisponivel", fontes: { ponte: "indisponivel" } });
  assert.equal(queda.destravado, false);
  assert.equal(st.resolvidos, 0);
  assert.equal(st.ultimoDestravado, "");
});
