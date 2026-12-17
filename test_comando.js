// Ciclo da conta fora da tela do escritório. O teste não cria sessão nem abre a cidade.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const eventos = new Map(), elementos = new Map();
function elemento() {
  return {
    hidden: true, open: false, style: {}, dataset: {}, filhos: [],
    append(...filhos) { this.filhos.push(...filhos); }, replaceChildren(...filhos) { this.filhos = filhos; },
    setAttribute() {}, removeAttribute() {}, reset() {},
    getContext: () => ({ clearRect() {} }), querySelector: () => null,
    addEventListener(nome, fn) { this[nome] = fn; },
  };
}
const document = {
  createElement: elemento,
  getElementById(id) {
    if (!elementos.has(id)) elementos.set(id, elemento());
    return elementos.get(id);
  },
};
const mundo = {}, config = { previa: false, base: "/instalacao" }, estado = { usuario: "ana" };
const localStorage = { removeItem(k) { delete this[k]; } };
let agora = Date.parse("2026-12-17T14:00:00Z");
const contexto = {
  window: { Gargalos: require("./static/gargalos.js") },
  Date: class extends Date { static now() { return agora; } },
  elem(tag, classe, texto) { return { tag, classe, textContent: texto, ...elemento() }; }, document, $: document.getElementById, mundo, config, estado, localStorage, trocando: false, estadoAndar: "principal",
  Missoes: require("./static/missoes.js"), Farol: require("./static/farol.js"), addEventListener: (k, fn) => eventos.set(k, fn),
  ResizeObserver: class { observe() {} }, cancelAnimationFrame() {},
  Andar: { atual: "principal", geracao: 0, perfil: () => ({ noSaguao: false }) },
  chaveContaFavoritos: () => config.base + "/" + estado.usuario, podeExibirRecepcao: () => true,
};
vm.runInNewContext(fs.readFileSync("static/comando.js", "utf8"), contexto);
const chave = (conta, andar, base = "/instalacao") => "firmopolis:cidade:1:" + JSON.stringify(base + "/" + conta) + ":" + andar;
for (const andar of ["principal", "aabbccdd"]) localStorage[chave("ana", andar)] = "plano";
localStorage[chave("bia", "principal")] = "novo";
localStorage[chave("ana", "principal", "/outra")] = "outra";
contexto.window.Comando.atualizar();
assert.equal(document.getElementById("abrir-cidade").hidden, true);
eventos.get("acesso:suspender")();
estado.usuario = "bia";
contexto.window.Comando.atualizar();
eventos.get("acesso:descartar")();
assert.equal(localStorage[chave("ana", "principal")], undefined);
assert.equal(localStorage[chave("ana", "aabbccdd")], undefined);
assert.equal(localStorage[chave("bia", "principal")], "novo");
assert.equal(localStorage[chave("ana", "principal", "/outra")], "outra");
let parou = false;
document.getElementById("cidade").keydown({ altKey: true, shiftKey: true, code: "KeyP", stopPropagation() { parou = true; } });
assert.equal(parou, false);
const cidade = document.getElementById("cidade"), gargalos = document.getElementById("cid-gargalos");
const lista = document.getElementById("cid-gargalos-lista");
const resumo = () => lista.filhos[0]?.filhos[1]?.textContent || "";
const foto = { fontes: { agentes: "pronto", ponte: "indisponivel" }, fila: [
  { origem: "agentes", id: "run:fixture", tipos: ["pergunta"], dado: { status: "waiting_input", desde: "2026-12-17T13:47:00Z" } },
] };
cidade.open = gargalos.open = true;
gargalos.hidden = false;
contexto.window.Comando.atualizarGargalos(foto);
assert.match(resumo(), /1 pergunta/);
estado.usuario = "carla"; contexto.Andar.atual = "bbccddee"; contexto.Andar.geracao++;
gargalos.toggle();
assert.match(resumo(), /Sem contagem atual confirmada/);
contexto.estadoAndar = contexto.Andar.atual;
contexto.window.Comando.atualizarGargalos(foto);
assert.match(resumo(), /1 pergunta/);
agora += 61000;
gargalos.toggle();   // uma foto da visita atual também vence se não vier leitura nova
assert.match(resumo(), /Sem contagem atual confirmada/);
console.log("Cidade OK — descarte da sessão, troca de andar, instalação, atalho e validade da leitura de gargalos.");
