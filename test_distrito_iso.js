"use strict";
// Testes unitários do motor isométrico 2:1 (Onda 1 + Onda 2), áudio procedural e integração na Sala de Comando.
const assert = require("node:assert/strict");
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const DistritoIso = require("./static/distrito_iso.js");
const DistritoAudio = require("./static/distrito_audio.js");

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
    rect() {},
    clip() {},
    rotate() {},
    measureText(t) { return { width: String(t).length * 5.2 }; },
    fillText(t, x, y) { textos.push([String(t), Math.round(x), Math.round(y), ctx.fillStyle]); },
    clearRect() {},
    setTransform() {},
  };
  return { ctx, ops, textos, getPilha: () => pilha };
}

function criarAudioCtxMock() {
  const criados = { oscs: 0, gains: 0, buffers: 0, fontes: 0, filtros: 0, suspends: 0, resumes: 0 };
  const mkParam = (v = 0) => ({
    value: v,
    setValueAtTime(val) { this.value = val; },
    setTargetAtTime(val) { this.value = val; },
    linearRampToValueAtTime(val) { this.value = val; },
    exponentialRampToValueAtTime(val) { this.value = val; },
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    destination: { id: "dest" },
    resume() { criados.resumes++; },
    suspend() { criados.suspends++; },
    createGain() {
      criados.gains++;
      return { gain: mkParam(0), connect() {}, disconnect() {} };
    },
    createDynamicsCompressor() {
      return { connect() {}, disconnect() {} };
    },
    createBiquadFilter() {
      criados.filtros++;
      return { type: "lowpass", frequency: mkParam(800), Q: mkParam(1), connect() {}, disconnect() {} };
    },
    createOscillator() {
      criados.oscs++;
      return { type: "sine", frequency: mkParam(440), connect() {}, start() {}, stop() {} };
    },
    createBuffer(ch, len) {
      criados.buffers++;
      return { getChannelData: () => new Float32Array(len) };
    },
    createBufferSource() {
      criados.fontes++;
      return { buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, stop() {} };
    },
  };
  return { ctx, criados };
}

// 1) Projeção isométrica real 2:1 (proj / unproj roundtrip + razão dx/dy = 2:1)
{
  assert.deepEqual(DistritoIso.proj(0, 0, 0), { x: 0, y: 0, depth: 0 });
  const pa = DistritoIso.proj(100, 0, 0);
  assert.equal(pa.x, 100);
  assert.equal(pa.y, 50);
  assert.equal(Math.abs(pa.x / pa.y), 2);
  const pb = DistritoIso.proj(0, 80, 0);
  assert.equal(Math.abs(pb.x / pb.y), 2);
  for (const [a, b] of [[0, 0], [17, 42], [-25, 90], [123.5, 64.25]]) {
    const p = DistritoIso.proj(a, b, 0);
    const inv = DistritoIso.unproj(p.x, p.y);
    assert.ok(Math.abs(inv.a - a) < 1e-9);
    assert.ok(Math.abs(inv.b - b) < 1e-9);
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
  assert.deepEqual(DistritoIso.ordenarProfundidade(entrada).map(x => x.id), ["a", "b0", "b1", "b1b", "c"]);
}

// 3) P2.1: hex() suporta rgb()/rgba()/#rgb/#rrggbb + tom 'fechado' aplicado de dia (noite < 0.2)
{
  assert.equal(DistritoIso.hex("#f0a"), "#ff00aa");
  assert.equal(DistritoIso.hex("#112233"), "#112233");
  assert.equal(DistritoIso.hex("rgb(255, 128, 0)"), "#ff8000");
  assert.equal(DistritoIso.hex("rgba(10, 20, 30, 0.5)"), "#0a141e");
  assert.equal(DistritoIso.hex("invalida"), "#5cc4ea");

  const p = [{ id: "p1", nome: "Core", estilo: "oficina", cor: "#eb7957", entregas: 5 }];
  const rLimpo = criarCtxMock(), rChuva = criarCtxMock();
  DistritoIso.desenhar(rLimpo.ctx, 640, 360, { predios: p, ceu: { h: 12, escuro: 0.05, cima: "rgb(72, 121, 180)", baixo: "rgb(234, 217, 189)" }, clima: "limpo" }, 0);
  DistritoIso.desenhar(rChuva.ctx, 640, 360, { predios: p, ceu: { h: 12, escuro: 0.05, cima: "rgb(72, 121, 180)", baixo: "rgb(234, 217, 189)" }, clima: "nublado" }, 0);
  const gradLimpo = rLimpo.ops.find(o => o[0] === "fillRect" && Array.isArray(o[5]))[5];
  const gradChuva = rChuva.ops.find(o => o[0] === "fillRect" && Array.isArray(o[5]))[5];
  assert.notDeepEqual(gradLimpo, gradChuva, "céu de dia nublado deve ficar visivelmente diferente de limpo");
}

// 4) P2.5: Hardening NaN/zero/negativo em aplicarZoom e desenhar
{
  const cam = DistritoIso.criarCamera({ zoom: 1.2 });
  DistritoIso.aplicarZoom(cam, NaN, 100, 100, 640, 360);
  assert.equal(cam.zoom, 1.2);
  DistritoIso.aplicarZoom(cam, 0, 100, 100, 640, 360);
  assert.equal(cam.zoom, 1.2);
  DistritoIso.aplicarZoom(cam, -2, 100, 100, 640, 360);
  assert.equal(cam.zoom, 1.2);
  DistritoIso.aplicarZoom(cam, Infinity, 100, 100, 640, 360);
  assert.equal(cam.zoom, 1.2);

  const m = criarCtxMock();
  const a = DistritoIso.desenhar(m.ctx, 0, 0, { predios: [], clima: "chuva" }, 100);
  assert.equal(Array.isArray(a), true);
  assert.equal(m.getPilha(), 0);
}

// 5) P2.3: Roteamento ortogonal em L (Manhattan) da van + parada e entrega física
{
  const predios = Array.from({ length: 6 }, (_, i) => ({
    id: "p" + i, nome: "Proj " + i, estilo: ["oficina", "torre", "jardim"][i % 3], cor: "#648be1", entregas: i * 4,
  }));
  const layout = DistritoIso.calcularLayout(predios, { tema: "dm" });
  const waypoints = DistritoIso.calcularRotaVan("p0", "p5", layout);
  assert.ok(waypoints.length >= 2, "rota da van deve ter ao menos 2 pontos");
  for (let i = 1; i < waypoints.length; i++) {
    const p0 = waypoints[i - 1], p1 = waypoints[i];
    const ehHorizontal = Math.abs(p1.b - p0.b) < 0.01;
    const ehVertical = Math.abs(p1.a - p0.a) < 0.01;
    assert.ok(ehHorizontal || ehVertical, `segmento ${i} deve ser estritamente ortogonal (${JSON.stringify(p0)} -> ${JSON.stringify(p1)})`);
  }
  // Nunca atravessa o interior de nenhum prédio/lote
  for (let i = 1; i < waypoints.length; i++) {
    const p0 = waypoints[i - 1], p1 = waypoints[i];
    for (let s = 0; s <= 10; s++) {
      const a = p0.a + (p1.a - p0.a) * (s / 10);
      const b = p0.b + (p1.b - p0.b) * (s / 10);
      for (const bl of layout.blocos) {
        const dentro = a > bl.a0 + 0.5 && a < bl.a0 + bl.aw - 0.5 && b > bl.b0 + 0.5 && b < bl.b0 + bl.bw - 0.5;
        assert.equal(dentro, false, `rota da van nunca deve entrar no bloco (${bl.r},${bl.c})`);
      }
    }
  }
  // Render na fase de entrega (quadro 75 -> 75 * 80 = 6000ms) inclui van + pacote luminoso
  const m = criarCtxMock();
  const res = DistritoIso.desenhar(m.ctx, 800, 400, { predios, rotas: [{ de: "p0", para: "p5" }], ceu: { h: 19, escuro: 0.4 } }, 75 * 80, { tema: "dm" });
  assert.ok(res.atores.some(at => at.tipo === "van"), "van de entregas deve estar presente em res.atores");
  assert.ok(m.ops.some(o => o[0] === "fillRect" && o[5] === "#ffc54d"), "pacote luminoso/pisca-alerta âmbar deve ser desenhado na entrega");
}

// 6) Fachadas distintas, selos, crescimento por entregas e janelas por atividade
{
  const renderUm = p => {
    const m = criarCtxMock();
    const areas = DistritoIso.desenhar(m.ctx, 640, 380, { predios: [p], atual: p.id, ceu: { h: 22, escuro: 0.9 }, clima: "limpo" }, 0, { tema: "dm" });
    assert.equal(m.getPilha(), 0);
    assert.equal(areas.length, 1);
    return { ...m, areas };
  };
  const ofi = renderUm({ id: "p1", nome: "Oficina", estilo: "oficina", cor: "#eb7957", entregas: 10, ativas: 2 });
  const tor = renderUm({ id: "p1", nome: "Torre", estilo: "torre", cor: "#648be1", entregas: 10, ativas: 2 });
  const jar = renderUm({ id: "p1", nome: "Jardim", estilo: "jardim", cor: "#48b993", entregas: 10, ativas: 2 });
  assert.notDeepEqual(ofi.ops, tor.ops);
  assert.notDeepEqual(tor.ops, jar.ops);
  assert.notDeepEqual(ofi.ops, jar.ops);

  for (const estilo of ["oficina", "torre", "jardim"]) {
    const hs = [0, 1, 5, 15, 40].map(entregas => DistritoIso.alturaPredio({ estilo, entregas }));
    for (let i = 1; i < hs.length; i++) assert.ok(hs[i] > hs[i - 1]);
  }
  const sBloq = renderUm({ id: "p1", nome: "A", estilo: "oficina", cor: "#eb7957", entregas: 2, bloqueios: 2, esperas: 1, ativas: 1 });
  const sEsp = renderUm({ id: "p2", nome: "B", estilo: "torre", cor: "#648be1", entregas: 2, bloqueios: 0, esperas: 3, ativas: 1 });
  const sOk = renderUm({ id: "p3", nome: "C", estilo: "jardim", cor: "#48b993", entregas: 2, bloqueios: 0, esperas: 0, ativas: 1 });
  assert.ok(sBloq.textos.some(t => t[0] === "!"));
  assert.ok(sEsp.textos.some(t => t[0] === "?"));
  assert.ok(sOk.textos.some(t => t[0] === "✓"));
}

// 7) Landmarks dos 3 distritos presentes, sem colisão com prédios reais (0..16 projetos) e clicáveis
{
  const esperados = {
    dm: ["dm-torre", "dm-cafe", "dm-lago", "dm-estacao"],
    savassi: ["savassi-coreto", "savassi-pampulha", "savassi-paodequeijo"],
    shibuya: ["shibuya-scramble", "shibuya-hachiko", "shibuya-konbini"],
  };
  for (const tema of Object.keys(esperados)) {
    for (const n of [0, 1, 4, 12, 16]) {
      const lista = Array.from({ length: n }, (_, i) => ({
        id: "p" + i, nome: "Proj " + i, estilo: ["oficina", "torre", "jardim"][i % 3], cor: "#648be1", entregas: i * 2,
      }));
      const layout = DistritoIso.calcularLayout(lista, { tema });
      const ids = layout.landmarks.map(l => l.id);
      for (const idEsp of esperados[tema]) {
        assert.ok(ids.includes(idEsp), `landmark ${idEsp} deve existir no tema ${tema} com ${n} projetos`);
      }
      // Nenhum prédio real deve ocupar o mesmo bloco da praça ou parque2
      for (const l of layout.lotes) {
        assert.notDeepEqual([l.r, l.c], [layout.blocos.find(b => b.tipo === "praca").r, layout.blocos.find(b => b.tipo === "praca").c]);
        assert.notDeepEqual([l.r, l.c], [layout.blocos.find(b => b.tipo === "landmark").r, layout.blocos.find(b => b.tipo === "landmark").c]);
      }
      const m = criarCtxMock();
      const areas = DistritoIso.desenhar(m.ctx, 800, 420, { predios: lista, ceu: { h: 17.5, escuro: 0.2 }, clima: "chuva" }, 1200, { tema });
      assert.equal(areas.length, n);
      for (const idEsp of esperados[tema]) {
        const hitLm = areas.landmarks.find(x => x.id === idEsp);
        assert.ok(hitLm, `landmark ${idEsp} deve ter área clicável`);
        const acerto = DistritoIso.hitTestInteracao(areas.landmarks, hitLm.cx, hitLm.cy);
        assert.equal(acerto?.id, idEsp, `hitTestInteracao deve acertar ${idEsp}`);
      }
    }
  }
}

// 8) Semáforo Scramble Diagonal (Shibuya): ciclo veiculos/transicao/pedestres + override por clique
{
  const v = DistritoIso.estadoSemaforo(1000);
  assert.equal(v.fase, "veiculos");
  assert.equal(v.verdeVeiculo, true);
  assert.equal(v.verdePedestre, false);

  const tr = DistritoIso.estadoSemaforo(6000);
  assert.equal(tr.fase, "transicao");
  assert.equal(tr.verdeVeiculo, false);
  assert.equal(tr.verdePedestre, false);

  const pd = DistritoIso.estadoSemaforo(8500);
  assert.equal(pd.fase, "pedestres");
  assert.equal(pd.verdePedestre, true);
  assert.equal(pd.verdeVeiculo, false);

  const ov = DistritoIso.estadoSemaforo(1000, { fase: "pedestres", inicio: 800, ate: 6000, duracao: 5200 });
  assert.equal(ov.fase, "pedestres");
  assert.equal(ov.verdePedestre, true);
}

// 9) Interações de rua clicáveis + micro-evento + estabilidade em reducedMotion
{
  for (const id of ["dm-torre", "dm-cafe", "dm-lago", "dm-estacao", "savassi-coreto", "savassi-pampulha", "savassi-paodequeijo", "shibuya-scramble", "shibuya-hachiko", "shibuya-konbini"]) {
    const ev = DistritoIso.dispararInteracao({ id }, 1000);
    assert.ok(ev && ev.id === id && ev.fim > ev.inicio && ev.texto.length > 5 && ev.som, `interação válida para ${id}`);
  }
  assert.equal(DistritoIso.dispararInteracao({ id: "inexistente" }, 0), null);

  const evCafe = DistritoIso.dispararInteracao({ id: "dm-cafe" }, 0);
  const dados = {
    predios: [{ id: "a", nome: "Oficina", estilo: "oficina", cor: "#eb7957", entregas: 10, ativas: 2 }],
    ceu: { h: 21, escuro: 0.85 }, clima: "tempestade",
  };
  const r0 = criarCtxMock(), r1 = criarCtxMock(), rAnim = criarCtxMock();
  DistritoIso.desenhar(r0.ctx, 640, 360, dados, 0, { reducedMotion: true, tema: "dm", interacaoAtiva: evCafe });
  DistritoIso.desenhar(r1.ctx, 640, 360, dados, 4800, { reducedMotion: true, tema: "dm", interacaoAtiva: evCafe });
  assert.deepEqual(r0.ops, r1.ops, "reducedMotion deve manter o quadro idêntico entre instantes");
  DistritoIso.desenhar(rAnim.ctx, 640, 360, dados, 2400, { reducedMotion: false, tema: "dm", interacaoAtiva: evCafe });
  assert.notDeepEqual(r0.ops, rAnim.ops, "micro-evento animado deve alterar o quadro sem reducedMotion");
}

// 10) Follow Camera (iniciarFollow, atualizarFollow acompanhando ator, cancelarFollow)
{
  const cam = DistritoIso.criarCamera({ x: 0, y: 0, zoom: 1.0 });
  const follow = DistritoIso.iniciarFollow({ id: "van:entrega", tipo: "van", nome: "Van Alpha" });
  assert.equal(follow.ativo, true);
  assert.equal(follow.alvoId, "van:entrega");
  const atores = [{ id: "van:entrega", wx: 120, wy: -40, nome: "Van Alpha" }];
  assert.equal(DistritoIso.atualizarFollow(cam, follow, atores, 0.5), true);
  assert.ok(cam.x > 40 && cam.y < -15 && cam.zoom > 1.1, "câmera deve mover/zoom em direção ao ator");
  DistritoIso.cancelarFollow(follow);
  assert.equal(follow.ativo, false);
  const xAntes = cam.x;
  assert.equal(DistritoIso.atualizarFollow(cam, follow, atores, 0.5), false);
  assert.equal(cam.x, xAntes, "câmera não deve se mover após cancelamento do follow");
}

// 11) DistritoAudio: opt-in estrito, mock AudioContext, 3 temas, clima/lago e parada imediata
{
  assert.equal(DistritoAudio.estado().ativo, false, "áudio deve começar desligado por padrão");
  assert.equal(DistritoAudio.estado().temContexto, false, "nenhum AudioContext criado no boot");
  assert.equal(DistritoAudio.tocarEfeito("agua"), false, "não deve tocar efeito enquanto mudo");

  const { ctx, criados } = criarAudioCtxMock();
  assert.equal(DistritoAudio.ativar({ ctxFactory: () => ctx, tema: "dm", clima: "chuva", proximidadeLago: 0.7 }), true);
  assert.equal(DistritoAudio.estado().ativo, true);
  assert.equal(DistritoAudio.estado().temContexto, true);
  assert.ok(criados.oscs > 0, "deve sintetizar acordes no tema dm");
  assert.ok(DistritoAudio.MAX_GAIN <= 0.14, "masterGain deve respeitar clamp <= 0.14");

  assert.equal(DistritoAudio.definirTema("savassi"), "savassi");
  assert.equal(DistritoAudio.definirTema("shibuya"), "shibuya");
  DistritoAudio.atualizarAmbiente({ clima: "tempestade", proximidadeLago: 0.9 });
  assert.equal(DistritoAudio.estado().clima, "tempestade");
  assert.equal(DistritoAudio.estado().proximidadeLago, 0.9);
  assert.equal(DistritoAudio.tocarEfeito("cafe"), true);

  assert.equal(DistritoAudio.desativar(), false);
  assert.equal(DistritoAudio.estado().ativo, false);
  assert.ok(criados.suspends >= 1, "desativar deve suspender o AudioContext imediatamente");
}

// 12) Integração comando.js: P2.2 (suprimirClique reset), P2.4 (role application só no iso), Follow ESC/pan/zoom, persistência
{
  const storage = new Map();
  const elementos = new Map();
  const attrs = new Map();
  const el = id => {
    const obj = {
      id, hidden: false, open: false, style: {}, dataset: {}, filhos: [],
      classList: { toggle() {}, add() {}, remove() {} },
      append(...f) { this.filhos.push(...f); },
      replaceChildren(...f) { this.filhos = f; },
      setAttribute(k, v) { if (!attrs.has(id)) attrs.set(id, {}); attrs.get(id)[k] = v; },
      removeAttribute(k) { if (attrs.has(id)) delete attrs.get(id)[k]; },
      reset() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      getContext: () => criarCtxMock().ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 380 }),
      addEventListener(nome, fn) { this[nome] = fn; },
      clientWidth: 640, clientHeight: 380, width: 640, height: 380,
    };
    return obj;
  };
  const doc = {
    hidden: false,
    createElement: () => el("tmp"),
    getElementById(id) {
      if (!elementos.has(id)) elementos.set(id, el(id));
      return elementos.get(id);
    },
    addEventListener(nome, fn) { this[nome] = fn; },
  };
  const ctxVm = {
    window: { DistritoIso, DistritoAudio, Gargalos: require("./static/gargalos.js"), matchMedia: () => ({ matches: false }) },
    document: doc, $: doc.getElementById,
    elem: (tag, cls, txt) => ({ tag, cls, textContent: txt, ...el("el") }),
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    mundo: {}, config: { previa: false, base: "/inst" }, estado: { usuario: "ana" },
    trocando: false, estadoAndar: "principal",
    Missoes: require("./static/missoes.js"), Farol: require("./static/farol.js"),
    addEventListener() {}, ResizeObserver: class { observe() {} }, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {},
    Andar: { atual: "principal", geracao: 0, perfil: () => ({ noSaguao: false }) },
    chaveContaFavoritos: () => "/inst/ana", podeExibirRecepcao: () => true,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "static/comando.js"), "utf8"), ctxVm);

  ctxVm.window.Comando.definirVista("classica");
  assert.equal(storage.get("firmopolis:cidade:vista"), "classica");
  assert.equal(attrs.get("cid-vista")?.role, "img", "fora do modo iso o canvas deve ter role='img'");
  assert.equal(attrs.get("cid-vista")?.tabindex, undefined, "fora do modo iso o canvas deve remover tabindex");

  ctxVm.window.Comando.definirVista("iso");
  assert.equal(attrs.get("cid-vista")?.role, "application", "no modo iso o canvas deve ter role='application'");
  assert.equal(attrs.get("cid-vista")?.tabindex, "0", "no modo iso o canvas deve restaurar tabindex='0'");

  ctxVm.window.Comando.definirTema("shibuya");
  assert.equal(storage.get("firmopolis:cidade:tema"), "shibuya");

  // Verifica P2.2: suprimirClique é resetado no pointerdown com 1 ponteiro
  const comandoSrc = fs.readFileSync(path.join(__dirname, "static/comando.js"), "utf8");
  assert.match(comandoSrc, /if\s*\(\s*ponteirosAtivos\.size\s*===\s*1\s*\)\s*\{\s*suprimirClique\s*=\s*false;/);
}

// 13) Whitelist ARQUIVOS, ?v=186 uniforme, CREDITS.txt, CSP-safe e static/distrito.js intacto
{
  const esc = fs.readFileSync(path.join(__dirname, "escritorio.py"), "utf8");
  assert.match(esc, /"atlas_hd_art\.js"\s*:\s*"text\/javascript;\s*charset=utf-8"/);
  assert.match(esc, /"atlas_hd_engine\.js"\s*:\s*"text\/javascript;\s*charset=utf-8"/);
  assert.match(esc, /"distrito_iso\.js"\s*:\s*"text\/javascript;\s*charset=utf-8"/);
  assert.match(esc, /"distrito_audio\.js"\s*:\s*"text\/javascript;\s*charset=utf-8"/);
  const svgs = ["map", "stack", "moon", "mountain", "sparkles", "eye", "music", "zoom-in", "refresh", "camera"];
  for (const s of svgs) {
    assert.match(esc, new RegExp(`"icones/move/${s}\\.svg"\\s*:\\s*"image/svg\\+xml"`), `SVG ${s}.svg deve estar em ARQUIVOS`);
    assert.ok(fs.existsSync(path.join(__dirname, "static/icones/move", `${s}.svg`)), `arquivo ${s}.svg deve existir`);
  }
  const credits = fs.readFileSync(path.join(__dirname, "static/icones/move/CREDITS.txt"), "utf8");
  assert.ok(credits.includes("camera"), "CREDITS.txt deve listar camera");
  const atlasCredits = fs.readFileSync(path.join(__dirname, "static/atlas/CREDITS.txt"), "utf8");
  assert.ok(atlasCredits.includes("DanisFabric") && atlasCredits.includes("MIT License"), "atlas/CREDITS.txt deve conter licença MIT pixel-city-atlas");
  assert.ok(atlasCredits.includes("nb3-pixel-character-craft") && atlasCredits.includes("cayden970207"), "atlas/CREDITS.txt deve conter créditos NB3");
  assert.ok(atlasCredits.includes("CC0 1.0 Universal"), "atlas/CREDITS.txt deve conter atribuição CC0 1.0");
  const cameraSvg = fs.readFileSync(path.join(__dirname, "static/icones/move/camera.svg"), "utf8");
  assert.ok(cameraSvg.includes("#bfe4fc") && cameraSvg.includes("#fffdfc"), "camera.svg deve ter corpo claro e flash de alto contraste");
  assert.ok(!/<script|https?:\/\/(?!www\.w3\.org\/2000\/svg|frommove\.com)/i.test(cameraSvg), "camera.svg deve ser limpo e offline");
  const refreshSvg = fs.readFileSync(path.join(__dirname, "static/icones/move/refresh.svg"), "utf8");
  assert.ok(!/stroke\s*=\s*["']#591337["']/i.test(refreshSvg), "refresh.svg não deve usar stroke escuro #591337 sobre fundo grafite");

  const instalar = fs.readFileSync(path.join(__dirname, "instalar.sh"), "utf8");
  assert.ok(instalar.includes("static/icones/move/*.svg") && instalar.includes("static/icones/move/CREDITS.txt"), "instalar.sh deve copiar todos os SVGs e CREDITS.txt");
  assert.ok(instalar.includes("static/atlas/CREDITS.txt"), "instalar.sh deve copiar static/atlas/CREDITS.txt");

  const diffDistrito = execSync("git diff --stat static/distrito.js", { cwd: __dirname, encoding: "utf8" }).trim();
  assert.equal(diffDistrito, "", "static/distrito.js NÃO pode ser alterado");

  const html = fs.readFileSync(path.join(__dirname, "static/index.html"), "utf8");
  assert.ok(html.includes('src="atlas_hd_art.js?v=186"'));
  assert.ok(html.includes('src="atlas_hd_engine.js?v=186"'));
  assert.ok(html.includes('src="distrito_iso.js?v=186"'));
  assert.ok(html.includes('src="distrito_audio.js?v=186"'));
  assert.ok(html.includes('href="comando.css?v=186"'));
  assert.ok(html.includes('src="comando.js?v=186"'));
  assert.ok(html.includes('id="cid-iso-postal"'));
  assert.ok(html.includes('id="cid-iso-rua"'));
  assert.ok(html.includes('src="icones/move/camera.svg?v=186"'));
  assert.ok(html.indexOf('atlas_hd_art.js?v=186') < html.indexOf('atlas_hd_engine.js?v=186'));
  assert.ok(html.indexOf('atlas_hd_engine.js?v=186') < html.indexOf('distrito_iso.js?v=186'));
  const versoes = [...new Set(html.match(/\?v=\d+/g) || [])];
  assert.deepEqual(versoes, ["?v=186"], "TODOS os ?v= em index.html devem ser exatamente ?v=186");
  assert.ok(!/\bstyle\s*=/i.test(html.split('id="cidade"')[1].split("</dialog>")[0]), "modal #cidade não deve ter style= inline");

  for (const arq of ["static/distrito_iso.js", "static/distrito_audio.js"]) {
    const src = fs.readFileSync(path.join(__dirname, arq), "utf8");
    assert.ok(!/https?:\/\//i.test(src), `${arq} deve ser 100% offline`);
    assert.ok(!/<script|\bstyle=/i.test(src), `${arq} deve respeitar CSP estrita`);
  }
  for (const arq of ["static/atlas_hd_art.js", "static/atlas_hd_engine.js"]) {
    const src = fs.readFileSync(path.join(__dirname, arq), "utf8");
    assert.ok(!/https?:\/\//i.test(src), `${arq} deve ser 100% offline`);
    assert.ok(!/<script|\bstyle\s*=\s*["']/i.test(src), `${arq} deve respeitar CSP estrita`);
  }
}

// 14) Onda 3 — Pilar 1.1: estadoBondeDM(t, interacaoAtiva)
{
  const fasesVistas = new Set();
  let viuPortaAberta = false, viuEmbarque = false, viuDesembarque = false;
  for (let t = 0; t < 16000; t += 250) {
    const st = DistritoIso.estadoBondeDM(t, null);
    assert.ok(["circulando", "aproximando", "parado", "embarque", "partindo"].includes(st.fase));
    assert.ok(Number.isFinite(st.a) && Number.isFinite(st.b) && Number.isFinite(st.progresso));
    assert.ok(st.dir === 1 || st.dir === -1);
    fasesVistas.add(st.fase);
    if (st.portaAberta) viuPortaAberta = true;
    if (st.embarcando) viuEmbarque = true;
    if (st.desembarcando) viuDesembarque = true;
  }
  assert.deepEqual([...fasesVistas].sort(), ["aproximando", "circulando", "embarque", "parado", "partindo"], "bonde DM deve percorrer todas as 5 fases");
  assert.equal(viuPortaAberta, true);
  assert.equal(viuEmbarque, true);
  assert.equal(viuDesembarque, true);

  // Interação clicada em dm-estacao aciona aproximação -> parado -> embarque rapidamente
  const evEst = DistritoIso.dispararInteracao({ id: "dm-estacao" }, 1000);
  const stAprox = DistritoIso.estadoBondeDM(1200, evEst);
  const stEmb = DistritoIso.estadoBondeDM(1000 + Math.round(evEst.duracao * 0.55), evEst);
  assert.equal(stAprox.fase, "aproximando");
  assert.equal(stEmb.fase, "embarque");
  assert.equal(stEmb.portaAberta, true);
  assert.equal(stEmb.a, 0, "durante embarque o bonde deve estar alinhado ao abrigo (a=0)");

  // Render em DM na fase de embarque sem erro
  const m = criarCtxMock();
  DistritoIso.desenhar(m.ctx, 800, 420, { predios: [{ id: "a", nome: "Core", estilo: "oficina", cor: "#eb7957", entregas: 4 }] }, 1000 + Math.round(evEst.duracao * 0.55), { tema: "dm", interacaoAtiva: evEst });
  assert.equal(m.getPilha(), 0);
}

// 15) Onda 3 — Pilar 1.2: estadoBarcoPampulha(t, reduzido) + wake + modo reduzido estável
{
  const s0 = DistritoIso.estadoBarcoPampulha(0, false);
  const s1 = DistritoIso.estadoBarcoPampulha(2500, false);
  assert.notEqual(s0.a, s1.a, "barquinho deve avançar com o tempo");
  assert.ok(s1.speed > 0, "speed deve ser > 0 em movimento");
  assert.ok(s1.wake.length >= 6, "wake deve conter histórico de posições");
  for (let i = 1; i < s1.wake.length; i++) {
    assert.ok(s1.wake[i].idade > s1.wake[i - 1].idade, "wake deve estar ordenado por idade crescente");
    assert.ok(s1.wake[i].largura >= s1.wake[i - 1].largura, "wake deve alargar com a idade");
  }
  // Trajetória estritamente dentro da área visível livre da lagoa (sem encostar nas bordas nem na Igrejinha)
  for (let t = 0; t < 20000; t += 400) {
    const st = DistritoIso.estadoBarcoPampulha(t, false);
    assert.ok(st.a > 0.25 && st.a < 0.90, `barco fora da margem horizontal: ${st.a}`);
    assert.ok(st.b > 0.42 && st.b < 0.90, `barco fora da margem vertical/Igrejinha: ${st.b}`);
  }
  // Modo reduzido deve ser 100% estável
  const rA = DistritoIso.estadoBarcoPampulha(0, true);
  const rB = DistritoIso.estadoBarcoPampulha(9999, true);
  assert.equal(rA.speed, 0);
  assert.deepEqual(rA, rB, "estadoBarcoPampulha com reduzido=true deve congelar de forma determinística");

  // Render em Savassi (barquinho + reflexo + wake + borboletas) sem erro
  const m = criarCtxMock();
  DistritoIso.desenhar(m.ctx, 800, 420, { predios: [{ id: "a", nome: "Sav", estilo: "jardim", cor: "#48b993", entregas: 3 }] }, 2500, { tema: "savassi" });
  assert.equal(m.getPilha(), 0);
}

// 16) Onda 3 — Pilar 1.3: estadoTremShibuya(t) + resumirTelemetriaReal(dados)
{
  let viuAtivo = false, viuPausa = false;
  for (let t = 0; t < 18000; t += 500) {
    const tr = DistritoIso.estadoTremShibuya(t);
    assert.ok(tr.vagoes >= 3 && tr.vagoes <= 4);
    assert.ok(tr.direcao === 1 || tr.direcao === -1);
    assert.ok(Number.isFinite(tr.a) && Number.isFinite(tr.b));
    if (tr.ativo) viuAtivo = true;
    else viuPausa = true;
  }
  assert.equal(viuAtivo, true, "trem elevado deve circular durante parte do ciclo");
  assert.equal(viuPausa, true, "trem elevado deve ter intervalo calmo");

  const dadosReais = {
    predios: [
      { id: "p1", nome: "API", membros: ["ana", "bia"], entregas: 4, bloqueios: 1, esperas: 0 },
      { id: "p2", nome: "Web", membros: ["bia", "leo"], entregas: 3, bloqueios: 0, esperas: 2 },
    ],
  };
  const tel = DistritoIso.resumirTelemetriaReal(dadosReais);
  assert.equal(tel.projetos, 2);
  assert.equal(tel.agentes, 3, "membros devem ser desduplicados (ana, bia, leo)");
  assert.equal(tel.entregas, 7);
  assert.equal(tel.pendencias, 3);
  assert.equal(tel.linha1, "2 PROJ · 3 AG");
  assert.equal(tel.linha2, "7 ENTR · !3");

  const telOk = DistritoIso.resumirTelemetriaReal({ predios: [{ id: "p1", membros: ["ana"], entregas: 2, bloqueios: 0, esperas: 0 }] });
  assert.equal(telOk.linha2, "2 ENTR · OK");

  // Regressão: em M.cidade(), p.bloqueios já inclui p.esperas -> nunca duplicar contagem
  const telSemDuplicar = DistritoIso.resumirTelemetriaReal({
    predios: [
      { id: "p1", membros: ["a"], entregas: 0, bloqueios: 2, esperas: 1 },
      { id: "p2", membros: ["b"], entregas: 0, bloqueios: 1, esperas: 1 },
    ],
  });
  assert.equal(telSemDuplicar.pendencias, 3, "não deve somar esperas duas vezes quando bloqueios já as inclui");
  assert.equal(telSemDuplicar.linha2, "0 ENTR · !3");

  const telVazio = DistritoIso.resumirTelemetriaReal({ predios: [] });
  assert.deepEqual(telVazio, { projetos: 0, agentes: 0, entregas: 0, pendencias: 0, linha1: "0 PROJ · 0 AG", linha2: "0 ENTR · OK" });

  // Render em Shibuya exibe telemetria real no telão sem erro
  const m = criarCtxMock();
  const res = DistritoIso.desenhar(m.ctx, 800, 420, { ...dadosReais, ceu: { h: 21, escuro: 0.85 } }, 3000, { tema: "shibuya" });
  assert.equal(m.getPilha(), 0);
  assert.ok(m.textos.some(tx => tx[0] === "2 PROJ · 3 AG"), "telão deve exibir linha1 real");
  assert.ok(m.textos.some(tx => tx[0] === "7 ENTR · !3"), "telão deve exibir linha2 real");
  assert.deepEqual(res.telemetria, tel);
}

// 17) Onda 3 — Pilar 2: Mensageiros nas calçadas, atividade/reunião e micro-celebração finita
{
  const cel = DistritoIso.dispararCelebracao("p1", 1000);
  assert.equal(cel.alvoId, "p1");
  assert.equal(cel.duracao, 2200);
  assert.ok(DistritoIso.listarCelebracoes(1500).some(c => c.id === cel.id), "celebração deve estar ativa em +500ms");
  assert.equal(DistritoIso.listarCelebracoes(3500).some(c => c.id === cel.id), false, "celebração deve encerrar após ~2.2s");

  const dadosFluxo = {
    predios: [
      { id: "p1", nome: "Core", estilo: "oficina", cor: "#eb7957", membros: ["ana", "bia"], ativas: 2, entregas: 3 },
      { id: "p2", nome: "App", estilo: "torre", cor: "#648be1", membros: ["leo"], ativas: 1, entregas: 5 },
    ],
    conexoes: [{ de: "p1", para: "p2", bloqueada: false }],
  };
  const m = criarCtxMock();
  const areas = DistritoIso.desenhar(m.ctx, 800, 420, dadosFluxo, 1500, { tema: "dm", celebracao: cel });
  assert.equal(m.getPilha(), 0);
  assert.ok(areas.atores.some(a => a.tipo === "mensageiro"), "mensageiro temático deve aparecer com conexões ativas");
  // Reduced motion mantém celebração estática/calma
  const rA = criarCtxMock(), rB = criarCtxMock();
  DistritoIso.desenhar(rA.ctx, 640, 360, dadosFluxo, 1200, { tema: "dm", reducedMotion: true, celebracao: cel });
  DistritoIso.desenhar(rB.ctx, 640, 360, dadosFluxo, 1800, { tema: "dm", reducedMotion: true, celebracao: cel });
  assert.deepEqual(rA.ops, rB.ops, "micro-celebração em reducedMotion deve permanecer calma/estática");
}

// 18) Onda 3 — Pilar 3: gerarCartaoPostal(opcoes) headless 1600x900
{
  for (const tema of ["dm", "savassi", "shibuya"]) {
    let dimensoes = null;
    const mockPostal = criarCtxMock();
    const res = DistritoIso.gerarCartaoPostal({
      dados: {
        predios: [
          { id: "p1", nome: "Core", estilo: "oficina", cor: "#eb7957", membros: ["a", "b"], entregas: 4, ativas: 1 },
          { id: "p2", nome: "App", estilo: "torre", cor: "#648be1", membros: ["c"], entregas: 2, bloqueios: 1 },
        ],
        ceu: { h: 17.5, escuro: 0.25, hora: "17:30" },
        clima: "limpo",
      },
      tema,
      tempo: 2000,
      empresa: "DM Lab",
      horarioTexto: "17:30",
      climaTexto: "Céu limpo",
      criarCanvas: (w, h) => {
        dimensoes = { w, h };
        return { width: w, height: h, getContext: () => mockPostal.ctx };
      },
    });
    assert.deepEqual(dimensoes, { w: 1600, h: 900 });
    assert.equal(res.largura, 1600);
    assert.equal(res.altura, 900);
    assert.equal(res.arquivo, `firmopolis-postal-${tema}.png`);
    assert.equal(res.telemetria.projetos, 2);
    assert.equal(res.telemetria.entregas, 6);
    assert.ok(mockPostal.textos.some(t => t[0] === "DM Lab"), "postal deve exibir nome real da empresa");
    assert.ok(mockPostal.textos.some(t => t[0] === "Firmópolis · Mundo 2:1"), "postal deve exibir selo discreto");
    assert.ok(mockPostal.textos.some(t => t[0].includes("2 projetos · 6 entregas")), "postal deve exibir telemetria real");
    assert.equal(mockPostal.getPilha(), 0);
  }
}

// 19) Onda 3 — Pilar 4: Atalhos ergonômicos 1/2/3/f/m/r/p/Escape em comando.js + bloqueio em campos editáveis
{
  const storage = new Map();
  const elementos = new Map();
  const el = id => ({
    id, hidden: id === "cid-tooltip", open: id === "cidade", style: {}, dataset: {}, tagName: "DIV", filhos: [],
    classList: { toggle() {}, add() {}, remove() {} },
    append(...f) { this.filhos.push(...f); },
    replaceChildren(...f) { this.filhos = f; },
    setAttribute() {}, removeAttribute() {}, reset() {},
    querySelector: () => null, querySelectorAll: () => [],
    getContext: () => criarCtxMock().ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 380 }),
    addEventListener(nome, fn) { this[nome] = fn; },
    click() { this._clicado = true; },
    clientWidth: 640, clientHeight: 380, width: 640, height: 380,
  });
  let postalCriado = 0;
  let audioToggle = 0;
  const doc = {
    hidden: false,
    activeElement: null,
    createElement: tag => {
      const e = el("tmp-" + tag);
      e.tagName = String(tag).toUpperCase();
      e.getContext = () => criarCtxMock().ctx;
      e.toDataURL = () => { postalCriado++; return "data:image/png;base64,AA=="; };
      return e;
    },
    getElementById(id) {
      if (!elementos.has(id)) elementos.set(id, el(id));
      return elementos.get(id);
    },
    addEventListener(nome, fn) { this[nome] = fn; },
  };
  const audioMock = {
    alternar() { audioToggle++; return audioToggle % 2 === 1; },
    desativar() {}, definirTema() {}, atualizarAmbiente() {}, tocarEfeito() {},
    TRILHAS: { dm: { nome: "Lo-fi" }, savassi: { nome: "Bossa" }, shibuya: { nome: "City-Pop" } },
  };
  const ctxVm = {
    window: { DistritoIso, DistritoAudio: audioMock, Gargalos: require("./static/gargalos.js"), matchMedia: () => ({ matches: false }) },
    document: doc, $: doc.getElementById,
    elem: (tag, cls, txt) => ({ tag, cls, textContent: txt, ...el("el") }),
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    mundo: {}, config: { previa: false, base: "/inst", empresa: "DM Lab" }, estado: { usuario: "ana" },
    Ceu: { agora: () => ({ hora: "12:00", periodo: "Dia", h: 12, escuro: 0 }) },
    Clima: { tipo: () => "limpo", texto: () => "Limpo" },
    trocando: false, estadoAndar: "principal",
    Missoes: require("./static/missoes.js"), Farol: require("./static/farol.js"),
    addEventListener() {}, ResizeObserver: class { observe() {} }, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {},
    Andar: { atual: "principal", geracao: 0, perfil: () => ({ noSaguao: false }) },
    chaveContaFavoritos: () => "/inst/ana", podeExibirRecepcao: () => true,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "static/comando.js"), "utf8"), ctxVm);
  const dlgEl = doc.getElementById("cidade");
  const dispararKey = (key, targetTag = "DIV", extra = {}) => {
    let prevenido = false;
    dlgEl.keydown({
      key,
      ctrlKey: false, metaKey: false, altKey: false,
      target: { tagName: targetTag, isContentEditable: Boolean(extra.isContentEditable) },
      stopPropagation() {},
      preventDefault() { prevenido = true; },
      ...extra,
    });
    return prevenido;
  };

  // Ignora totalmente dentro de INPUT, TEXTAREA, SELECT e contentEditable
  for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) {
    assert.equal(dispararKey("2", tag), false, `atalho '2' deve ser ignorado em <${tag}>`);
    assert.equal(dispararKey("p", tag), false, `atalho 'p' deve ser ignorado em <${tag}>`);
  }
  assert.equal(dispararKey("3", "DIV", { isContentEditable: true }), false, "atalho '3' deve ser ignorado em contentEditable");
  assert.equal(storage.get("firmopolis:cidade:tema"), undefined);

  // Atalhos ativos fora de campos editáveis
  assert.equal(dispararKey("2"), true);
  assert.equal(storage.get("firmopolis:cidade:tema"), "savassi");
  assert.equal(dispararKey("3"), true);
  assert.equal(storage.get("firmopolis:cidade:tema"), "shibuya");
  assert.equal(dispararKey("1"), true);
  assert.equal(storage.get("firmopolis:cidade:tema"), "dm");
  assert.equal(dispararKey("m"), true);
  assert.equal(audioToggle, 1);
  assert.equal(dispararKey("f"), true);
  assert.equal(dispararKey("n"), true);
  assert.equal(dispararKey("r"), true);
  assert.equal(dispararKey("p"), true);
  assert.equal(postalCriado, 1, "tecla 'p' deve gerar o cartão postal PNG");

  // Escape fecha tooltip antes de fechar o modal
  doc.getElementById("cid-tooltip").hidden = false;
  assert.equal(dispararKey("Escape"), true);
  assert.equal(doc.getElementById("cid-tooltip").hidden, true, "Escape deve fechar tooltip antes do modal");
  assert.equal(dlgEl.open, true, "modal deve continuar aberto ao fechar tooltip com Escape");
}

// 20) Onda 4 — AtlasHDArt + AtlasHDEngine carregam limpos em Node (27 Props + koi, 40 pessoas, carros ~134px, ônibus ~230px, 5 espécies de árvores)
{
  const AtlasHDArt = require("./static/atlas_hd_art.js");
  const AtlasHDEngine = require("./static/atlas_hd_engine.js");
  assert.equal(AtlasHDArt.PROPS_COUNT, 27, "AtlasHDArt deve conter exatamente 27 Props CC0");
  assert.ok(AtlasHDArt.FLEET && AtlasHDArt.FLEET.koi, "AtlasHDArt deve conter FLEET.koi");
  for (const name of AtlasHDArt.PROP_NAMES) {
    const pr = AtlasHDArt.getProp(name);
    assert.ok(pr && pr.width > 0 && pr.height > 0 && pr.data.length === pr.width * pr.height * 4, `Prop ${name} inválido`);
  }
  const eng = AtlasHDEngine.createEngine({ art: AtlasHDArt });
  assert.equal(eng.PEOPLE_COUNT, 40, "People.count deve ser 40");
  assert.equal(eng.PROPS_COUNT, 27, "PROPS_COUNT deve ser 27");
  assert.equal(eng.TREE_SPECIES, 5, "Trees deve ter 5 espécies orgânicas");
  const metrics = eng.getMetrics();
  assert.ok(metrics.carWidth >= 120 && metrics.carWidth <= 150, `carro nativo esperado ~134px, obtido ${metrics.carWidth}`);
  assert.ok(metrics.busWidth >= 210 && metrics.busWidth <= 260, `ônibus nativo esperado ~230px, obtido ${metrics.busWidth}`);
}

// 21) Onda 4 — Bake HD dos 3 distritos (pic/Z/shadow/wave não-vazios + cache hit)
{
  const AtlasHDArt = require("./static/atlas_hd_art.js");
  const AtlasHDEngine = require("./static/atlas_hd_engine.js");
  const eng = AtlasHDEngine.createEngine({ art: AtlasHDArt });
  const predios = [
    { id: "p1", nome: "Core API", estilo: "oficina", cor: "#eb7957", entregas: 10 },
    { id: "p2", nome: "Portal Web", estilo: "torre", cor: "#648be1", entregas: 14 },
    { id: "p3", nome: "Horta IA", estilo: "jardim", cor: "#48b993", entregas: 6 },
  ];
  for (const tema of ["dm", "savassi", "shibuya"]) {
    const b1 = eng.bakeDistrict(tema, predios);
    assert.equal(b1.cacheHit, false);
    assert.ok(b1.data instanceof Uint32Array && b1.data.length === b1.W * b1.H);
    assert.ok(b1.z instanceof Uint16Array && b1.z.length === b1.W * b1.H);
    assert.ok(b1.light instanceof Uint8Array && b1.light.length === b1.W * b1.H);
    assert.ok(b1.stats.shadowPixels > 100000, `${tema} deve ter sombras diagonais reais (>100k px)`);
    if (tema === "dm" || tema === "savassi") {
      assert.ok(b1.stats.wavePixels > 5000, `${tema} deve ter água real com wave pixels`);
    }
    const b2 = eng.bakeDistrict(tema, predios);
    assert.equal(b2.cacheHit, true, `segunda chamada de bakeDistrict(${tema}) deve retornar cache hit`);
    const fr = eng.renderFrame(null, 640, 380, { tema, predios, tempo: 2400, ceu: { h: 10.17, escuro: tema === "shibuya" ? 0.9 : 0 } });
    assert.ok(fr.framebuffer instanceof Uint32Array && fr.framebuffer.length > 0);
    assert.ok(Number.isFinite(fr.frameMs) && fr.frameMs >= 0);
  }
}

// 22) Onda 4 — enquadrarNivelRua vs enquadrarCamera (escalas distintas e válidas) + gerarCartaoPostal em modo HD
{
  const camRua = DistritoIso.criarCamera();
  const camTudo = DistritoIso.criarCamera();
  DistritoIso.enquadrarNivelRua(camRua, "dm", 960, 380);
  DistritoIso.enquadrarCamera(camTudo, DistritoIso.obterBoundsHD(), 960, 380);
  assert.ok(Number.isFinite(camRua.zoom) && Number.isFinite(camRua.x) && Number.isFinite(camRua.y));
  assert.ok(Number.isFinite(camTudo.zoom) && Number.isFinite(camTudo.x) && Number.isFinite(camTudo.y));
  assert.ok(camRua.zoom > camTudo.zoom, `Nível Rua (${camRua.zoom}) deve ser mais próximo que Ver tudo (${camTudo.zoom})`);

  const prevHD = globalThis.AtlasHDEngine;
  try {
    globalThis.AtlasHDEngine = require("./static/atlas_hd_engine.js");
    assert.equal(DistritoIso.modoHDAtivo(), true);
    const mockPostal = criarCtxMock();
    const res = DistritoIso.gerarCartaoPostal({
      dados: { predios: [{ id: "p1", nome: "Core", estilo: "oficina", cor: "#eb7957", entregas: 5 }], ceu: { h: 10.5, escuro: 0 } },
      tema: "savassi",
      empresa: "DM HD",
      criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => mockPostal.ctx }),
    });
    assert.equal(res.largura, 1600);
    assert.equal(res.altura, 900);
    assert.ok(mockPostal.textos.some(t => t[0] === "Firmópolis · Mundo 2:1"));
  } finally {
    if (prevHD === undefined) delete globalThis.AtlasHDEngine;
    else globalThis.AtlasHDEngine = prevHD;
  }
}

console.log("DistritoIso Onda 4 HD OK — AtlasHDArt (27 props + koi), AtlasHDEngine (40 pessoas, carros 134px, ônibus 239px, 5 árvores, sombras diagonais, água/reflexos), Nível Rua (N), Postal 1600x900, ?v=186, CSP/whitelist e distrito.js intacto.");
