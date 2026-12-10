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
    ponteDiretaNoAndar: () => false, ponteDiretaLigada: () => false,
    recarregarAndares: async () => ({ andar: c.Andar.atual }),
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

test("a ficha exige acesso ao destino depois da última leitura do espelho", async () => {
  const { c, navegar, abertos, avisos } = abrir();
  c.filaRecepcao = c.Recepcao.normalizarFila([], [{ id: "t", estado: "erro", desde: agora }], () => []);
  const passos = [];
  c.window.Ponte = { situacao: () => "servidor", atualizarEspelho: async () => { passos.push("espelho"); return true; } };
  c.recarregarAndares = async () => { passos.push("config"); return { andar: "principal" }; };
  await navegar(id, terminal);
  assert.deepEqual(passos, ["espelho", "config"]);
  assert.deepEqual(abertos, []);
  assert.match(avisos.at(-1), /conferir/);
});

function trecho(inicio, fim) {
  const pos = app.indexOf(inicio);
  return app.slice(pos, app.indexOf(fim, pos));
}

test("estado e acesso que chegaram fora de ordem não sobrescrevem a visita atual", async () => {
  const pedidos = [], fezNada = () => {};
  const c = {
    Andar: { atual: id, geracao: 3 }, Brincar: {}, TV: { atualizar: fezNada }, aparecer: true,
    trocando: false, config: {}, estado: null, estadoAndar: "", predio: { salas: [] }, window: {},
    performance, clearTimeout, setTimeout, andares: [],
    json: () => new Promise(resolve => pedidos.push(resolve)),
    $: () => ({ hidden: true }), recepcaoUI: null, aparencia: {},
    Clima: { definir: fezNada }, mundo: {}, falhou: false, localStorage: { setItem: fezNada },
    Vida: { sincronizar: fezNada, social: fezNada }, naSimulacao: () => false,
    modoDoServidor: fezNada, montar: fezNada, desenharFavoritos: fezNada, mostrarOlhando: fezNada,
    desenharPainel: fezNada, desenharEventos: fezNada, mostrarConexao: fezNada,
    paginaConversas: fezNada, enquadrarInicial: fezNada, vigiarSocial: fezNada, vigiarGreve: fezNada,
    mostrarElevador: fezNada,
  };
  vm.createContext(c);
  vm.runInContext(trecho("let releCedo", "// ---------- desenho"), c);
  vm.runInContext(trecho("let leituraElevador", "setInterval("), c);
  const velha = c.buscar(), nova = c.buscar();
  pedidos.pop()({ usuario: "ana", tarefa: "nova" });
  await nova;
  pedidos.pop()({ usuario: "ana", tarefa: "velha" });
  await velha;
  assert.equal(c.estado.tarefa, "nova");
  const configVelha = c.recarregarAndares(), configNova = c.recarregarAndares();
  pedidos.pop()({ andar: id, andares: [{ id }] });
  await configNova;
  pedidos.pop()({ andar: id, andares: [{ id }, { id: "revogado" }] });
  await configVelha;
  assert.deepEqual(c.config.andares, [{ id }]);
});

test("ficha aberta fecha quando chega uma nova espera com o mesmo terminal e tipo", () => {
  const { c } = abrir();
  const antiga = c.Recepcao.normalizarFila([], [{ id: "t", estado: "erro", desde: agora }], () => [])[0];
  c.fichaPendencia = c.Recepcao.identidadePendencia(antiga);
  c.filaRecepcao = [antiga];
  c.$ = () => ({ contains: () => true });
  let fechou = 0;
  c.fecharFichaDoAtalho = () => fechou++;
  vm.runInContext(trecho("function conferirFichaPendencia", "function desenharFilaRecepcao"), c);
  assert.equal(c.conferirFichaPendencia(), antiga);
  c.filaRecepcao = c.Recepcao.normalizarFila([], [{ id: "t", estado: "erro", desde: "2026-12-10T13:02:00Z" }], () => []);
  assert.equal(c.conferirFichaPendencia(), null);
  assert.equal(fechou, 1);
});
