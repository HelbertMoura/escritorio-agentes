"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const app = readFileSync("static/app.js", "utf8");
const c = { window: {} };
vm.createContext(c);
vm.runInContext(readFileSync("static/recepcao.js", "utf8"), c);
const { Recepcao } = c.window;
const novo = { run_id: "u", agente_id: "a", status: "waiting_external", url: "https://exemplo.invalid", rotulo: "Não exibir no aviso" };
const conhecido = { run_id: "a", agente_id: "a", status: "waiting_approval" };

test("espera desconhecida não ocupa o lugar de um pedido conhecido e é contada separadamente", () => {
  const pergunta = { run_id: "p", agente_id: "b", status: "waiting_input" };
  const atual = Recepcao.pendentes([novo, conhecido, pergunta], []);
  assert.equal(atual.total, 2);
  assert.deepEqual(Array.from(atual.agentes, a => a.run_id), ["a", "p"]);
  const lista = Recepcao.normalizarFila([novo, conhecido, pergunta], [], () => []);
  assert.deepEqual(Array.from(lista, item => item.tipos[0]), ["aprovacao", "pergunta"]);
  assert.equal(Recepcao.esperasNaoClassificadas({ trabalhos: [conhecido, novo], tarefas: [novo] }), 1);
  assert.equal(Recepcao.esperasNaoClassificadas({ trabalhos: [conhecido], tarefas: [novo] }), 1);
});

test("há aviso de espera não classificada independentemente do frescor e não aparece zero confirmado", () => {
  for (const s of ["pronto", "parcial", "desatualizado", "indisponivel"]) {
    const a = Recepcao.resumoFila(s, 0, 1);
    assert.equal(a.completa, false);
    assert.match(a.rotulo, /1 espera não classificada/i);
    assert.doesNotMatch(a.rotulo, /nenhuma pendência|nada esperando/i);
  }
  const a = Recepcao.resumoFila("pronto", 2, 3);
  assert.match(a.rotulo, /2 pendências visíveis.*3 esperas não classificadas/i);
});

test("cartão e marcador de espera sem classificação não criam ação de aprovação, resposta ou link", () => {
  const itens = [];
  c.Recepcao = Recepcao;
  c.estado = { tarefas: [] };
  c.elem = (tag, classe, texto) => {
    const o = { tag, classe, texto, setAttribute() {}, append() {} };
    itens.push(o); return o;
  };
  vm.runInContext(app.slice(app.indexOf("function cartaoPedido("), app.indexOf("\n// ---------- pendências na recepção")), c);
  vm.runInContext(app.slice(app.indexOf("function esperaSemTipoNoRun("), app.indexOf("\nfunction abrirConversa(")), c);
  vm.runInContext(app.slice(app.indexOf("function esperaVoce("), app.indexOf("\n", app.indexOf("function esperaVoce("))), c);
  assert.equal(c.esperaVoce({ trabalho: novo }), false);
  assert.equal(c.esperaVoce({ trabalho: { ...conhecido, url: novo.url } }), true);
  const aviso = c.cartaoPedido(novo, "Agente", "agente", true);
  assert.match(aviso.texto, /espera não classificada/i);
  c.estado = { tarefas: [{ ...novo, run_id: conhecido.run_id }] };
  assert.equal(c.esperaVoce({ trabalho: { ...conhecido, url: novo.url } }), false, "sem atalho para uma classificação contraditória");
  assert.match(c.cartaoPedido(conhecido, "Agente", "agente", true).texto, /espera não classificada/i);
  assert.ok(itens.every(el => el.tag !== "a" && el.tag !== "button"));
});

test("aviso da espera ambígua continua visível junto de pedidos confirmados", () => {
  const status = {
    attrs: new Set(), textContent: "",
    toggleAttribute(nome, ligado) { if (ligado) this.attrs.add(nome); else this.attrs.delete(nome); },
  };
  const lista = { contains: () => false, replaceChildren() {} };
  const el = { dataset: {} };
  const dom = { "recepc-lista": lista, "recepc-status": status, "recepc-proxima": {},
    "recepc-origem": { value: "" }, "recepc-tipo": { value: "" } };
  const runtime = { Recepcao, $: id => dom[id], document: { activeElement: null },
    estado: { agentes: [] }, situacaoRecepcao: "parcial", naoClassificadasRecepcao: 1,
    filaRecepcao: Recepcao.normalizarFila([conhecido], [], () => []),
    filaFiltrada: [], ultimaPendencia: null, recepcaoAssinatura: "",
    cartaoPedido: () => el };
  vm.createContext(runtime);
  vm.runInContext(app.slice(app.indexOf("function desenharFilaRecepcao("), app.indexOf("\nfunction posicionarRecepcao(")), runtime);
  runtime.desenharFilaRecepcao();
  assert.match(status.textContent, /1 espera não classificada/);
  // Sem este atributo, o CSS limita a linha a um pixel para manter somente o anúncio acessível.
  assert.ok(status.attrs.has("data-vazio"), "o aviso não pode ficar só disponível para leitores de tela");
  runtime.naoClassificadasRecepcao = 0;
  runtime.situacaoRecepcao = "pronto";
  runtime.desenharFilaRecepcao();
  assert.equal(status.attrs.has("data-vazio"), false, "fila comum não precisa de um aviso visível");
});
