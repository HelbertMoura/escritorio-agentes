"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function navegador(timeout) {
  const chamadas = [], relogios = new Map(), intervalos = [], classes = new Set(["acesso-coberto"]);
  const doc = new Map(), janela = new Map(), navegacoes = [];
  let id = 0, agora = 0, semRede = false, pendente;
  const estado = {
    estado: "ativa", timeout_s: timeout, restante_s: timeout || 15, geracao: "atual",
    csrf: { atividade: "csrf-atividade", travar: "csrf-travar" },
  };
  const fetch = async (url, init) => {
    chamadas.push({ url, init });
    if (semRede) throw new Error("sem rede");
    if (url === "/api/acesso/estado") {
      if (pendente) await pendente;
      return { ok: true, status: 200, json: async () => ({ ...estado }) };
    }
    if (url === "/api/acesso/travar") { estado.estado = "travada"; estado.restante_s = 0; }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const window = {
    fetch, addEventListener: (t, f) => janela.set(t, f), dispatchEvent() {},
  };
  const location = {
    href: "https://local.test/#personalizar", origin: "https://local.test", pathname: "/",
    hash: "#personalizar", replace: url => navegacoes.push(String(url)),
  };
  const document = {
    hidden: false, documentElement: { classList: { contains: x => classes.has(x), add: x => classes.add(x), remove: x => classes.delete(x) } },
    getElementById: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => doc.set(t, f),
  };
  const sandbox = {
    window, document, location, URL, URLSearchParams, AbortController, AbortSignal, DOMException, Event,
    performance: { now: () => agora }, setInterval: f => intervalos.push(f),
    localStorage: { setItem() {} }, crypto: { randomUUID: () => "evento" },
    clearTimeout: t => relogios.delete(t),
    setTimeout: (fn, ms) => { relogios.set(++id, { fn, ms }); return id; },
  };
  vm.runInNewContext(fs.readFileSync("static/acesso.js", "utf8"), sandbox);
  return {
    estado, window, document, doc, janela, classes, chamadas, relogios, intervalos, navegacoes,
    agora: n => { agora = n; }, semRede: v => { semRede = v; },
    adiar: p => { pendente = p; },
    sinais: () => chamadas.filter(c => c.url === "/api/acesso/atividade"),
  };
}

async function rodar() {
  const n = navegador(300);
  await n.window.AcessoSessao.iniciado;
  assert.equal(n.classes.size, 0);
  assert.equal(n.window.AcessoSessao.ponteDireta(), false);
  n.intervalos[0]();
  n.doc.get("keydown")({ isTrusted: false });
  assert.equal(n.sinais().length, 0, "polling e evento fabricado não renovam");
  n.doc.get("pointerdown")({ isTrusted: true });
  n.doc.get("wheel")({ isTrusted: true });
  const curtos = [...n.relogios.values()].filter(r => r.ms <= 2000);
  assert.equal(curtos.length, 1);
  curtos[0].fn();
  assert.equal(n.sinais().length, 1);
  assert.equal(n.sinais()[0].init.headers["X-Acesso-CSRF"], "csrf-atividade");
  n.document.hidden = true;
  n.doc.get("visibilitychange")();
  n.doc.get("touchstart")({ isTrusted: true });
  n.intervalos[0]();
  assert.equal(n.sinais().length, 1, "aba oculta não informa atividade");
  await assert.rejects(n.window.fetch("/api/avisos"), { name: "AbortError" });
  assert.ok(n.classes.has("acesso-coberto"));

  n.semRede(true);
  n.document.hidden = false;
  await n.window.AcessoSessao.revalidar();
  assert.ok(n.classes.has("acesso-coberto"), "offline mantém a cobertura");
  n.semRede(false);
  await n.window.AcessoSessao.revalidar();
  assert.equal(n.classes.size, 0);
  let liberar;
  n.adiar(new Promise(resolve => { liberar = resolve; }));
  const bfcache = n.janela.get("pageshow")({ persisted: true });
  assert.ok(n.classes.has("acesso-coberto"), "BFCache cobre antes da resposta");
  liberar();
  await bfcache;
  await n.window.AcessoSessao.revalidar();
  assert.equal(n.classes.size, 0);

  const imediato = navegador(0);
  await imediato.window.AcessoSessao.iniciado;
  imediato.intervalos[0]();
  assert.equal(imediato.sinais().length, 1, "a aba visível renova a licença");
  imediato.document.hidden = true;
  imediato.doc.get("visibilitychange")();
  const trava = imediato.chamadas.find(c => c.url === "/api/acesso/travar");
  assert.equal(trava.init.keepalive, true);
  assert.deepEqual(JSON.parse(trava.init.body), { geracao: "atual" });
  assert.ok(imediato.classes.has("acesso-coberto"));
  imediato.document.hidden = false;
  await imediato.window.AcessoSessao.revalidar();
  assert.match(imediato.navegacoes[0], /\/desbloquear\?voltar=%2F#personalizar$/);

  console.log("Acesso: cobertura, atividade coalescida, offline, BFCache e licença imediata OK.");
}
rodar().catch(e => { console.error(e); process.exitCode = 1; });
