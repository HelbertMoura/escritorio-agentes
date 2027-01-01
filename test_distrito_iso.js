"use strict";
// Testes unitários do motor isométrico 2:1 (static/distrito_iso.js) e integração na Sala de Comando.
const assert = require("node:assert/strict");
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const DistritoIso = require("./static/distrito_iso.js");

function criarCtxMock() {
  const ops = [];
  const textos = [];
  let pilha = 0;
  const ctx = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    font: "10px monospace",
    textAlign: "left",
    textBaseline: "alphabetic",
    save() { pilha++; },
    restore() { pilha--; },
    translate(x, y) { ops.push(["translate", Math.round(x * 100) / 100, Math.round(y * 100) / 100]); },
    scale(x, y) { ops.push(["scale", Math.round(x * 100) / 100, Math.round(y * 100) / 100]); },
    beginPath() { ops.push(["beginPath"]); },
    moveTo(x, y) { ops.push(["moveTo", Math.round(x * 10) / 10, Math.round(y * 10) / 10]); },
    lineTo(x, y) { ops.push(["lineTo", Math.round(x * 10) / 10, Math.round(y * 10) / 10]); },
    closePath() { ops.push(["closePath"]); },
    fill() { ops.push(["fill", ctx.fillStyle]); },
    stroke() { ops.push(["stroke", ctx.strokeStyle]); },
    arc(x, y, r) { ops.push(["arc", Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(r * 10) / 10]); },
    ellipse(x, y, rx, ry) { ops.push(["ellipse", Math.round(x * 10) / 10, Math.round(y * 10) / 10, rx, ry]); },
    fillRect(x, y, w, h) {
      const cor = ctx.fillStyle && typeof ctx.fillStyle === "object" && ctx.fillStyle.stops
        ? ["grad", ctx.fillStyle.stops]
        : ctx.fillStyle;
      ops.push(["fillRect", Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(w * 10) / 10, Math.round(h * 10) / 10, cor]);
    },
    strokeRect(x, y, w, h) { ops.push(["strokeRect", Math.round(x * 10) / 10, Math.round(y * 10) / 10, w, h, ctx.strokeStyle]); },
    createLinearGradient() {
      const stops = [];
      return { stops, addColorStop(p, c) { stops.push([p, c]); } };
    },
    measureText(t) { return { width: String(t).length * 5.2 }; },
    fillText(t, x, y) { textos.push([String(t), Math.round(x), Math.round(y), ctx.fillStyle]); },
    clearRect() {},
    setTransform() {},
  };
  return { ctx, ops, textos, getPilha: () => pilha };
}

// 1) Projeção isométrica real 2:1 (proj / unproj roundtrip + razão dx/dy = 2:1)
{
  const p0 = DistritoIso.proj(0, 0, 0);
  assert.deepEqual(p0, { x: 0, y: 0, depth: 0 });

  const pa = DistritoIso.proj(100, 0, 0);
  assert.equal(pa.x, 100);
  assert.equal(pa.y, 50);
  assert.equal(Math.abs(pa.x / pa.y), 2, "razão dx/dy deve ser 2:1 no eixo a");

  const pb = DistritoIso.proj(0, 80, 0);
  assert.equal(pb.x, -80);
  assert.equal(pb.y, 40);
  assert.equal(Math.abs(pb.x / pb.y), 2, "razão dx/dy deve ser 2:1 no eixo b");

  const pz = DistritoIso.proj(40, 20, 35);
  assert.equal(pz.x, 20);
  assert.equal(pz.y, 30 - 35);
  assert.equal(pz.depth, 60);

  for (const [a, b] of [[0, 0], [17, 42], [-25, 90], [123.5, 64.25]]) {
    const p = DistritoIso.proj(a, b, 0);
    const inv = DistritoIso.unproj(p.x, p.y);
    assert.ok(Math.abs(inv.a - a) < 1e-9, `roundtrip a falhou para (${a}, ${b})`);
    assert.ok(Math.abs(inv.b - b) < 1e-9, `roundtrip b falhou para (${a}, ${b})`);
  }
}

// 2) Painter's algorithm / z-sort estável
{
  const entrada = [
    { id: "c", depth: 30, camada: 1 },
    { id: "a", depth: 10, camada: 2 },
    { id: "b1", depth: 20, camada: 1 },
    { id: "b0", depth: 20, camada: 0 },
    { id: "b1b", depth: 20, camada: 1 },
  ];
  const saida = DistritoIso.ordenarProfundidade(entrada);
  assert.deepEqual(saida.map(x => x.id), ["a", "b0", "b1", "b1b", "c"]);
}

// 3) 3 fachadas distintas + selos ('!', '?', '✓') + janelas por atividade + crescimento por entregas
{
  const renderUm = p => {
    const m = criarCtxMock();
    const areas = DistritoIso.desenhar(m.ctx, 640, 380, {
      predios: [p],
      atual: p.id,
      ceu: { h: 22, escuro: 0.9, periodo: "Noite" },
      clima: "limpo",
    }, 0, { tema: "dm" });
    assert.equal(m.getPilha(), 0);
    assert.equal(areas.length, 1);
    return { ...m, areas };
  };

  const ofi = renderUm({ id: "p1", nome: "Oficina", estilo: "oficina", cor: "#eb7957", entregas: 10, ativas: 2, bloqueios: 0 });
  const tor = renderUm({ id: "p1", nome: "Torre", estilo: "torre", cor: "#648be1", entregas: 10, ativas: 2, bloqueios: 0 });
  const jar = renderUm({ id: "p1", nome: "Jardim", estilo: "jardim", cor: "#48b993", entregas: 10, ativas: 2, bloqueios: 0 });

  assert.notDeepEqual(ofi.ops, tor.ops, "oficina e torre devem desenhar geometrias distintas");
  assert.notDeepEqual(tor.ops, jar.ops, "torre e jardim devem desenhar geometrias distintas");
  assert.notDeepEqual(ofi.ops, jar.ops, "oficina e jardim devem desenhar geometrias distintas");

  // Altura cresce com marcos de entregas (1, 5, 15, 40)
  for (const estilo of ["oficina", "torre", "jardim"]) {
    const h0 = DistritoIso.alturaPredio({ estilo, entregas: 0 });
    const h1 = DistritoIso.alturaPredio({ estilo, entregas: 1 });
    const h5 = DistritoIso.alturaPredio({ estilo, entregas: 5 });
    const h15 = DistritoIso.alturaPredio({ estilo, entregas: 15 });
    const h40 = DistritoIso.alturaPredio({ estilo, entregas: 40 });
    assert.ok(h0 < h1 && h1 < h5 && h5 < h15 && h15 < h40, `altura deve crescer para ${estilo}`);
  }

  // Selos de estado: '!' (bloqueios), '?' (esperas), '✓' (ativas/trabalhos)
  const sBloq = renderUm({ id: "p1", nome: "A", estilo: "oficina", cor: "#eb7957", entregas: 2, bloqueios: 2, esperas: 1, ativas: 1 });
  const sEsp = renderUm({ id: "p2", nome: "B", estilo: "torre", cor: "#648be1", entregas: 2, bloqueios: 0, esperas: 3, ativas: 1 });
  const sOk = renderUm({ id: "p3", nome: "C", estilo: "jardim", cor: "#48b993", entregas: 2, bloqueios: 0, esperas: 0, ativas: 1 });
  assert.ok(sBloq.textos.some(t => t[0] === "!"), "selo '!' esperado quando bloqueios > 0");
  assert.ok(sEsp.textos.some(t => t[0] === "?"), "selo '?' esperado quando esperas > 0");
  assert.ok(sOk.textos.some(t => t[0] === "✓"), "selo '✓' esperado quando ativas/trabalhos > 0");

  // Janelas acendem em âmbar (#ffc54d / misturado) proporcional à atividade
  const contarLuz = r => r.ops.filter(op => op[0] === "fill" && typeof op[1] === "string" && /#ff/i.test(op[1])).length;
  const parado = renderUm({ id: "p9", nome: "Quieto", estilo: "torre", cor: "#648be1", entregas: 15, ativas: 0, trabalhos: 0, membros: [] });
  const ativo = renderUm({ id: "p9", nome: "Ativo", estilo: "torre", cor: "#648be1", entregas: 15, ativas: 5, trabalhos: 4, membros: ["a", "b", "c"], equipe: new Set(["a", "b", "c", "d"]) });
  assert.ok(contarLuz(ativo) > contarLuz(parado), "mais atividade deve acender mais janelas quentes");

  // Layout 1:1 para 1, 2, 4 e 12 projetos
  for (const n of [1, 2, 4, 12]) {
    const lista = Array.from({ length: n }, (_, i) => ({
      id: "id" + i, nome: "Proj " + i, estilo: ["oficina", "torre", "jardim"][i % 3], cor: "#648be1", entregas: i * 3,
    }));
    const m = criarCtxMock();
    const areas = DistritoIso.desenhar(m.ctx, 800, 380, { predios: lista, atual: "id0", ceu: { h: 14, escuro: 0 }, clima: "limpo" }, 0);
    assert.equal(areas.length, n, `deve mapear 1:1 ${n} projetos`);
  }
}

// 4) Hit-test preciso (inclui pós-pan/zoom e prioridade do prédio frontal em sobreposição)
{
  const predios = [
    { id: "a", nome: "Alpha", estilo: "oficina", cor: "#eb7957", entregas: 5, ativas: 1 },
    { id: "b", nome: "Beta", estilo: "torre", cor: "#648be1", entregas: 15, ativas: 2 },
    { id: "c", nome: "Gamma", estilo: "jardim", cor: "#48b993", entregas: 2, ativas: 0 },
  ];
  const cam = DistritoIso.criarCamera();
  const layout = DistritoIso.calcularLayout(predios, { atual: "a" });
  DistritoIso.enquadrarCamera(cam, layout.bounds, 800, 380);
  const m1 = criarCtxMock();
  const areas1 = DistritoIso.desenhar(m1.ctx, 800, 380, { predios, atual: "a", ceu: { h: 12, escuro: 0 }, clima: "limpo" }, 0, { camera: cam });
  const alvo = areas1.find(a => a.id === "b");
  const hit1 = DistritoIso.hitTest(areas1, alvo.x + alvo.w * 0.5, alvo.y + alvo.h * 0.5);
  assert.equal(hit1?.id, "b");

  // Pan + zoom
  DistritoIso.moverCamera(cam, 60, -25);
  DistritoIso.aplicarZoom(cam, 1.35, 400, 190, 800, 380);
  const m2 = criarCtxMock();
  const areas2 = DistritoIso.desenhar(m2.ctx, 800, 380, { predios, atual: "a", ceu: { h: 12, escuro: 0 }, clima: "limpo" }, 0, { camera: cam });
  const alvo2 = areas2.find(a => a.id === "b");
  assert.notEqual(alvo2.x, alvo.x, "pan/zoom deve mover posição projetada do prédio");
  const hit2 = DistritoIso.hitTest(areas2, alvo2.x + alvo2.w * 0.5, alvo2.y + alvo2.h * 0.5);
  assert.equal(hit2?.id, "b", "hitTest deve acertar o prédio após pan/zoom");

  // Prioridade do prédio mais à frente (maior depth) quando há sobreposição
  const sobrepostas = [
    { id: "tras", x: 100, y: 100, w: 60, h: 60, depth: 50, poly: [{ x: 100, y: 100 }, { x: 160, y: 100 }, { x: 160, y: 160 }, { x: 100, y: 160 }] },
    { id: "frente", x: 120, y: 120, w: 60, h: 60, depth: 120, poly: [{ x: 120, y: 120 }, { x: 180, y: 120 }, { x: 180, y: 180 }, { x: 120, y: 180 }] },
  ];
  assert.equal(DistritoIso.hitTest(sobrepostas, 140, 140)?.id, "frente");
  assert.equal(DistritoIso.hitTest(sobrepostas, 105, 105)?.id, "tras");
  assert.equal(DistritoIso.hitTest(sobrepostas, 10, 10), null);
}

// 5) 3 temas distintos + Toggle de vista e temas persistidos em localStorage (via comando.js)
{
  const p = [{ id: "p1", nome: "Core", estilo: "torre", cor: "#648be1", entregas: 10, ativas: 1 }];
  const rDm = criarCtxMock(), rSav = criarCtxMock(), rShi = criarCtxMock();
  DistritoIso.desenhar(rDm.ctx, 640, 360, { predios: p, ceu: { h: 20, escuro: 0.7 }, clima: "limpo" }, 0, { tema: "dm" });
  DistritoIso.desenhar(rSav.ctx, 640, 360, { predios: p, ceu: { h: 20, escuro: 0.7 }, clima: "limpo" }, 0, { tema: "savassi" });
  DistritoIso.desenhar(rShi.ctx, 640, 360, { predios: p, ceu: { h: 20, escuro: 0.7 }, clima: "limpo" }, 0, { tema: "shibuya" });
  assert.deepEqual(Object.keys(DistritoIso.TEMAS).sort(), ["dm", "savassi", "shibuya"]);
  assert.notDeepEqual(rDm.ops, rSav.ops);
  assert.notDeepEqual(rSav.ops, rShi.ops);
  assert.notDeepEqual(rDm.ops, rShi.ops);

  // Persistência em comando.js
  const storage = new Map();
  const elementos = new Map();
  const el = () => ({
    hidden: false, open: false, style: {}, dataset: {}, filhos: [],
    classList: { toggle() {}, add() {}, remove() {} },
    append(...f) { this.filhos.push(...f); },
    replaceChildren(...f) { this.filhos = f; },
    setAttribute() {}, removeAttribute() {}, reset() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => criarCtxMock().ctx,
    addEventListener(nome, fn) { this[nome] = fn; },
    clientWidth: 640, clientHeight: 380, width: 640, height: 380,
  });
  const doc = {
    createElement: el,
    getElementById(id) {
      if (!elementos.has(id)) elementos.set(id, el());
      return elementos.get(id);
    },
  };
  const ctxVm = {
    window: { DistritoIso, Gargalos: require("./static/gargalos.js"), matchMedia: () => ({ matches: false }) },
    document: doc, $: doc.getElementById,
    elem: (tag, cls, txt) => ({ tag, cls, textContent: txt, ...el() }),
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    mundo: {}, config: { previa: false, base: "/inst" }, estado: { usuario: "ana" },
    trocando: false, estadoAndar: "principal",
    Missoes: require("./static/missoes.js"), Farol: require("./static/farol.js"),
    addEventListener() {}, ResizeObserver: class { observe() {} }, cancelAnimationFrame() {},
    Andar: { atual: "principal", geracao: 0, perfil: () => ({ noSaguao: false }) },
    chaveContaFavoritos: () => "/inst/ana", podeExibirRecepcao: () => true,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "static/comando.js"), "utf8"), ctxVm);
  ctxVm.window.Comando.definirVista("classica");
  ctxVm.window.Comando.definirTema("shibuya");
  assert.equal(storage.get("firmopolis:cidade:vista"), "classica");
  assert.equal(storage.get("firmopolis:cidade:tema"), "shibuya");
  ctxVm.window.Comando.definirVista("iso");
  ctxVm.window.Comando.definirTema("savassi");
  assert.equal(storage.get("firmopolis:cidade:vista"), "iso");
  assert.equal(storage.get("firmopolis:cidade:tema"), "savassi");
}

// 6) Respeito a prefers-reduced-motion: reduce (quadros idênticos entre instantes t distintos)
{
  const dados = {
    predios: [
      { id: "a", nome: "Oficina", estilo: "oficina", cor: "#eb7957", entregas: 15, ativas: 2 },
      { id: "b", nome: "Torre", estilo: "torre", cor: "#648be1", entregas: 40, ativas: 1 },
    ],
    conexoes: [{ de: "a", para: "b", bloqueada: true }],
    rotas: [{ de: "a", para: "b" }],
    ceu: { h: 21, escuro: 0.85 },
    clima: "tempestade",
  };
  const r0 = criarCtxMock(), r1 = criarCtxMock(), rAnim = criarCtxMock();
  DistritoIso.desenhar(r0.ctx, 640, 360, dados, 0, { reducedMotion: true, tema: "dm" });
  DistritoIso.desenhar(r1.ctx, 640, 360, dados, 4800, { reducedMotion: true, tema: "dm" });
  assert.deepEqual(r0.ops, r1.ops, "reducedMotion deve manter o quadro estável entre tempos distintos");

  DistritoIso.desenhar(rAnim.ctx, 640, 360, dados, 4800, { reducedMotion: false, tema: "dm" });
  assert.notDeepEqual(r0.ops, rAnim.ops, "sem reducedMotion a cena deve animar normalmente");
}

// 7) Registro na whitelist ARQUIVOS de escritorio.py, static/distrito.js intacto e CSP-safe
{
  const esc = fs.readFileSync(path.join(__dirname, "escritorio.py"), "utf8");
  assert.match(esc, /"distrito_iso\.js"\s*:\s*"text\/javascript;\s*charset=utf-8"/, "distrito_iso.js deve estar em ARQUIVOS");

  const diffDistrito = execSync("git diff --stat static/distrito.js", { cwd: __dirname, encoding: "utf8" }).trim();
  assert.equal(diffDistrito, "", "static/distrito.js NÃO pode ser alterado");

  const html = fs.readFileSync(path.join(__dirname, "static/index.html"), "utf8");
  assert.ok(html.includes('src="distrito_iso.js?v=183"'), "index.html deve incluir distrito_iso.js?v=183");
  assert.ok(html.includes('href="comando.css?v=183"'), "index.html deve atualizar comando.css?v=183");
  assert.ok(html.includes('src="comando.js?v=183"'), "index.html deve atualizar comando.js?v=183");

  const isoSrc = fs.readFileSync(path.join(__dirname, "static/distrito_iso.js"), "utf8");
  assert.ok(!/https?:\/\//i.test(isoSrc), "distrito_iso.js deve ser 100% offline (sem URLs externas)");
  assert.ok(!/<script|\bstyle=/i.test(isoSrc), "distrito_iso.js deve respeitar CSP estrita");
}

console.log("DistritoIso OK — projeção 2:1, z-sort, fachadas/selos/luzes, hit-test pós-câmera, temas/persistência, reduced-motion e CSP/whitelist.");
