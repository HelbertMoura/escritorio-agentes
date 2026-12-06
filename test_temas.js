"use strict";
// Tema do escritório (static/ajustes.js): o bloco só aparece para quem administra o prédio, a lista vem do servidor
// (nome, licença, quantidade de peças e qual está em uso) e "Aplicar" só vale depois da confirmação do servidor.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const EXPEDIENTE = fs.readFileSync("static/expediente.js", "utf8");
const AJUSTES = fs.readFileSync("static/ajustes.js", "utf8");
const ID = "a1b2c3d4";

// um elemento falso: guarda o que a tela escreve e aceita o que ela chama
function elemento(id = "") {
  const e = {
    id, hidden: false, textContent: "", value: "", className: "", disabled: false, checked: false, type: "", href: "",
    dataset: {}, style: {}, attrs: {}, filhos: [], ouvintes: {},
    addEventListener(t, f) { (e.ouvintes[t] ||= []).push(f); },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute: k => e.attrs[k] ?? null, removeAttribute(k) { delete e.attrs[k]; },
    replaceChildren(...f) { e.filhos = f; }, append(...f) { e.filhos.push(...f); }, prepend(...f) { e.filhos.unshift(...f); },
    before() {}, replaceWith() {}, focus() {}, select() {}, closest: () => elemento(), querySelector: () => elemento(), querySelectorAll: () => [],
    getContext: () => new Proxy({}, { get: () => () => {} }), classList: { toggle() {}, add() {}, remove() {} },
  };
  return e;
}

// o navegador falso: `respostas` diz o que cada rota devolve ({status, corpo}); `pedidos` e `envios` guardam o que saiu
function carregar({ hash = "", respostas = {} } = {}) {
  const ids = new Map(), pedidos = [], envios = [], recargas = [];
  const document = {
    getElementById: id => { if (!ids.has(id)) ids.set(id, elemento(id)); return ids.get(id); },
    createElement: tag => elemento(tag), querySelector: () => null, querySelectorAll: () => [], body: elemento("body"),
    get activeElement() { return null; },
  };
  const fetch = async (url, op = {}) => {
    pedidos.push(url); envios.push({ url, metodo: op.method || "GET", corpo: op.body ? JSON.parse(op.body) : null });
    const rota = url.split("?")[0], r = respostas[rota] || { status: 404, corpo: {} };
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.corpo };
  };
  const contexto = {
    document, fetch, location: { hash, href: "", reload: () => recargas.push(1) }, localStorage: null, window: {},
    setInterval() {}, setTimeout() {}, clearTimeout() {},
    Avatar: { OPCOES: { cores: [], olhos: [], acessorios: [] }, padrao: () => ({}), desenhar: () => ({}) },
    Festas: { temas: () => [{ chave: "generico", nome: "Festa", cores: [], falas: [] }], embutidas: () => [] }, Intl, JSON, Date, Math,
  };
  vm.runInNewContext(EXPEDIENTE, contexto);
  contexto.Andar = contexto.window.Andar;
  vm.runInNewContext(AJUSTES, contexto);
  return { Ajustes: contexto.window.Ajustes, $: document.getElementById, pedidos, envios, recargas };
}
const espera = () => new Promise(r => setImmediate(r));
const ADMIN = { papel: "admin", times: [], andares: [{ id: "principal", nome: "Térreo" }] };
const LISTAS = {
  "api/temas": { status: 200, corpo: { temas: [
    { nome: "padrao", licenca: "arte própria (PixelLab) e desenhada em código", pecas: 262, padrao: true, ativo: true },
    { nome: "minha-empresa", licenca: "arte da empresa", pecas: 3, padrao: false, ativo: false },
  ] } },
  "api/andares": { status: 200, corpo: { andares: [] } },
  "api/membros": { status: 200, corpo: { contas: [], convites: [] } },
  "api/perfil": { status: 200, corpo: { usuario: "ana" } },
};
const linhas = $ => $("temas-lista").filhos;
const botoes = $ => linhas($).map(l => [l.filhos[1].textContent, l.filhos[1].disabled]);

(async () => {
  // admin do prédio: o bloco aparece com a lista do servidor; o tema em uso fica marcado por texto e sem botão
  {
    const { Ajustes, $, pedidos } = carregar({ respostas: LISTAS });
    Ajustes.abrir(ADMIN);
    await espera(); await espera();
    assert.equal($("a-temas").hidden, false);
    assert.ok(pedidos.includes("api/temas"), "a lista vem do servidor, sem ?andar (o tema é do prédio)");
    assert.deepEqual(linhas($).map(l => l.filhos[0].filhos.map(x => x.textContent)),
      [["Tema padrão", "262 peças · arte própria (PixelLab) e desenhada em código"], ["minha-empresa", "3 peças · arte da empresa"]]);
    assert.deepEqual(botoes($), [["Em uso", true], ["Aplicar", false]], "o estado não depende só de cor");
    assert.equal($("temas-vazio").hidden, true);
  }

  // membro, admin de um andar e servidor que recusa: o bloco fica escondido e nada é pedido
  {
    const m = carregar({ respostas: LISTAS });
    m.Ajustes.abrir({ papel: "membro", times: [] });
    await espera(); await espera();
    assert.equal(m.$("a-temas").hidden, true, "membro não vê o tema");
    const e = carregar({ hash: `#andar=${ID}`, respostas: LISTAS });
    e.Ajustes.abrir({ papel: "admin", admin_predio: false, terreo: "saguao", andar: ID, times: [],
      andares: [{ id: "principal", nome: "Saguão" }, { id: ID, nome: "Empresa B" }] });
    await espera(); await espera();
    assert.equal(e.$("a-temas").hidden, true, "o admin de um andar não mexe no tema do prédio");
    const r = carregar({ respostas: { ...LISTAS, "api/temas": { status: 403, corpo: { erro: "papel" } } } });
    r.Ajustes.abrir(ADMIN);
    await espera(); await espera();
    assert.equal(r.$("a-temas").hidden, true, "servidor que recusa: a seção continua escondida");
    assert.ok(![...m.pedidos, ...e.pedidos].some(u => u.startsWith("api/temas")), "quem não administra o prédio não pede a lista");
  }

  // aplicar: POST com o nome, botões desabilitados enquanto espera e recarga só depois da confirmação
  {
    const { Ajustes, $, envios, recargas } = carregar({ respostas: { ...LISTAS, "api/tema": { status: 200, corpo: { temas: [] } } } });
    Ajustes.abrir(ADMIN);
    await espera(); await espera();
    const feito = linhas($)[1].filhos[1].ouvintes.click[0]();   // sem await: confere o estado enquanto espera
    assert.deepEqual(botoes($), [["Em uso", true], ["Aplicar", true]], "enquanto espera, ninguém clica de novo");
    assert.equal($("temas-aviso").textContent, "Aplicando…");
    await feito; await espera();
    const post = envios.find(x => x.metodo === "POST");
    assert.deepEqual([post.url, post.corpo], ["api/tema", { tema: "minha-empresa" }]);
    assert.equal(recargas.length, 1, "recarrega depois da confirmação");
    assert.match($("temas-aviso").textContent, /recarregando/);
  }

  // falha do servidor: mensagem, nada aplicado e os botões de volta
  {
    const { Ajustes, $, recargas } = carregar({ respostas: { ...LISTAS, "api/tema": { status: 400, corpo: { erro: "tema", mensagem: "Tema desconhecido ou inválido." } } } });
    Ajustes.abrir(ADMIN);
    await espera(); await espera();
    await linhas($)[1].filhos[1].ouvintes.click[0](); await espera();
    assert.equal(recargas.length, 0, "não recarrega: nada foi aplicado");
    assert.equal($("temas-aviso").textContent, "Não aplicou: Tema desconhecido ou inválido.");
    assert.equal($("temas-aviso").className, "aviso-form ruim");
    assert.deepEqual(botoes($), [["Em uso", true], ["Aplicar", false]]);
  }

  console.log("test_temas.js: ok");
})().catch(e => { console.error(e); process.exit(1); });
