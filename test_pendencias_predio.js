"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");

const app = readFileSync("static/app.js", "utf8");
const script = app.slice(app.indexOf("async function navegarPendenciaPredio"), app.indexOf('addEventListener("acesso:suspender"', app.indexOf("async function navegarPendenciaPredio")));
const agora = "2026-12-10T13:00:00Z";
const agente = { origem: "agentes", id: "run:r", tipo: "pergunta", desde: agora };
const terminal = { origem: "ponte", id: "term:t", tipo: "erro", desde: agora };
const id = "abcd1234";

function abrir() {
  const avisos = [], abertos = [];
  const c = {
    document: { hidden: false }, window: {},
    Andar: { atual: "principal", geracao: 0 }, estado: { usuario: "ana", conexao: "conectado" },
    andares: [{ id: "principal" }, { id }], trocando: false, navegacaoPredio: 0, filaRecepcao: [],
    temResumoPredio: () => true, podeExibirRecepcao: () => true, recepcaoDoAndarAtual: () => true,
    recepcaoUI: { fechar() {}, abrir: () => abertos.push("fila") }, $: () => ({ focus() {} }),
    avisarNavegacaoPredio: msg => avisos.push(msg),
    marcarAndarNaUrl() {},
    abrirItemRecepcao: item => { if (item) abertos.push(item.id); return !!item; },
    ponteDiretaNoAndar: () => false,
    buscar: async () => true,
    trocarAndar: async andar => { c.Andar.atual = andar; c.Andar.geracao++; return true; },
  };
  vm.createContext(c);
  vm.runInContext(readFileSync("static/recepcao.js", "utf8"), c);
  c.Recepcao = c.window.Recepcao;
  vm.runInContext(script, c);
  return { c, avisos, abertos, navegar: (...args) => c.navegarPendenciaPredio(...args) };
}

test("uma resposta tardia não abre uma ficha de outra visita ao mesmo andar", async () => {
  const { c, navegar, avisos, abertos } = abrir();
  let terminar;
  c.trocarAndar = andar => {
    c.Andar.atual = andar; c.Andar.geracao++;
    return new Promise(resolve => { terminar = resolve; });
  };
  c.filaRecepcao = c.Recepcao.normalizarFila(
    [{ run_id: "r", status: "waiting_input", desde: agora }], [], () => []);
  const p = navegar(id, agente);
  c.Andar.geracao += 2; // saiu desse andar e voltou com outra visita
  terminar(true);
  await p;
  assert.deepEqual(abertos, []);
  assert.match(avisos.at(-1), /conferir/);
});

test("uma pendência resolvida não é substituída por outro run ou pelo mesmo run com tipo novo", async () => {
  const { c, navegar, avisos, abertos } = abrir();
  c.filaRecepcao = c.Recepcao.normalizarFila([
    { run_id: "outro", status: "waiting_input", desde: agora },
    { run_id: "r", status: "waiting_approval", desde: agora },
  ], [], () => []);
  await navegar(id, agente);
  assert.deepEqual(abertos, []);
  assert.match(avisos.at(-1), /mudou ou foi resolvida/);
  await navegar(id, null);
  assert.deepEqual(abertos, ["fila"]);
});

test("terminal aguarda o espelho da visita e respeita cobertura de sessão durante a leitura", async () => {
  const { c, navegar, abertos } = abrir();
  let recebeu, terminar;
  const esperando = new Promise(resolve => { recebeu = resolve; });
  c.window.Ponte = { situacao: () => "servidor",
    atualizarEspelho: () => new Promise(resolve => { terminar = resolve; recebeu(); }) };
  const p = navegar(id, terminal);
  await esperando;
  assert.deepEqual(abertos, []);
  c.filaRecepcao = c.Recepcao.normalizarFila([], [{ id: "t", estado: "erro", desde: agora }], () => []);
  c.podeExibirRecepcao = () => false;
  terminar(true);
  await p;
  assert.deepEqual(abertos, []);
  c.podeExibirRecepcao = () => true;
  c.window.Ponte.atualizarEspelho = async () => true;
  await navegar(id, terminal);
  assert.deepEqual(abertos, ["term:t"]);
});
