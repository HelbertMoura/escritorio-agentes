// Motor isométrico 2:1 offline da Sala de Comando (Firmópolis · Onda 3).
// Compatível com browser (window.DistritoIso) e Node/testes (module.exports).
// Coordenadas de solo: (a, b), elevação z >= 0. Projeção clássica 2:1.
"use strict";

const DistritoIso = (() => {
  const piso = Math.floor;
  const limitar = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
  const ciclo = (n, total) => ((n % total) + total) % total;

  // --- Projeção isométrica real 2:1 ---
  function proj(a, b, z = 0) {
    return { x: a - b, y: (a + b) * 0.5 - z, depth: a + b };
  }

  function unproj(x, y) {
    return { a: (2 * y + x) * 0.5, b: (2 * y - x) * 0.5 };
  }

  // --- Painter's algorithm / z-sort estável ---
  function ordenarProfundidade(itens) {
    if (!Array.isArray(itens)) return [];
    return itens
      .map((item, idx) => ({ item, idx }))
      .sort((p, q) => {
        const dp = (p.item.depth ?? 0) - (q.item.depth ?? 0);
        if (dp !== 0) return dp;
        const cp = (p.item.camada ?? 0) - (q.item.camada ?? 0);
        if (cp !== 0) return cp;
        return p.idx - q.idx;
      })
      .map(e => e.item);
  }

  // --- Utilitários de cor e semente determinística ---
  function semente(id) {
    let n = 17;
    for (const c of String(id ?? "")) n = (Math.imul(n, 31) + c.codePointAt(0)) >>> 0;
    return n;
  }

  function byteHex(v) {
    const n = limitar(Math.round(Number(v) || 0), 0, 255);
    return n.toString(16).padStart(2, "0");
  }

  function hex(cor) {
    const s = String(cor || "").trim();
    if (/^#[\da-f]{3}$/i.test(s)) return "#" + s.slice(1).split("").map(c => c + c).join("").toLowerCase();
    if (/^#[\da-f]{6}$/i.test(s)) return s.toLowerCase();
    const m = s.match(/^rgba?\(\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)(?:\s*,\s*[+-]?\d*\.?\d+)?\s*\)$/i);
    if (m) return "#" + byteHex(m[1]) + byteHex(m[2]) + byteHex(m[3]);
    return "#5cc4ea";
  }

  function misturar(a, b, peso) {
    const w = limitar(peso);
    const ca = parseInt(hex(a).slice(1), 16);
    const cb = parseInt(hex(b).slice(1), 16);
    const r = Math.round(((ca >> 16) & 255) * (1 - w) + ((cb >> 16) & 255) * w);
    const g = Math.round(((ca >> 8) & 255) * (1 - w) + ((cb >> 8) & 255) * w);
    const bl = Math.round((ca & 255) * (1 - w) + (cb & 255) * w);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }

  function rgba(cor, alpha) {
    const c = parseInt(hex(cor).slice(1), 16);
    return `rgba(${(c >> 16) & 255}, ${(c >> 8) & 255}, ${c & 255}, ${limitar(alpha)})`;
  }

  // --- 3 Temas de Distrito completos ---
  const TEMAS = {
    dm: {
      id: "dm",
      nome: "Distrito DM",
      horizonte: "baia",
      calcadaPadrao: "pedra",
      ceuDia: ["#4879b4", "#8dbbd9", "#ead9bd"],
      ceuNoite: ["#0b1024", "#141d39", "#2c2b4f"],
      sol: "#ffe8a3",
      lua: "#f4f0ff",
      horizonteDia: "#6b80a6",
      horizonteNoite: "#181d38",
      horizonteLongeDia: "#91a3c2",
      horizonteLongeNoite: "#232a4b",
      baseDia: "#2a2d40",
      baseNoite: "#14141a",
      asfaltoDia: "#4c4f63",
      asfaltoNoite: "#212334",
      asfaltoFaixa: "#f5c45e",
      asfaltoReflexo: "#5878a8",
      calcadaDia: "#c9baa5",
      calcadaNoite: "#524c63",
      calcadaDetalheDia: "#b1a08a",
      calcadaDetalheNoite: "#3f3a50",
      meioFioTopo: "#e4d6bc",
      meioFioLado: "#302a40",
      pracaDia: "#b8aa96",
      pracaNoite: "#444056",
      gramaDia: "#5f9c60",
      gramaNoite: "#254a46",
      aguaDia: "#4e9eb5",
      aguaNoite: "#1c3658",
      aguaBrilho: "#cdeef8",
      tinta: "#141224",
      creme: "#fff4dc",
      ouro: "#ffc54d",
      luzPoste: "#ffc54d",
      folhas: ["#265c4f", "#3e8b62", "#75ba6a", "#b4dc78"],
      flor: "#ffad85",
      neon: null,
      oficinaPal: ["#d97856", "#cf8d5d", "#b75d4d"],
      torrePal: ["#5c7fa3", "#49698f", "#6a809c"],
      jardimPal: ["#f2d399", "#e5dec2", "#efc086"],
    },
    savassi: {
      id: "savassi",
      nome: "Savassi · BH",
      horizonte: "serra",
      calcadaPadrao: "portuguesa",
      ceuDia: ["#4d96d6", "#9ad0eb", "#fce5b8"],
      ceuNoite: ["#1a2347", "#2c315c", "#594869"],
      sol: "#fff09e",
      lua: "#fdf5de",
      horizonteDia: "#5f8c79",
      horizonteNoite: "#22313b",
      horizonteLongeDia: "#86b09f",
      horizonteLongeNoite: "#2c3d4a",
      baseDia: "#54413a",
      baseNoite: "#221a19",
      asfaltoDia: "#5a5356",
      asfaltoNoite: "#29252d",
      asfaltoFaixa: "#f5e3b0",
      asfaltoReflexo: "#c98b68",
      calcadaDia: "#efe4cc",
      calcadaNoite: "#6e655d",
      calcadaDetalheDia: "#4b464b",
      calcadaDetalheNoite: "#302b30",
      meioFioTopo: "#f6ebd4",
      meioFioLado: "#5c4a41",
      pracaDia: "#e8d6b8",
      pracaNoite: "#594d48",
      gramaDia: "#4ea352",
      gramaNoite: "#254f34",
      aguaDia: "#3fa4a8",
      aguaNoite: "#1d4554",
      aguaBrilho: "#f4f0cf",
      tinta: "#241918",
      creme: "#fff7e6",
      ouro: "#f5b83d",
      luzPoste: "#ffd578",
      folhas: ["#1f5c35", "#2f8545", "#5cb34d", "#a5d65c"],
      flor: "#ffd166",
      neon: null,
      oficinaPal: ["#cc6547", "#d87d52", "#b4533c"],
      torrePal: ["#c7a689", "#8c9db0", "#d49a74"],
      jardimPal: ["#fae0b4", "#f1e6cd", "#f0b984"],
    },
    shibuya: {
      id: "shibuya",
      nome: "Shibuya · Neon Calmo",
      horizonte: "skyline",
      calcadaPadrao: "laje",
      ceuDia: ["#567fb5", "#9db6d6", "#e4d3de"],
      ceuNoite: ["#0a0e1f", "#141933", "#2b2048"],
      sol: "#ffdfcf",
      lua: "#e8ecff",
      horizonteDia: "#627396",
      horizonteNoite: "#13172e",
      horizonteLongeDia: "#8594b5",
      horizonteLongeNoite: "#1c2240",
      baseDia: "#242738",
      baseNoite: "#0d1020",
      asfaltoDia: "#3f465e",
      asfaltoNoite: "#181c2e",
      asfaltoFaixa: "#e8edf7",
      asfaltoReflexo: "#5bc9d9",
      calcadaDia: "#b6bccb",
      calcadaNoite: "#3c4259",
      calcadaDetalheDia: "#8b93a8",
      calcadaDetalheNoite: "#2c3145",
      meioFioTopo: "#d3d9e6",
      meioFioLado: "#1f2438",
      pracaDia: "#a8b0c2",
      pracaNoite: "#30364c",
      gramaDia: "#4c8f78",
      gramaNoite: "#1f4748",
      aguaDia: "#3d85b0",
      aguaNoite: "#162d4d",
      aguaBrilho: "#8ef2f2",
      tinta: "#0f1120",
      creme: "#f2f5ff",
      ouro: "#ffc54d",
      luzPoste: "#ffd47b",
      folhas: ["#1f4e59", "#2f7476", "#58a88b", "#9ad9a8"],
      flor: "#f29ec4",
      neon: ["#4fe3e3", "#f276b8", "#ffc54d"],
      oficinaPal: ["#596b8c", "#6f648a", "#4e7a8c"],
      torrePal: ["#3d5278", "#4e5f87", "#364666"],
      jardimPal: ["#d9cfdb", "#c2d4de", "#e6d0d5"],
    },
    rio: {
      id: "rio",
      nome: "Rio · Copacabana",
      horizonte: "serra",
      calcadaPadrao: "portuguesa",
      ceuDia: ["#3f9de0", "#8cd1f2", "#fce8bd"],
      ceuNoite: ["#102042", "#1c335c", "#3a466e"],
      sol: "#fff09e",
      lua: "#fdf5de",
      horizonteDia: "#4c8a6b",
      horizonteNoite: "#1b3338",
      horizonteLongeDia: "#74b099",
      horizonteLongeNoite: "#263f47",
      baseDia: "#4c433b",
      baseNoite: "#1d1a1e",
      asfaltoDia: "#4f5563",
      asfaltoNoite: "#222633",
      asfaltoFaixa: "#f5e3b0",
      asfaltoReflexo: "#58b0c4",
      calcadaDia: "#f0ebe0",
      calcadaNoite: "#686666",
      calcadaDetalheDia: "#2c323e",
      calcadaDetalheNoite: "#1f2430",
      meioFioTopo: "#f6efe0",
      meioFioLado: "#3f4654",
      pracaDia: "#e8cf95",
      pracaNoite: "#594e3f",
      gramaDia: "#48a359",
      gramaNoite: "#1f4d36",
      aguaDia: "#2eaec2",
      aguaNoite: "#154057",
      aguaBrilho: "#d9f8ff",
      tinta: "#171c26",
      creme: "#fff7e6",
      ouro: "#ffcf2e",
      luzPoste: "#ffd878",
      folhas: ["#1c5c3a", "#2b854e", "#52b35d", "#9ad968"],
      flor: "#ff8c66",
      neon: null,
      oficinaPal: ["#e39a5c", "#d97b54", "#3d85b0"],
      torrePal: ["#f0e4cc", "#5d96b8", "#e8d6b8"],
      jardimPal: ["#fae5bc", "#a8dfd6", "#f2cf9e"],
    },
    ny: {
      id: "ny",
      nome: "Nova York · SoHo",
      horizonte: "skyline",
      calcadaPadrao: "laje",
      ceuDia: ["#567eab", "#9bb8d6", "#e6d8cc"],
      ceuNoite: ["#0d1121", "#182038", "#2d2a42"],
      sol: "#ffebd1",
      lua: "#ebefff",
      horizonteDia: "#5e6a80",
      horizonteNoite: "#161b2c",
      horizonteLongeDia: "#8390a6",
      horizonteLongeNoite: "#20273d",
      baseDia: "#2b2c36",
      baseNoite: "#12131c",
      asfaltoDia: "#414654",
      asfaltoNoite: "#1c202c",
      asfaltoFaixa: "#f5cf58",
      asfaltoReflexo: "#c9a658",
      calcadaDia: "#b7bac2",
      calcadaNoite: "#404554",
      calcadaDetalheDia: "#8a8f9c",
      calcadaDetalheNoite: "#2d313d",
      meioFioTopo: "#d2d5dc",
      meioFioLado: "#232733",
      pracaDia: "#a8acb8",
      pracaNoite: "#333745",
      gramaDia: "#4c8559",
      gramaNoite: "#1f3f2d",
      aguaDia: "#3d7a9c",
      aguaNoite: "#172d47",
      aguaBrilho: "#d6ebff",
      tinta: "#12141c",
      creme: "#f7f4eb",
      ouro: "#ffc928",
      luzPoste: "#ffd578",
      folhas: ["#24523a", "#3a784e", "#689e60", "#a6c778"],
      flor: "#e88a66",
      neon: ["#ffc928", "#4fe3a0", "#f2964f"],
      oficinaPal: ["#9e4b3c", "#7c3c32", "#8f5242"],
      torrePal: ["#c9bfa9", "#5c687a", "#786e66"],
      jardimPal: ["#d9d0be", "#b5bcc7", "#cca394"],
    },
    paris: {
      id: "paris",
      nome: "Paris · Sena",
      horizonte: "baia",
      calcadaPadrao: "pedra",
      ceuDia: ["#6594c7", "#a9c7e0", "#f0e1c9"],
      ceuNoite: ["#11172b", "#1e2745", "#3d334f"],
      sol: "#ffebba",
      lua: "#f7f2e4",
      horizonteDia: "#6e7d94",
      horizonteNoite: "#1d2238",
      horizonteLongeDia: "#98a6ba",
      horizonteLongeNoite: "#2a314d",
      baseDia: "#3f3d3b",
      baseNoite: "#18171c",
      asfaltoDia: "#4c505c",
      asfaltoNoite: "#222530",
      asfaltoFaixa: "#efe6d0",
      asfaltoReflexo: "#c9a868",
      calcadaDia: "#d5ccb8",
      calcadaNoite: "#59544f",
      calcadaDetalheDia: "#b3aa98",
      calcadaDetalheNoite: "#403c39",
      meioFioTopo: "#e6decc",
      meioFioLado: "#3d3a38",
      pracaDia: "#cfc6b2",
      pracaNoite: "#4a4642",
      gramaDia: "#579660",
      gramaNoite: "#234532",
      aguaDia: "#2d7d96",
      aguaNoite: "#14304a",
      aguaBrilho: "#ffe6b3",
      tinta: "#171820",
      creme: "#fff6e3",
      ouro: "#e8b96a",
      luzPoste: "#ffd278",
      folhas: ["#214b3a", "#336e50", "#5d9e6e", "#9ec98a"],
      flor: "#e8a0b0",
      neon: null,
      oficinaPal: ["#e8dec8", "#d6cab1", "#bfb49d"],
      torrePal: ["#465368", "#7d5d3f", "#d6cab1"],
      jardimPal: ["#f2ebd9", "#c9bfa8", "#dfd6c3"],
    },
  };

  function obterTema(id) {
    return Object.hasOwn(TEMAS, id) ? TEMAS[id] : TEMAS.dm;
  }

  // --- Câmera explorável & Follow Camera ---
  const HERO_RUA = {
    dm: { x: -165, y: 470, zoom: 1.0 },
    savassi: { x: -420, y: 1165, zoom: 1.0 },
    rio: { x: -120, y: 920, zoom: 0.62 },
    shibuya: { x: 10, y: 635, zoom: 0.74 },
    ny: { x: -20, y: 470, zoom: 0.62 },
    paris: { x: -120, y: 920, zoom: 0.62 },
  };
  const HD_BOUNDS = { x: -1024, y: -80, w: 2048, h: 1440, cx: 0, cy: 640 };

  function obterAtlasHD() {
    if (typeof window !== "undefined" && window.AtlasHDEngine) return window.AtlasHDEngine;
    if (typeof globalThis !== "undefined" && globalThis.AtlasHDEngine) return globalThis.AtlasHDEngine;
    return null;
  }

  function modoHDAtivo() {
    return Boolean(obterAtlasHD());
  }

  function obterBoundsHD() {
    const hd = obterAtlasHD();
    if (hd && hd.WORLD_W && hd.WORLD_H) {
      const x = Number.isFinite(hd.WORLD_L) ? hd.WORLD_L : -1024;
      const y = Number.isFinite(hd.WORLD_T) ? hd.WORLD_T : -80;
      return { x, y, w: hd.WORLD_W, h: hd.WORLD_H, cx: x + hd.WORLD_W * 0.5, cy: y + hd.WORLD_H * 0.5 };
    }
    return { ...HD_BOUNDS };
  }

  function criarCamera(opts = {}) {
    return {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      zoom: opts.zoom ?? 1,
      minZoom: opts.minZoom ?? 0.45,
      maxZoom: opts.maxZoom ?? 2.8,
      fitted: Boolean(opts.fitted),
    };
  }

  function enquadrarNivelRua(cam, temaOuBounds, largura, altura) {
    if (!cam) return cam;
    const temaId = typeof temaOuBounds === "string" ? temaOuBounds : "dm";
    const foco = Object.hasOwn(HERO_RUA, temaId) ? HERO_RUA[temaId] : HERO_RUA.dm;
    const lw = Math.max(1, Number(largura) || 960);
    const lh = Math.max(1, Number(altura) || 380);
    const ajuste = lw < 480 ? 0.92 : 1.0;
    const zAlvo = limitar((foco.zoom || 1.0) * ajuste, cam.minZoom ?? 0.45, cam.maxZoom ?? 2.8);
    cam.x = foco.x;
    cam.y = foco.y + (lh < 320 ? 10 : 0);
    cam.zoom = zAlvo;
    cam.fitted = true;
    return cam;
  }

  function enquadrarCamera(cam, bounds, largura, altura) {
    if (!cam || !bounds) return cam;
    const lw = Math.max(1, Number(largura) || 1);
    const lh = Math.max(1, Number(altura) || 1);
    const w = Math.max(1, bounds.w || 1);
    const h = Math.max(1, bounds.h || 1);
    const padX = Math.max(12, lw * 0.04);
    const padY = Math.max(12, lh * 0.055);
    const zx = (lw - padX * 2) / w;
    const zy = (lh - padY * 2) / h;
    cam.zoom = limitar(Math.min(zx, zy), cam.minZoom ?? 0.5, cam.maxZoom ?? 2.8);
    cam.x = bounds.cx;
    cam.y = bounds.cy - Math.min(6, h * 0.02);
    cam.fitted = true;
    return cam;
  }

  function moverCamera(cam, dx, dy) {
    if (!cam || !Number.isFinite(dx) || !Number.isFinite(dy)) return cam;
    const z = Math.max(0.25, cam.zoom || 1);
    cam.x -= dx / z;
    cam.y -= dy / z;
    return cam;
  }

  function aplicarZoom(cam, fator, cx, cy, largura, altura) {
    if (!cam || !Number.isFinite(fator) || fator <= 0) return cam;
    const antigo = cam.zoom || 1;
    const novo = limitar(antigo * fator, cam.minZoom ?? 0.5, cam.maxZoom ?? 2.8);
    if (novo === antigo) return cam;
    if (Number.isFinite(cx) && Number.isFinite(cy) && largura && altura) {
      const wx = cam.x + (cx - largura * 0.5) / antigo;
      const wy = cam.y + (cy - altura * 0.5) / antigo;
      cam.x = wx - (cx - largura * 0.5) / novo;
      cam.y = wy - (cy - altura * 0.5) / novo;
    }
    cam.zoom = novo;
    return cam;
  }

  function resetarCamera(cam, bounds, largura, altura) {
    return enquadrarCamera(cam, bounds, largura, altura);
  }

  function paraTela(wx, wy, cam, largura, altura) {
    return {
      x: (wx - cam.x) * cam.zoom + largura * 0.5,
      y: (wy - cam.y) * cam.zoom + altura * 0.5,
    };
  }

  function iniciarFollow(alvo) {
    if (!alvo || !alvo.id) return { ativo: false, alvoId: null, tipo: null, nome: "", zoomAlvo: 1.55 };
    return {
      ativo: true,
      alvoId: alvo.id,
      tipo: alvo.tipo || "pedestre",
      nome: alvo.nome || (alvo.tipo === "van" ? "Van de entregas" : "Cidadão"),
      zoomAlvo: limitar(alvo.zoomAlvo || 1.55, 1.1, 2.2),
    };
  }

  function cancelarFollow(follow) {
    if (!follow) return { ativo: false, alvoId: null, tipo: null, nome: "", zoomAlvo: 1.55 };
    follow.ativo = false;
    follow.alvoId = null;
    follow.tipo = null;
    follow.nome = "";
    return follow;
  }

  function atualizarFollow(cam, follow, atores, lerp = 0.14) {
    if (!cam || !follow || !follow.ativo || !Array.isArray(atores)) return false;
    const alvo = atores.find(a => a.id === follow.alvoId);
    if (!alvo || !Number.isFinite(alvo.wx) || !Number.isFinite(alvo.wy)) return false;
    const k = limitar(Number(lerp) || 0.14, 0.02, 1);
    cam.x += (alvo.wx - cam.x) * k;
    cam.y += (alvo.wy - cam.y) * k;
    const zAlvo = limitar(follow.zoomAlvo || 1.55, cam.minZoom ?? 0.5, cam.maxZoom ?? 2.8);
    cam.zoom += (zAlvo - cam.zoom) * Math.min(1, k * 0.85);
    cam.fitted = true;
    follow.nome = alvo.nome || follow.nome;
    return true;
  }

  // --- Hit-test preciso com prioridade z-order (frente vence) ---
  function pontoNoPoligono(px, py, poly) {
    if (!Array.isArray(poly) || poly.length < 3) return false;
    let dentro = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const cruza = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (cruza) dentro = !dentro;
    }
    return dentro;
  }

  function hitTest(areas, px, py, apenasPoligono = false) {
    if (!Array.isArray(areas) || !areas.length) return null;
    const ordenadas = areas.slice().sort((a, b) => (b.depth ?? 0) - (a.depth ?? 0));
    for (const a of ordenadas) {
      if (a.poly && pontoNoPoligono(px, py, a.poly)) return a;
    }
    if (apenasPoligono) return null;
    const pad = 4;
    for (const a of ordenadas) {
      if (px >= a.x - pad && px <= a.x + a.w + pad && py >= a.y - pad && py <= a.y + a.h + pad) {
        return a;
      }
    }
    return null;
  }

  // Hit-test generoso para toque mobile (>= 48px diâmetro mínimo garantido)
  function hitTestInteracao(itens, px, py, raioMin = 24) {
    if (!Array.isArray(itens) || !itens.length) return null;
    let melhor = null;
    let melhorScore = Infinity;
    for (const it of itens) {
      const cx = Number.isFinite(it.cx) ? it.cx : (it.x + (it.w || 0) * 0.5);
      const cy = Number.isFinite(it.cy) ? it.cy : (it.y + (it.h || 0) * 0.5);
      const meiaL = Math.max(raioMin, (it.w || 0) * 0.5);
      const meiaA = Math.max(raioMin, (it.h || 0) * 0.5);
      if (Math.abs(px - cx) <= meiaL && Math.abs(py - cy) <= meiaA) {
        const dist = Math.hypot(px - cx, py - cy);
        const score = dist - (it.depth || 0) * 0.001;
        if (score < melhorScore) {
          melhorScore = score;
          melhor = it;
        }
      }
    }
    return melhor;
  }

  // --- Semáforo Scramble Diagonal (Shibuya) ---
  function estadoSemaforo(t, override = null) {
    const tempo = Math.max(0, Number(t) || 0);
    if (override && override.fase === "pedestres" && (!Number.isFinite(override.ate) || tempo < override.ate)) {
      const dur = Math.max(1, Number(override.duracao) || 5500);
      const inicio = Number.isFinite(override.inicio) ? override.inicio : tempo;
      return {
        fase: "pedestres",
        progresso: limitar((tempo - inicio) / dur),
        verdePedestre: true,
        verdeVeiculo: false,
      };
    }
    const CICLO = 12000;
    const u = ciclo(tempo, CICLO);
    if (u < 5500) {
      return { fase: "veiculos", progresso: u / 5500, verdePedestre: false, verdeVeiculo: true };
    }
    if (u < 7000) {
      return { fase: "transicao", progresso: (u - 5500) / 1500, verdePedestre: false, verdeVeiculo: false };
    }
    return { fase: "pedestres", progresso: (u - 7000) / 5000, verdePedestre: true, verdeVeiculo: false };
  }

  // --- Micro-eventos interativos de rua ---
  const INFO_INTERACAO = {
    "dm-torre": { duracao: 4200, som: "torre", texto: "Torre Maestri · pulso âmbar disparado do relógio." },
    "dm-cafe": { duracao: 4800, som: "cafe", texto: "Café da Esquina · um cidadão pegou um café quentinho." },
    "dm-lago": { duracao: 4200, som: "agua", texto: "Lagoa da Praça · ondulações e salto das carpas koi." },
    "dm-estacao": { duracao: 5600, som: "bonde", texto: "Estação DM · bonde DM encostando para embarque e desembarque." },
    "savassi-coreto": { duracao: 4800, som: "coreto", texto: "Coreto da Liberdade · passarinhos e chuva de pétalas de ipê." },
    "savassi-pampulha": { duracao: 4200, som: "agua", texto: "Lagoa da Pampulha · reflexos e ondulações na orla." },
    "savassi-paodequeijo": { duracao: 4800, som: "cafe", texto: "Barraca de Pão de Queijo · fornada quentinha saindo." },
    "rio-posto6": { duracao: 4400, som: "agua", texto: "Posto 6 & Calçadão · ondas de Copacabana e catamarã no mar." },
    "rio-paoacucar": { duracao: 4800, som: "bondinho", texto: "Pão de Açúcar & Bondinho · vista panorâmica da Baía." },
    "rio-quiosque": { duracao: 4400, som: "cafe", texto: "Quiosque Açaí & Coco · água de coco gelada na orla." },
    "shibuya-scramble": { duracao: 5500, som: "semaforo", texto: "Cruzamento Scramble · verde para pedestres em diagonal!" },
    "shibuya-hachiko": { duracao: 4500, som: "hachiko", texto: "Hachikō · foto tirada na praça da estação." },
    "shibuya-konbini": { duracao: 4600, som: "konbini", texto: "Konbini 24h · porta automática aberta para um cliente." },
    "ny-subway": { duracao: 4500, som: "subway", texto: "Metrô SoHo · trem chegando na estação da Spring St." },
    "ny-broadway": { duracao: 4400, som: "chime", texto: "Letreiro Broadway · telemetria da empresa iluminando a esquina." },
    "ny-brownstone": { duracao: 4400, som: "cafe", texto: "Bloco Cast-Iron SoHo · escadas de ferro e café nova-iorquino." },
    "paris-eiffel": { duracao: 4800, som: "eiffel", texto: "Torre Eiffel · iluminação âmbar acesa sobre o Rio Sena." },
    "paris-bouquinistes": { duracao: 4400, som: "agua", texto: "Bouquinistes do Sena · livrarias abertas ao longo do cais." },
    "paris-bistro": { duracao: 4400, som: "bistro", texto: "Café & Bistro Parisiense · croissants quentinhos na calçada." },
  };

  function dispararInteracao(alvo, t = 0) {
    const id = typeof alvo === "string" ? alvo : alvo?.id;
    const tempo = Math.max(0, Number(t) || 0);
    const meta = Object.hasOwn(INFO_INTERACAO, id) ? INFO_INTERACAO[id] : null;
    if (!meta) return null;
    return {
      id,
      tipo: id === "shibuya-scramble" ? "semaforo" : "landmark",
      som: meta.som,
      inicio: tempo,
      fim: tempo + meta.duracao,
      duracao: meta.duracao,
      texto: meta.texto,
    };
  }

  // --- Pilar 1: Transporte & Vida exclusivos por distrito (funções puras testáveis) ---
  function easeOutCubic(u) {
    const x = limitar(u);
    return 1 - Math.pow(1 - x, 3);
  }
  function easeInCubic(u) {
    const x = limitar(u);
    return x * x * x;
  }

  // 1) Distrito DM — Bonde / micro-ônibus DM com ciclo approach -> stop -> board -> depart
  function estadoBondeDM(t = 0, interacaoAtiva = null) {
    const tempo = Math.max(0, Number(t) || 0);
    const acionado = Boolean(
      interacaoAtiva &&
      interacaoAtiva.id === "dm-estacao" &&
      (!Number.isFinite(interacaoAtiva.fim) || tempo < interacaoAtiva.fim)
    );
    if (acionado) {
      const inicio = Number.isFinite(interacaoAtiva.inicio) ? interacaoAtiva.inicio : 0;
      const dur = Math.max(1, Number(interacaoAtiva.duracao) || 5600);
      const u = limitar((tempo - inicio) / dur);
      if (u < 0.22) {
        const p = u / 0.22;
        return { fase: "aproximando", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: -64 * (1 - easeOutCubic(p)), b: 16, dir: 1 };
      }
      if (u < 0.34) {
        const p = (u - 0.22) / 0.12;
        return { fase: "parado", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: 0, b: 16, dir: 1 };
      }
      if (u < 0.78) {
        const p = (u - 0.34) / 0.44;
        return { fase: "embarque", progresso: p, portaAberta: true, embarcando: p >= 0.32, desembarcando: p <= 0.68, a: 0, b: 16, dir: 1 };
      }
      const p = (u - 0.78) / 0.22;
      return { fase: "partindo", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: 68 * easeInCubic(p), b: 16, dir: 1 };
    }

    const CICLO = 16000;
    const u = ciclo(tempo, CICLO) / CICLO;
    if (u < 0.20) {
      const p = u / 0.20;
      return { fase: "circulando", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: -96 + 38 * p, b: 16, dir: 1 };
    }
    if (u < 0.36) {
      const p = (u - 0.20) / 0.16;
      return { fase: "aproximando", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: -58 * (1 - easeOutCubic(p)), b: 16, dir: 1 };
    }
    if (u < 0.45) {
      const p = (u - 0.36) / 0.09;
      return { fase: "parado", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: 0, b: 16, dir: 1 };
    }
    if (u < 0.73) {
      const p = (u - 0.45) / 0.28;
      return { fase: "embarque", progresso: p, portaAberta: true, embarcando: p >= 0.32, desembarcando: p <= 0.68, a: 0, b: 16, dir: 1 };
    }
    if (u < 0.89) {
      const p = (u - 0.73) / 0.16;
      return { fase: "partindo", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: 58 * easeInCubic(p), b: 16, dir: 1 };
    }
    const p = (u - 0.89) / 0.11;
    return { fase: "circulando", progresso: p, portaAberta: false, embarcando: false, desembarcando: false, a: 58 + 38 * p, b: 16, dir: 1 };
  }

  // 2) Savassi · BH — Pedalinho / barquinho determinístico na Lagoa da Pampulha (coordenadas normalizadas [0..1] da lagoa)
  function estadoBarcoPampulha(t = 0, reduzido = false) {
    const cx = 0.58, cy = 0.66, rx = 0.22, ry = 0.17;
    const vel = 0.00046;
    const angBase = reduzido ? 0.65 : (Math.max(0, Number(t) || 0) * vel);
    const ponto = th => ({ a: cx + Math.cos(th) * rx, b: cy + Math.sin(th) * ry });
    const atual = ponto(angBase);
    const da = -Math.sin(angBase) * rx;
    const db = Math.cos(angBase) * ry;
    const heading = Math.atan2(db, da);
    const speed = reduzido ? 0 : Math.hypot(da, db);
    const wake = [];
    const N = 12;
    const passo = 0.11;
    for (let k = 1; k <= N; k++) {
      const idade = k / N;
      const wp = ponto(angBase - k * passo);
      wake.push({
        a: wp.a,
        b: wp.b,
        idade,
        largura: 1.4 + idade * 4.8,
      });
    }
    return { a: atual.a, b: atual.b, heading, speed, wake };
  }

  // 3) Shibuya · Neon Calmo — Trem elevado discreto (4 vagões)
  function estadoTremShibuya(t = 0) {
    const tempo = Math.max(0, Number(t) || 0);
    const CICLO = 18000;
    const nCiclo = Math.floor(tempo / CICLO);
    const u = ciclo(tempo, CICLO) / CICLO;
    const direcao = nCiclo % 2 === 0 ? 1 : -1;
    const vagoes = 4;
    if (u >= 0.76) {
      return { ativo: false, progresso: 1, direcao, vagoes, a: direcao > 0 ? 1.2 : -0.2, b: 0 };
    }
    const progresso = u / 0.76;
    const a = direcao > 0 ? (-0.2 + progresso * 1.4) : (1.2 - progresso * 1.4);
    return { ativo: true, progresso, direcao, vagoes, a, b: 0 };
  }

  // Telemetria 100% REAL dos dados da empresa (ZERO números inventados!)
  function resumirTelemetriaReal(dados = {}) {
    const lista = Array.isArray(dados?.predios) ? dados.predios : [];
    const projetos = lista.length;
    const membrosIds = new Set();
    let membrosContagem = 0;
    let entregas = 0;
    let pendencias = 0;
    for (const p of lista) {
      if (!p) continue;
      if (Array.isArray(p.membros)) {
        for (const m of p.membros) {
          if (typeof m === "string" || typeof m === "number") membrosIds.add(String(m));
          else membrosContagem++;
        }
      } else if (p.membros && typeof p.membros === "object" && Number.isFinite(p.membros.size)) {
        membrosContagem += p.membros.size;
      } else if (Number.isFinite(p.membros)) {
        membrosContagem += Math.max(0, Math.floor(p.membros));
      } else if (p.equipe && Number.isFinite(p.equipe.size)) {
        membrosContagem += p.equipe.size;
      } else if (Number.isFinite(p.agentes)) {
        membrosContagem += Math.max(0, Math.floor(p.agentes));
      }
      entregas += Math.max(0, Number(p.entregas) || 0);
      // Em M.cidade (missoes.js), p.bloqueios já inclui p.esperas; Math.max evita dupla contagem.
      pendencias += Math.max(0, Number(p.bloqueios) || 0, Number(p.esperas) || 0);
    }
    const agentes = membrosIds.size + membrosContagem;
    const linha1 = `${projetos} PROJ · ${agentes} AG`;
    const linha2 = pendencias > 0 ? `${entregas} ENTR · !${pendencias}` : `${entregas} ENTR · OK`;
    return { projetos, agentes, entregas, pendencias, linha1, linha2 };
  }

  // --- Pilar 2: Micro-celebração luminosa finita (~2.2s) ---
  const DURACAO_CELEBRACAO = 2200;
  let celebracoesAtivas = [];
  let seqCelebracao = 0;

  function dispararCelebracao(alvoId, t = 0) {
    const inicio = Math.max(0, Number(t) || 0);
    const ev = {
      id: `cel:${++seqCelebracao}`,
      alvoId: alvoId ? String(alvoId) : "geral",
      inicio,
      fim: inicio + DURACAO_CELEBRACAO,
      duracao: DURACAO_CELEBRACAO,
    };
    celebracoesAtivas = celebracoesAtivas.filter(c => inicio < c.fim && c.alvoId !== ev.alvoId);
    celebracoesAtivas.push(ev);
    return ev;
  }

  function listarCelebracoes(t = 0) {
    const tempo = Math.max(0, Number(t) || 0);
    celebracoesAtivas = celebracoesAtivas.filter(c => tempo >= c.inicio - 50 && tempo < c.fim);
    return celebracoesAtivas.slice();
  }

  // --- Roteamento ortogonal real (em L / Manhattan) pelas vias ---
  function calcularRotaVan(de, para, layout) {
    if (!layout || !Array.isArray(layout.ruasA) || !layout.ruasA.length || !Array.isArray(layout.ruasB) || !layout.ruasB.length) {
      return [];
    }
    const lotesMap = new Map((layout.lotes || []).map(l => [l.id, l]));
    const resolver = ref => {
      if (typeof ref === "string") return lotesMap.get(ref) || null;
      return ref || null;
    };
    const origem = resolver(de);
    const destino = resolver(para);
    if (!origem && !destino) return [];

    const road = layout.ROAD || 26;
    const centroRuaA = b => {
      let melhor = layout.ruasA[0];
      let dMin = Infinity;
      for (const r of layout.ruasA) {
        const mid = r.b0 + road * 0.5;
        const d = Math.abs(mid - b);
        if (d < dMin) { dMin = d; melhor = r; }
      }
      return melhor.b0 + road * 0.5;
    };
    const pontoPorta = obj => {
      if (!obj) return { a: road * 0.5, b: road * 0.5 };
      if (obj.porta) return { a: obj.porta.a, b: centroRuaA(obj.porta.b + road * 0.35) };
      if (Number.isFinite(obj.a) && Number.isFinite(obj.b)) return { a: obj.a, b: centroRuaA(obj.b) };
      return { a: road * 0.5, b: road * 0.5 };
    };

    const p1 = pontoPorta(origem || { a: 0, b: road * 0.5 });
    const p2 = pontoPorta(destino || { a: layout.maxA || road, b: road * 0.5 });
    const pts = [p1];

    if (Math.abs(p1.b - p2.b) > 0.5) {
      // Escolhe a rua vertical mais próxima ao par origem/destino para formar o trajeto ortogonal
      let melhorA = layout.ruasB[0].a0 + road * 0.5;
      let melhorDist = Infinity;
      for (const rb of layout.ruasB) {
        const midA = rb.a0 + road * 0.5;
        const custo = Math.abs(midA - p1.a) + Math.abs(midA - p2.a);
        if (custo < melhorDist) { melhorDist = custo; melhorA = midA; }
      }
      if (Math.abs(melhorA - p1.a) > 0.5) pts.push({ a: melhorA, b: p1.b });
      pts.push({ a: melhorA, b: p2.b });
    }
    if (Math.abs(pts[pts.length - 1].a - p2.a) > 0.5 || Math.abs(pts[pts.length - 1].b - p2.b) > 0.5) {
      pts.push(p2);
    }

    // Garante ausência de pontos duplicados consecutivos
    const limpos = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const ant = limpos[limpos.length - 1];
      if (Math.abs(pts[i].a - ant.a) > 0.1 || Math.abs(pts[i].b - ant.b) > 0.1) {
        limpos.push(pts[i]);
      }
    }
    return limpos;
  }

  function amostrarRota(waypoints, progresso) {
    if (!Array.isArray(waypoints) || !waypoints.length) return null;
    if (waypoints.length === 1) return { a: waypoints[0].a, b: waypoints[0].b, eixo: "a", dir: 1, segIdx: 0 };
    const segs = [];
    let total = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const p0 = waypoints[i], p1 = waypoints[i + 1];
      const da = p1.a - p0.a, db = p1.b - p0.b;
      const len = Math.hypot(da, db);
      if (len < 1e-4) continue;
      segs.push({ p0, p1, da, db, len, eixo: Math.abs(da) >= Math.abs(db) ? "a" : "b", dir: (Math.abs(da) >= Math.abs(db) ? da : db) >= 0 ? 1 : -1 });
      total += len;
    }
    if (!segs.length) return { a: waypoints[0].a, b: waypoints[0].b, eixo: "a", dir: 1, segIdx: 0 };
    const alvoDist = limitar(progresso) * total;
    let acc = 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (alvoDist <= acc + s.len || i === segs.length - 1) {
        const u = limitar((alvoDist - acc) / s.len);
        return {
          a: s.p0.a + s.da * u,
          b: s.p0.b + s.db * u,
          eixo: s.eixo,
          dir: s.dir,
          segIdx: i,
        };
      }
      acc += s.len;
    }
    const ult = segs[segs.length - 1];
    return { a: ult.p1.a, b: ult.p1.b, eixo: ult.eixo, dir: ult.dir, segIdx: segs.length - 1 };
  }

  // --- Altura do prédio baseada em entregas ---
  function alturaPredio(predio) {
    const estilo = predio?.estilo || "oficina";
    const entregas = Number(predio?.entregas) || 0;
    const ganhos = [1, 5, 15, 40].filter(m => entregas >= m).length;
    if (estilo === "torre") return 46 + ganhos * 14;
    if (estilo === "jardim") return 26 + ganhos * 9;
    return 30 + ganhos * 10;
  }

  // --- Landmarks por tema ancorados nos blocos livres e cruzamento central ---
  function construirLandmarks(layout, temaId) {
    const { praca, parque2, cruzamentos, totalCols, totalRows } = layout;
    const tid = obterTema(temaId).id;
    const lista = [];
    if (!praca || !parque2) return lista;

    // Escolhe o cruzamento mais aberto/visível para o Scramble (nunca escondido atrás de um prédio alto!)
    const ehOccluido = cz => {
      const ca = (cz.a0 + cz.a1) * 0.5, cb = (cz.b0 + cz.b1) * 0.5;
      const pCz = proj(ca, cb, 0.2);
      // Um prédio no bloco (r >= cz.r && c >= cz.c) que se projeta sobre pCz oclui o cruzamento
      return layout.lotes.some(l => {
        if (l.depth <= ca + cb) return false;
        const dx = Math.abs(proj(l.cx, l.cy, l.h * 0.5).x - pCz.x);
        const topY = proj(l.cx, l.cy, l.h + 12).y;
        const botY = proj(l.cx, l.cy, 0).y;
        return dx < Math.max(l.aw, l.bw) * 0.85 && pCz.y >= topY - 4 && pCz.y <= botY + 4;
      });
    };
    const tocaLivre = cz => [praca, parque2].some(bl =>
      bl && (Math.abs(bl.a0 - cz.a1) < 2 || Math.abs(bl.a0 + bl.aw - cz.a0) < 2)
         && (Math.abs(bl.b0 - cz.b1) < 2 || Math.abs(bl.b0 + bl.bw - cz.b0) < 2)
    );
    const candidatosCz = cruzamentos.slice().sort((p, q) => {
      const op = ehOccluido(p) ? 1 : 0, oq = ehOccluido(q) ? 1 : 0;
      if (op !== oq) return op - oq;
      const lp = (tocaLivre(p) ? 1 : 0), lq = (tocaLivre(q) ? 1 : 0);
      if (lp !== lq) return lq - lp;
      const ip = (p.r > 0 && p.c > 0 && p.r < totalRows && p.c < totalCols) ? 1 : 0;
      const iq = (q.r > 0 && q.c > 0 && q.r < totalRows && q.c < totalCols) ? 1 : 0;
      if (ip !== iq) return iq - ip;
      return (q.r + q.c) - (p.r + p.c);
    });
    const cruzCentral = candidatosCz[0] || cruzamentos[0];

    if (tid === "dm") {
      lista.push(
        { id: "dm-torre", tema: "dm", nome: "Torre Maestri", a: parque2.a0 + 22, b: parque2.b0 + 22, w: 26, bw: 26, h: 72, depth: parque2.a0 + 22 + parque2.b0 + 22 },
        { id: "dm-cafe", tema: "dm", nome: "Café da Esquina", a: parque2.a0 + 52, b: parque2.b0 + 54, w: 28, bw: 24, h: 24, depth: parque2.a0 + 52 + parque2.b0 + 54 },
        { id: "dm-lago", tema: "dm", nome: "Lagoa da Praça", a: praca.lagoA0 + praca.lagoAw * 0.5, b: praca.lagoB0 + praca.lagoBw * 0.5, w: praca.lagoAw, bw: praca.lagoBw, h: 6, depth: praca.lagoA0 + praca.lagoB0 + 20 },
        { id: "dm-estacao", tema: "dm", nome: "Estação DM", a: praca.a0 + praca.aw * 0.5, b: praca.b0 + praca.bw - 8, w: 30, bw: 12, h: 16, depth: praca.a0 + praca.aw * 0.5 + praca.b0 + praca.bw - 8 },
      );
    } else if (tid === "savassi") {
      lista.push(
        { id: "savassi-coreto", tema: "savassi", nome: "Coreto da Liberdade", a: parque2.a0 + 28, b: parque2.b0 + 28, w: 30, bw: 30, h: 30, depth: parque2.a0 + 28 + parque2.b0 + 28 },
        { id: "savassi-paodequeijo", tema: "savassi", nome: "Barraca de Pão de Queijo", a: parque2.a0 + 58, b: parque2.b0 + 60, w: 22, bw: 18, h: 16, depth: parque2.a0 + 58 + parque2.b0 + 60 },
        { id: "savassi-pampulha", tema: "savassi", nome: "Lagoa da Pampulha", a: praca.lagoA0 + praca.lagoAw * 0.5, b: praca.lagoB0 + praca.lagoBw * 0.5, w: praca.lagoAw, bw: praca.lagoBw, h: 14, depth: praca.lagoA0 + praca.lagoB0 + 20 },
      );
    } else if (tid === "rio") {
      lista.push(
        { id: "rio-posto6", tema: "rio", nome: "Posto 6 & Calçadão", a: praca.lagoA0 + praca.lagoAw * 0.5, b: praca.lagoB0 + praca.lagoBw * 0.5, w: praca.lagoAw, bw: praca.lagoBw, h: 14, depth: praca.lagoA0 + praca.lagoB0 + 20 },
        { id: "rio-paoacucar", tema: "rio", nome: "Pão de Açúcar & Bondinho", a: parque2.a0 + 30, b: parque2.b0 + 30, w: 34, bw: 34, h: 44, depth: parque2.a0 + 30 + parque2.b0 + 30 },
        { id: "rio-quiosque", tema: "rio", nome: "Quiosque Açaí & Coco", a: parque2.a0 + 58, b: parque2.b0 + 58, w: 26, bw: 20, h: 18, depth: parque2.a0 + 58 + parque2.b0 + 58 },
      );
    } else if (tid === "ny") {
      lista.push(
        { id: "ny-subway", tema: "ny", nome: "Metrô SoHo", a: parque2.a0 + 34, b: parque2.b0 + 34, w: 32, bw: 24, h: 20, depth: parque2.a0 + 34 + parque2.b0 + 34 },
        { id: "ny-broadway", tema: "ny", nome: "Letreiro Broadway", a: (cruzCentral.a0 + cruzCentral.a1) * 0.5, b: (cruzCentral.b0 + cruzCentral.b1) * 0.5, w: 34, bw: 34, h: 28, depth: (cruzCentral.a0 + cruzCentral.b0) + 2 },
        { id: "ny-brownstone", tema: "ny", nome: "Bloco Cast-Iron SoHo", a: praca.a0 + 40, b: praca.b0 + 32, w: 38, bw: 30, h: 36, depth: praca.a0 + 40 + praca.b0 + 32 },
      );
    } else if (tid === "paris") {
      lista.push(
        { id: "paris-eiffel", tema: "paris", nome: "Torre Eiffel", a: parque2.a0 + 30, b: parque2.b0 + 30, w: 34, bw: 34, h: 68, depth: parque2.a0 + 30 + parque2.b0 + 30 },
        { id: "paris-bouquinistes", tema: "paris", nome: "Bouquinistes do Sena", a: praca.lagoA0 + praca.lagoAw * 0.5, b: praca.lagoB0 + praca.lagoBw * 0.5, w: praca.lagoAw, bw: praca.lagoBw, h: 14, depth: praca.lagoA0 + praca.lagoB0 + 20 },
        { id: "paris-bistro", tema: "paris", nome: "Café & Bistro Parisiense", a: parque2.a0 + 58, b: parque2.b0 + 58, w: 28, bw: 24, h: 24, depth: parque2.a0 + 58 + parque2.b0 + 58 },
      );
    } else {
      lista.push(
        { id: "shibuya-scramble", tema: "shibuya", nome: "Cruzamento Scramble", a: (cruzCentral.a0 + cruzCentral.a1) * 0.5, b: (cruzCentral.b0 + cruzCentral.b1) * 0.5, w: cruzCentral.a1 - cruzCentral.a0, bw: cruzCentral.b1 - cruzCentral.b0, h: 10, cz: cruzCentral, depth: (cruzCentral.a0 + cruzCentral.b0) + 1 },
        { id: "shibuya-hachiko", tema: "shibuya", nome: "Estação & Hachikō", a: parque2.a0 + 38, b: parque2.b0 + 34, w: 46, bw: 34, h: 34, depth: parque2.a0 + 38 + parque2.b0 + 34 },
        { id: "shibuya-konbini", tema: "shibuya", nome: "Konbini 24h", a: praca.a0 + 42, b: praca.b0 + 30, w: 36, bw: 28, h: 24, depth: praca.a0 + 42 + praca.b0 + 30 },
      );
    }
    return lista;
  }

  function listarLandmarks(layout, temaId = "dm") {
    if (!layout) return [];
    return construirLandmarks(layout, temaId);
  }

  // --- Layout de Quarteirões (1:1 com dados.predios + 2 blocos dedicados para landmarks) ---
  function calcularLayout(predios = [], opts = {}) {
    const lista = Array.isArray(predios) ? predios : [];
    const n = lista.length;
    const LOT = 62;
    const SW = 11;
    const ROAD = 26;
    const BLK = LOT + SW * 2;
    const STEP = BLK + ROAD;

    let cols, rows;
    if (n <= 0) { cols = 2; rows = 1; }
    else if (n === 1) { cols = 3; rows = 1; }
    else if (n <= 2) { cols = 2; rows = 2; }
    else if (n <= 4) { cols = 3; rows = 2; }
    else if (n <= 6) { cols = 3; rows = 3; }
    else if (n <= 10) { cols = 4; rows = 3; }
    else { cols = 4; rows = Math.ceil((n + 2) / 4); }

    let totalCols = cols;
    let totalRows = rows;
    while (totalCols * totalRows - n < 2) {
      if (totalCols <= totalRows) totalCols++;
      else totalRows++;
    }

    const maxA = ROAD + totalCols * STEP;
    const maxB = ROAD + totalRows * STEP;

    const lotes = [];
    const blocos = [];
    let praca = null;
    let parque2 = null;

    let predIdx = 0;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < totalCols; c++) {
        const a0 = ROAD + c * STEP;
        const b0 = ROAD + r * STEP;
        const bloco = { r, c, a0, b0, aw: BLK, bw: BLK, tipo: "vazio" };
        if (predIdx < n) {
          const p = lista[predIdx];
          const estilo = p?.estilo === "torre" || p?.estilo === "jardim" ? p.estilo : "oficina";
          const bw = estilo === "torre" ? 40 : 46;
          const aw = estilo === "torre" ? 40 : 48;
          const pa = a0 + (BLK - aw) * 0.5;
          const pb = b0 + (BLK - bw) * 0.5;
          const h = alturaPredio(p);
          const portaA = pa + aw * 0.5;
          const portaB = pb + bw;
          const lote = {
            id: p.id,
            predio: p,
            estilo,
            r, c,
            blocoA0: a0, blocoB0: b0, blocoAw: BLK, blocoBw: BLK,
            a0: pa, b0: pb, aw, bw, h,
            cx: pa + aw * 0.5, cy: pb + bw * 0.5,
            porta: { a: portaA, b: portaB + 2 },
            depth: (pa + aw * 0.5) + (pb + bw * 0.5),
          };
          lotes.push(lote);
          bloco.tipo = "predio";
          bloco.loteId = p.id;
          predIdx++;
        } else if (!praca) {
          bloco.tipo = "praca";
          praca = {
            a0, b0, aw: BLK, bw: BLK,
            lagoA0: a0 + SW + 6, lagoB0: b0 + SW + 8, lagoAw: 50, lagoBw: 40,
            cx: a0 + BLK * 0.5, cy: b0 + BLK * 0.5,
            depth: (a0 + BLK * 0.5) + (b0 + BLK * 0.5),
          };
        } else if (!parque2) {
          bloco.tipo = "landmark";
          parque2 = {
            a0, b0, aw: BLK, bw: BLK,
            cx: a0 + BLK * 0.5, cy: b0 + BLK * 0.5,
            depth: (a0 + BLK * 0.5) + (b0 + BLK * 0.5),
          };
        } else {
          bloco.tipo = "parque";
        }
        blocos.push(bloco);
      }
    }

    const ruasA = [];
    for (let r = 0; r <= totalRows; r++) {
      ruasA.push({ eixo: "a", b0: r * STEP, b1: r * STEP + ROAD, a0: 0, a1: maxA, r });
    }
    const ruasB = [];
    for (let c = 0; c <= totalCols; c++) {
      ruasB.push({ eixo: "b", a0: c * STEP, a1: c * STEP + ROAD, b0: 0, b1: maxB, c });
    }

    const cruzamentos = [];
    for (const ra of ruasA) {
      for (const rb of ruasB) {
        cruzamentos.push({
          a0: rb.a0, a1: rb.a1,
          b0: ra.b0, b1: ra.b1,
          r: ra.r, c: rb.c,
        });
      }
    }

    const arvores = [];
    const postes = [];
    for (const bl of blocos) {
      const s = semente(bl.loteId || `${bl.r}-${bl.c}`);
      postes.push({ a: bl.a0 + 4, b: bl.b0 + bl.bw - 4, depth: bl.a0 + 4 + bl.b0 + bl.bw - 4 });
      postes.push({ a: bl.a0 + bl.aw - 4, b: bl.b0 + 4, depth: bl.a0 + bl.aw - 4 + bl.b0 + 4 });
      if (bl.tipo === "predio") {
        const variante = s % 3;
        arvores.push({ a: bl.a0 + 6, b: bl.b0 + 6, tam: 1 + (s % 2) * 0.15, fase: s % 7, depth: bl.a0 + 6 + bl.b0 + 6 });
        if (variante !== 0) {
          arvores.push({ a: bl.a0 + bl.aw - 6, b: bl.b0 + bl.bw - 6, tam: 0.9, fase: (s + 3) % 7, depth: bl.a0 + bl.aw + bl.b0 + bl.bw - 12 });
        } else {
          arvores.push({ a: bl.a0 + 6, b: bl.b0 + bl.bw - 10, tam: 0.85, fase: (s + 2) % 7, depth: bl.a0 + bl.b0 + bl.bw - 4 });
        }
      } else if (bl.tipo === "praca") {
        arvores.push({ a: bl.a0 + 8, b: bl.b0 + 8, tam: 1.0, fase: 1, depth: bl.a0 + 8 + bl.b0 + 8 });
        arvores.push({ a: bl.a0 + bl.aw - 8, b: bl.b0 + 8, tam: 0.95, fase: 4, depth: bl.a0 + bl.aw + bl.b0 });
      } else if (bl.tipo === "parque") {
        arvores.push({ a: bl.a0 + bl.aw * 0.3, b: bl.b0 + bl.bw * 0.35, tam: 1.25, fase: 0, depth: bl.a0 + bl.b0 + 40 });
        arvores.push({ a: bl.a0 + bl.aw * 0.72, b: bl.b0 + bl.bw * 0.65, tam: 1.15, fase: 3, depth: bl.a0 + bl.b0 + 95 });
        arvores.push({ a: bl.a0 + bl.aw * 0.35, b: bl.b0 + bl.bw * 0.75, tam: 0.95, fase: 5, depth: bl.a0 + bl.b0 + 80 });
      }
    }

    const cantos = [
      proj(0, 0, 0),
      proj(maxA, 0, 0),
      proj(0, maxB, 0),
      proj(maxA, maxB, 0),
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of cantos) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    for (const l of lotes) {
      const topoZ = l.h + (l.estilo === "torre" ? 26 : 18) + (opts.atual === l.id ? 14 : 0);
      const pt = proj(l.cx, l.cy, topoZ);
      if (pt.y < minY) minY = pt.y;
      const basePt = proj(l.cx, l.b0 + l.bw + 8, -14);
      if (basePt.y > maxY) maxY = basePt.y;
    }
    const topoLm = proj(parque2.cx, parque2.cy, 82);
    if (topoLm.y < minY) minY = topoLm.y;
    if (opts.tema === "shibuya") {
      const viaEsq = proj(0, -14, 38);
      const viaDir = proj(maxA, -14, 38);
      if (viaEsq.y < minY) minY = viaEsq.y;
      if (viaDir.y < minY) minY = viaDir.y;
      if (viaEsq.x < minX) minX = viaEsq.x;
    }

    const pad = 8;
    minX -= pad; maxX += pad; minY -= pad; maxY += pad;
    const bounds = {
      minX, maxX, minY, maxY,
      w: maxX - minX, h: maxY - minY,
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
    };

    const layout = {
      maxA, maxB, totalCols, totalRows,
      ROAD, SW, LOT, BLK, STEP,
      lotes, blocos, praca, parque2, ruasA, ruasB, cruzamentos, arvores, postes, bounds,
    };
    layout.landmarks = construirLandmarks(layout, opts.tema || "dm");
    return layout;
  }

  // --- Helpers de desenho isométrico ---
  function poligono(ctx, pontos, fill, stroke, lineW = 1) {
    if (!pontos.length) return;
    ctx.beginPath();
    ctx.moveTo(pontos[0].x, pontos[0].y);
    for (let i = 1; i < pontos.length; i++) ctx.lineTo(pontos[i].x, pontos[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineW; ctx.stroke(); }
  }

  function quadSolo(ctx, a0, b0, aw, bw, z, fill, stroke, lineW = 0.7) {
    const pts = [
      proj(a0, b0, z),
      proj(a0 + aw, b0, z),
      proj(a0 + aw, b0 + bw, z),
      proj(a0, b0 + bw, z),
    ];
    poligono(ctx, pts, fill, stroke, lineW);
    return pts;
  }

  function caixaIso(ctx, a0, b0, aw, bw, z0, z1, corTopo, corEsq, corDir, tinta, lineW = 0.8) {
    const p000 = proj(a0, b0, z0);
    const p100 = proj(a0 + aw, b0, z0);
    const p110 = proj(a0 + aw, b0 + bw, z0);
    const p010 = proj(a0, b0 + bw, z0);
    const p001 = proj(a0, b0, z1);
    const p101 = proj(a0 + aw, b0, z1);
    const p111 = proj(a0 + aw, b0 + bw, z1);
    const p011 = proj(a0, b0 + bw, z1);
    poligono(ctx, [p010, p110, p111, p011], corEsq, tinta, lineW);
    poligono(ctx, [p110, p100, p101, p111], corDir, tinta, lineW);
    poligono(ctx, [p001, p101, p111, p011], corTopo, tinta, lineW);
    return { p000, p100, p110, p010, p001, p101, p111, p011 };
  }

  function desenhar(ctx, larguraIn, alturaIn, dados = {}, t = 0, opcoes = {}) {
    const largura = Math.max(1, Number.isFinite(Number(larguraIn)) ? (Number(larguraIn) | 0) : 1);
    const altura = Math.max(1, Number.isFinite(Number(alturaIn)) ? (Number(alturaIn) | 0) : 1);

    const atlasHD = !opcoes.forcarVetor ? obterAtlasHD() : null;
    const podeRenderHD = Boolean(atlasHD && typeof ctx.drawImage === "function" && typeof document !== "undefined");
    if (podeRenderHD) {
      const temaHD = obterTema(opcoes.tema || dados.tema);
      const reducedHD = Boolean(opcoes.reducedMotion);
      const tempoHD = reducedHD ? 0 : Math.max(0, Number(t) || 0);
      const quadroHD = piso(tempoHD / 80);
      const ceuHD = dados.ceu || { h: 12, escuro: 0 };
      const escuroHD = limitar(ceuHD.escuro ?? 0);
      const climaHD = dados.clima || "limpo";
      const chuvaHD = climaHD === "garoa" || climaHD === "chuva" || climaHD === "tempestade";
      const neveHD = climaHD === "neve";
      const semafHD = estadoSemaforo(reducedHD ? 1000 : tempoHD, opcoes.semaforoOverride);
      const tremHD = estadoTremShibuya(reducedHD ? 2000 : tempoHD);
      const telemetriaHD = resumirTelemetriaReal(dados);
      const prediosHD = Array.isArray(dados.predios) ? dados.predios : [];
      const prediosMap = new Map(prediosHD.map(p => [p.id, p]));
      const camHD = opcoes.camera || criarCamera();
      if (!camHD.fitted) {
        enquadrarNivelRua(camHD, temaHD.id, largura, altura);
      }

      const hdRes = atlasHD.renderFrame(ctx, largura, altura, {
        tema: temaHD.id,
        predios: prediosHD,
        tempo: tempoHD,
        ceu: ceuHD,
        clima: climaHD,
        reducedMotion: reducedHD,
        camera: camHD,
        semaforo: semafHD,
        tremShibuya: tremHD,
        rotas: Array.isArray(dados.rotas) ? dados.rotas : [],
      });

      const areasHD = [];
      const lmsHD = [];
      const atoresHD = [];
      const vp = hdRes.viewport;
      const sx = largura / vp.vw;
      const sy = altura / vp.vh;
      const worldToScreen = (wa, wb, wz = 0) => ({
        x: ((wa - wb) - vp.L) * sx,
        y: (((wa + wb) * 0.5 - wz) - vp.T) * sy,
      });

      ctx.save();
      try {
        for (const b of hdRes.buildings || []) {
          const p = prediosMap.get(b.id);
          if (!p) continue;
          const pTop0 = worldToScreen(b.a, b.b, b.topZ);
          const pTop1 = worldToScreen(b.a + b.w, b.b, b.topZ);
          const pTop2 = worldToScreen(b.a + b.w, b.b + b.d, b.topZ);
          const pTop3 = worldToScreen(b.a, b.b + b.d, b.topZ);
          const pBase = worldToScreen(b.a + b.w * 0.5, b.b + b.d, 0);
          const minX = Math.min(pTop0.x, pTop1.x, pTop2.x, pTop3.x);
          const maxX = Math.max(pTop0.x, pTop1.x, pTop2.x, pTop3.x);
          const minY = Math.min(pTop0.y, pTop1.y, pTop2.y, pTop3.y);
          const maxY = Math.max(pBase.y, pTop2.y);
          areasHD.push({
            id: p.id,
            x: minX,
            y: minY,
            w: maxX - minX,
            h: maxY - minY,
            poly: [pTop0, pTop1, pTop2, pTop3],
            depth: b.a + b.b + b.w + b.d,
          });
          const placaPos = worldToScreen(b.cx, b.cy, b.topZ + 22);
          if (placaPos.x > -40 && placaPos.x < largura + 40 && placaPos.y > -20 && placaPos.y < altura + 20) {
            const atual = p.id === dados.atual;
            const corP = hex(p.cor);
            const txtRaw = Array.from(String(p.nome || "").trim().toUpperCase()).slice(0, 18).join("");
            ctx.font = "bold 9px Figtree, monospace";
            const tw = Math.max(30, Math.ceil(ctx.measureText(txtRaw).width) + 12);
            const th = 14;
            const rx = Math.round(placaPos.x - tw * 0.5);
            const ry = Math.round(placaPos.y - th * 0.5);
            ctx.fillStyle = rgba("#14141a", 0.88);
            ctx.fillRect(rx, ry, tw, th);
            ctx.strokeStyle = atual ? "#ffc54d" : corP;
            ctx.lineWidth = atual ? 1.5 : 1;
            ctx.strokeRect(rx, ry, tw, th);
            ctx.fillStyle = atual ? "#ffdf78" : "#fff4dc";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(txtRaw, Math.round(placaPos.x), Math.round(placaPos.y + 0.5));
            const bloq = Number(p.bloqueios) || 0;
            const esp = Number(p.esperas) || 0;
            const simb = bloq > 0 ? "!" : esp > 0 ? "?" : (Number(p.ativas) > 0 ? "✓" : "");
            if (simb) {
              const sc = simb === "!" ? "#ff6b57" : simb === "?" ? "#ffc54d" : "#5be3a5";
              const sx0 = rx + tw - 2, sy0 = ry - 6;
              ctx.fillStyle = "#14141a";
              ctx.fillRect(sx0 - 1, sy0 - 1, 13, 13);
              ctx.fillStyle = sc;
              ctx.fillRect(sx0, sy0, 11, 11);
              ctx.fillStyle = "#14141a";
              ctx.font = "bold 9px monospace";
              ctx.fillText(simb, sx0 + 5.5, sy0 + 6);
            }
          }
        }

        for (const lm of hdRes.landmarks || []) {
          const sp = worldToScreen(lm.a, lm.b, lm.z * 0.5);
          const raio = Math.max(28, (lm.r || 80) * sx * 0.72);
          lmsHD.push({
            id: lm.id,
            tipo: "landmark",
            nome: lm.id,
            wx: lm.a - lm.b,
            wy: (lm.a + lm.b) * 0.5 - lm.z * 0.5,
            cx: sp.x,
            cy: sp.y,
            x: sp.x - raio,
            y: sp.y - raio,
            w: raio * 2,
            h: raio * 2,
            raio,
            depth: lm.a + lm.b,
          });
        }

        for (const at of hdRes.actors || []) {
          const sp = { x: (at.wx - vp.L) * sx, y: (at.wy - vp.T) * sy };
          atoresHD.push({
            id: at.id,
            tipo: at.tipo,
            nome: at.nome,
            wx: at.wx,
            wy: at.wy,
            cx: sp.x,
            cy: sp.y,
            x: sp.x - 24,
            y: sp.y - 18,
            w: 48,
            h: 36,
            depth: 1000,
          });
        }

        if (temaHD.id === "shibuya" || temaHD.id === "ny") {
          // Overlay crisp de letreiros japoneses (kanji/katakana) em Shibuya
          if (temaHD.id === "shibuya") {
            for (const sg of hdRes.jpSigns || []) {
              const sp = worldToScreen(sg.a, sg.b, sg.z);
              if (sp.x > -60 && sp.x < largura + 60 && sp.y > -20 && sp.y < altura + 20) {
                ctx.font = "bold 10px Figtree, sans-serif";
                const tw = Math.max(20, Math.ceil(ctx.measureText(sg.text).width) + 8);
                ctx.fillStyle = rgba("#101628", 0.84);
                ctx.fillRect(Math.round(sp.x - tw * 0.5), Math.round(sp.y - 7), tw, 14);
                ctx.strokeStyle = rgba(sg.col || "#4fe3e3", 0.72);
                ctx.lineWidth = 1;
                ctx.strokeRect(Math.round(sp.x - tw * 0.5), Math.round(sp.y - 7), tw, 14);
                ctx.fillStyle = sg.col || "#eafaff";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(sg.text, Math.round(sp.x), Math.round(sp.y + 0.5));
              }
            }
          }
          // Telão luminoso (QFRONT em Shibuya / Broadway em Nova York) com telemetria 100% REAL (sem flash WCAG!)
          const telBorder = temaHD.id === "ny" ? "#ffc928" : "#4fe3e3";
          const telLine1Col = temaHD.id === "ny" ? "#ffe68f" : "#8ff6ff";
          const screenCfg = temaHD.id === "ny" ? hdRes.broadwayScreen : hdRes.qfrontScreen;
          let telVisivel = false;
          if (screenCfg) {
            const qf = screenCfg;
            const p0 = worldToScreen(qf.a, qf.b, qf.z1);
            const p1 = worldToScreen(qf.a + qf.w, qf.b, qf.z1);
            const p2 = worldToScreen(qf.a + qf.w, qf.b, qf.z0);
            const p3 = worldToScreen(qf.a, qf.b, qf.z0);
            const qcx = (p0.x + p1.x + p2.x + p3.x) * 0.25;
            const qcy = (p0.y + p1.y + p2.y + p3.y) * 0.25;
            if (qcx > -40 && qcx < largura + 40 && qcy > -40 && qcy < altura + 40) {
              telVisivel = true;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.lineTo(p2.x, p2.y);
              ctx.lineTo(p3.x, p3.y);
              ctx.closePath();
              ctx.fillStyle = rgba("#0d1629", 0.92);
              ctx.fill();
              ctx.strokeStyle = telBorder;
              ctx.lineWidth = 1.6;
              ctx.stroke();
              const sw = Math.max(76, Math.min(138, Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.92));
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.font = "bold 9px monospace";
              ctx.fillStyle = telLine1Col;
              ctx.fillText(telemetriaHD.linha1, Math.round(qcx), Math.round(qcy - 6), sw);
              ctx.fillStyle = telemetriaHD.pendencias > 0 ? "#ffd166" : "#66e6bf";
              ctx.fillText(telemetriaHD.linha2, Math.round(qcx), Math.round(qcy + 6), sw);
            }
          }
          if (!telVisivel) {
            const bx = 12, by = 12;
            ctx.fillStyle = rgba("#0d1324", 0.86);
            ctx.fillRect(bx, by, 142, 34);
            ctx.strokeStyle = telBorder;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx, by, 142, 34);
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.font = "bold 10px monospace";
            ctx.fillStyle = telBorder;
            ctx.fillText(telemetriaHD.linha1, bx + 8, by + 11);
            ctx.fillStyle = telemetriaHD.pendencias > 0 ? "#ffc54d" : "#66e6bf";
            ctx.fillText(telemetriaHD.linha2, bx + 8, by + 24);
          }
        }

        if (climaHD === "neblina") {
          ctx.fillStyle = rgba("#d2dae8", 0.22);
          ctx.fillRect(0, 0, largura, altura);
        } else if (chuvaHD || neveHD) {
          const flash = climaHD === "tempestade" && !reducedHD && (quadroHD % 95 === 0 || quadroHD % 95 === 1);
          if (flash) {
            ctx.fillStyle = rgba("#eef6ff", 0.16);
            ctx.fillRect(0, 0, largura, altura);
          }
          const qtd = Math.max(16, piso(largura * (climaHD === "tempestade" ? 0.26 : climaHD === "garoa" ? 0.08 : 0.16)));
          for (let i = 0; i < qtd; i++) {
            const y = reducedHD ? ((i * 53) % altura) : ((i * 53 + quadroHD * (neveHD ? 2 + (i % 2) : 9 + (i % 5))) % altura);
            const x = ciclo(i * 127 - (neveHD ? 0 : piso(y / 3)), largura);
            if (neveHD) {
              ctx.fillStyle = rgba("#f5f9ff", 0.8);
              ctx.fillRect(x, y, 2, 2);
            } else {
              ctx.strokeStyle = rgba("#c9e9ff", climaHD === "tempestade" ? 0.55 : 0.36);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(x - 2, y + (climaHD === "tempestade" ? 11 : 7));
              ctx.stroke();
            }
          }
        }
        if (escuroHD > 0.1 && escuroHD < 0.26) {
          ctx.fillStyle = rgba("#30224a", (escuroHD - 0.1) * 0.65);
          ctx.fillRect(0, 0, largura, altura);
        }
      } finally {
        ctx.restore();
      }

      areasHD.landmarks = lmsHD;
      areasHD.atores = atoresHD;
      areasHD.hd = true;
      areasHD.hdStats = hdRes.stats;
      areasHD.semaforo = semafHD;
      areasHD.telemetria = telemetriaHD;
      return areasHD;
    }

    const predios = Array.isArray(dados.predios) ? dados.predios : [];
    const rotas = Array.isArray(dados.rotas) ? dados.rotas : [];
    const conexoes = Array.isArray(dados.conexoes) ? dados.conexoes : [];
    const ceu = dados.ceu || {};
    const clima = dados.clima || "limpo";
    const tema = obterTema(opcoes.tema || dados.tema);
    const reduced = Boolean(opcoes.reducedMotion);
    const tempo = reduced ? 0 : Math.max(0, Number(t) || 0);
    const quadro = piso(tempo / 80);

    const noite = limitar(ceu.escuro ?? 0);
    const hora = Number.isFinite(ceu.h) ? ceu.h : (noite > 0.5 ? 22 : 13);
    const chuva = clima === "garoa" || clima === "chuva" || clima === "tempestade";
    const neve = clima === "neve";
    const fechado = chuva || neve || clima === "nublado" || clima === "neblina";
    const entardecer = limitar(1 - Math.min(Math.abs(hora - 6), Math.abs(hora - 18)) / 2.5);
    const luz = (dia, esc) => misturar(dia, esc, noite);
    const neveCor = luz("#fdfeff", "#b9cff2");
    const vento = fase => reduced ? 0 : [0, 1, 1, 0, -1, 0][(piso(quadro / 6) + fase) % 6];

    const eventoAtivo = opcoes.interacaoAtiva && (!Number.isFinite(opcoes.interacaoAtiva.fim) || tempo < opcoes.interacaoAtiva.fim)
      ? opcoes.interacaoAtiva
      : null;
    const evProg = id => (eventoAtivo && eventoAtivo.id === id)
      ? limitar((tempo - (eventoAtivo.inicio || 0)) / Math.max(1, eventoAtivo.duracao || 4500))
      : null;

    const semaf = tema.id === "shibuya"
      ? estadoSemaforo(tempo, opcoes.semaforoOverride || (eventoAtivo?.id === "shibuya-scramble" ? { fase: "pedestres", inicio: eventoAtivo.inicio, ate: eventoAtivo.fim, duracao: eventoAtivo.duracao } : null))
      : null;
    const telemetria = resumirTelemetriaReal(dados);
    const tempoRelogio = Math.max(0, Number(t) || 0);
    const celebracoes = [
      ...listarCelebracoes(tempoRelogio),
      ...(opcoes.celebracao && tempoRelogio < opcoes.celebracao.fim ? [opcoes.celebracao] : []),
    ];

    const layout = calcularLayout(predios, { atual: dados.atual, tema: tema.id });
    const cam = opcoes.camera || criarCamera();
    if (!cam.fitted) enquadrarCamera(cam, layout.bounds, largura, altura);

    const lmScramble = layout.landmarks.find(l => l.id === "shibuya-scramble");
    const lmScrambleCz = lmScramble?.cz || null;

    function desenharCeuEHorizonte() {
      const cimaBase = ceu.cima && noite < 0.2 ? misturar(tema.ceuDia[0], ceu.cima, 0.25) : luz(tema.ceuDia[0], tema.ceuNoite[0]);
      const cCima = fechado ? misturar(cimaBase, luz("#6e788c", "#1b2238"), noite < 0.2 ? 0.58 : 0.35) : cimaBase;
      const meioDia = fechado ? misturar(tema.ceuDia[1], "#8f98ab", 0.58) : misturar(tema.ceuDia[1], "#f2a082", entardecer * 0.45);
      const cMeio = luz(meioDia, fechado ? misturar(tema.ceuNoite[1], "#20273d", 0.35) : tema.ceuNoite[1]);
      const baixoDia = ceu.baixo && noite < 0.2 ? misturar(tema.ceuDia[2], ceu.baixo, 0.25) : tema.ceuDia[2];
      const baixoComClima = fechado ? misturar(baixoDia, "#a7aebc", 0.58) : misturar(baixoDia, "#ffc98f", entardecer * 0.5);
      const cBaixo = luz(baixoComClima, tema.ceuNoite[2]);

      if (typeof ctx.createLinearGradient === "function") {
        const grad = ctx.createLinearGradient(0, 0, 0, altura);
        grad.addColorStop(0, cCima);
        grad.addColorStop(0.55, cMeio);
        grad.addColorStop(1, cBaixo);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = cCima;
      }
      ctx.fillRect(0, 0, largura, altura);

      if (noite > 0.42 && !fechado) {
        const qtd = Math.min(70, Math.max(16, piso(largura / 9)));
        for (let i = 0; i < qtd; i++) {
          const sx = (i * 137 + 19) % largura;
          const sy = (i * i * 11 + i * 7 + 9) % Math.max(1, piso(altura * 0.46));
          const brilho = reduced ? 0.8 : ((piso(quadro / 8) + i) % 7 === 0 ? 1 : 0.55);
          ctx.fillStyle = rgba("#fff4dc", brilho * noite);
          ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
        }
      }

      if (!fechado) {
        const ax = piso(largura * 0.16);
        const ay = piso(altura * (0.16 + entardecer * 0.1));
        const r = Math.max(9, Math.min(18, piso(largura * 0.025)));
        const corAstro = noite > 0.5 ? tema.lua : tema.sol;
        ctx.fillStyle = rgba(corAstro, 0.16);
        ctx.beginPath(); ctx.arc(ax, ay, r * 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(corAstro, 0.3);
        ctx.beginPath(); ctx.arc(ax, ay, r * 1.45, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = corAstro;
        ctx.beginPath(); ctx.arc(ax, ay, r, 0, Math.PI * 2); ctx.fill();
        if (noite > 0.5) {
          ctx.fillStyle = rgba(cCima, 0.72);
          ctx.beginPath(); ctx.arc(ax + r * 0.4, ay - r * 0.25, r * 0.76, 0, Math.PI * 2); ctx.fill();
        }
      }

      const corNuvem = luz(fechado ? "#c4cad8" : "#fff1dc", fechado ? "#303652" : "#2f3354");
      const qtdNuvens = fechado ? 6 : 3;
      for (let i = 0; i < qtdNuvens; i++) {
        const nx = ciclo(i * 157 + piso(quadro / 3) + 30, largura + 140) - 70;
        const ny = 18 + (i * 29) % Math.max(24, piso(altura * 0.26));
        ctx.fillStyle = rgba(corNuvem, fechado ? 0.65 : 0.42);
        ctx.fillRect(nx, ny, 52, 8);
        ctx.fillRect(nx + 10, ny - 6, 30, 6);
        ctx.fillRect(nx + 18, ny - 10, 14, 4);
      }

      const hy = piso(altura * 0.48);
      const corLonge = luz(tema.horizonteLongeDia, tema.horizonteLongeNoite);
      const corPerto = luz(tema.horizonteDia, tema.horizonteNoite);
      if (tema.horizonte === "serra") {
        // Serras de Minas Gerais em 3 camadas de profundidade com névoa atmosférica serrana
        const camadas = [
          { off: -32, amp1: 24, amp2: 11, freq: 0.0065, step: 38, cor: misturar(corLonge, cBaixo, 0.42), alpha: 0.46 },
          { off: -12, amp1: 18, amp2: 9, freq: 0.009, step: 34, cor: misturar(corLonge, corPerto, 0.45), alpha: 0.42 },
          { off: 8, amp1: 12, amp2: 6, freq: 0.0125, step: 30, cor: corPerto, alpha: 0.36 },
        ];
        for (let ci = 0; ci < camadas.length; ci++) {
          const cm = camadas[ci];
          const pts = [{ x: 0, y: altura }, { x: 0, y: hy + cm.off }];
          for (let x = 0; x <= largura + cm.step; x += cm.step) {
            const pico = Math.sin(x * cm.freq + ci * 1.3) * cm.amp1 + Math.cos(x * cm.freq * 2.2 + ci) * cm.amp2;
            pts.push({ x, y: hy + cm.off - pico });
          }
          pts.push({ x: largura, y: altura });
          poligono(ctx, pts, rgba(cm.cor, cm.alpha));
          if (ci < 2) {
            ctx.fillStyle = rgba(luz("#f8e6c8", "#3d4660"), 0.09);
            ctx.fillRect(0, hy + cm.off + 6, largura, 16);
          }
        }
      } else if (tema.horizonte === "skyline") {
        ctx.fillStyle = rgba(corLonge, 0.55);
        for (let x = 0, i = 0; x < largura; i++) {
          const w = 16 + (semente(i * 17) % 24);
          const h = 24 + (semente(i * 41) % 68);
          ctx.fillRect(x, hy + 18 - h, w, h + altura - hy);
          if (noite > 0.35) {
            const neonCor = tema.neon[i % tema.neon.length];
            ctx.fillStyle = rgba(neonCor, 0.45);
            ctx.fillRect(x + 2, hy + 18 - h + 3, w - 4, 2);
            ctx.fillStyle = rgba(corLonge, 0.55);
          }
          x += w + 4;
        }
      } else {
        ctx.fillStyle = rgba(corLonge, 0.38);
        for (let x = 0, i = 0; x < largura; i++) {
          const w = 18 + (semente(i * 23) % 26);
          const h = 14 + (semente(i * 53) % 40);
          ctx.fillRect(x, hy + 14 - h, w, h + 16);
          if (noite > 0.45 && i % 2 === 0) {
            ctx.fillStyle = rgba(tema.ouro, 0.32);
            ctx.fillRect(x + 4, hy + 14 - h + 5, 3, 2);
            ctx.fillRect(x + w - 7, hy + 14 - h + 11, 3, 2);
            ctx.fillStyle = rgba(corLonge, 0.38);
          }
          x += w + 6;
        }
      }
    }

    function desenharBaseEChao() {
      const { maxA, maxB, ROAD, blocos, ruasA, ruasB, cruzamentos, praca, parque2 } = layout;
      const baseTop = luz(tema.asfaltoDia, tema.asfaltoNoite);
      const baseEsq = luz(misturar(tema.baseDia, "#444860", 0.3), tema.baseNoite);
      const baseDir = luz(misturar(tema.baseDia, "#0d0f18", 0.45), misturar(tema.baseNoite, "#07070c", 0.4));
      const esp = 12;

      quadSolo(ctx, 6, 6, maxA + 2, maxB + 2, -esp - 1, rgba("#080912", 0.32));

      const p010 = proj(0, maxB, -esp);
      const p110 = proj(maxA, maxB, -esp);
      const p100 = proj(maxA, 0, -esp);
      const p011 = proj(0, maxB, 0);
      const p111 = proj(maxA, maxB, 0);
      const p101 = proj(maxA, 0, 0);
      poligono(ctx, [p010, p110, p111, p011], baseEsq, tema.tinta, 1);
      poligono(ctx, [p110, p100, p101, p111], baseDir, tema.tinta, 1);
      quadSolo(ctx, 0, 0, maxA, maxB, 0, baseTop, tema.tinta, 1);

      if (chuva || (tema.id === "shibuya" && noite > 0.35)) {
        const corRef = tema.asfaltoReflexo;
        for (const r of ruasA) {
          quadSolo(ctx, 4, r.b0 + 6, maxA - 8, ROAD - 12, 0.1, rgba(corRef, chuva ? 0.16 : 0.1));
        }
        // Reflexos coloridos ciano/âmbar/magenta perto do Konbini em Shibuya chuvoso
        if (tema.id === "shibuya" && chuva && praca) {
          const reflCores = ["#4fe3e3", "#ffc54d", "#f276b8"];
          for (let ri = 0; ri < 3; ri++) {
            const ra = praca.a0 + 14 + ri * 18;
            quadSolo(ctx, ra, praca.b0 - ROAD * 0.65, 11, ROAD * 0.45, 0.15, rgba(reflCores[ri], 0.24));
          }
        }
      }

      const corFaixa = rgba(tema.asfaltoFaixa, noite > 0.5 ? 0.55 : 0.72);
      for (const r of ruasA) {
        const meioB = r.b0 + ROAD * 0.5;
        for (let a = ROAD + 6; a < maxA - ROAD - 4; a += 14) {
          const emCruz = cruzamentos.some(cz => a >= cz.a0 - 2 && a <= cz.a1 + 2 && r.b0 === cz.b0);
          if (emCruz) continue;
          quadSolo(ctx, a, meioB - 0.6, 7, 1.2, 0.2, corFaixa);
        }
      }
      for (const r of ruasB) {
        const meioA = r.a0 + ROAD * 0.5;
        for (let b = ROAD + 6; b < maxB - ROAD - 4; b += 14) {
          const emCruz = cruzamentos.some(cz => b >= cz.b0 - 2 && b <= cz.b1 + 2 && r.a0 === cz.a0);
          if (emCruz) continue;
          quadSolo(ctx, meioA - 0.6, b, 1.2, 7, 0.2, corFaixa);
        }
      }

      // Faixas de pedestres nos cruzamentos + X diagonal real no Scramble de Shibuya
      const nListras = tema.id === "shibuya" ? 6 : 4;
      const corZebra = rgba(tema.creme, noite > 0.5 ? 0.65 : 0.88);
      for (const cz of cruzamentos) {
        const ehScramble = lmScrambleCz && cz.r === lmScrambleCz.r && cz.c === lmScrambleCz.c;
        for (let i = 0; i < nListras; i++) {
          const off = 3 + (i * (ROAD - 6)) / nListras;
          const larg = (ROAD - 6) / (nListras * 1.9);
          if (cz.a0 > 0) quadSolo(ctx, cz.a0 - 5, cz.b0 + off, 4.5, larg, 0.2, corZebra);
          if (cz.a1 < maxA) quadSolo(ctx, cz.a1 + 0.5, cz.b0 + off, 4.5, larg, 0.2, corZebra);
          if (cz.b0 > 0) quadSolo(ctx, cz.a0 + off, cz.b0 - 5, larg, 4.5, 0.2, corZebra);
          if (cz.b1 < maxB) quadSolo(ctx, cz.a0 + off, cz.b1 + 0.5, larg, 4.5, 0.2, corZebra);
        }
        if (ehScramble) {
          // Brilho sutil da fase verde de pedestres + faixas diagonais em X
          if (semaf?.verdePedestre) {
            quadSolo(ctx, cz.a0, cz.b0, ROAD, ROAD, 0.14, rgba("#5ce6a5", 0.18));
          }
          const passos = 5;
          for (let k = 0; k < passos; k++) {
            const u = (k + 0.5) / passos;
            const dA1 = cz.a0 + u * ROAD, dB1 = cz.b0 + u * ROAD;
            const dA2 = cz.a0 + u * ROAD, dB2 = cz.b1 - u * ROAD;
            const s1 = proj(dA1, dB1, 0.25), s2 = proj(dA2, dB2, 0.25);
            ctx.strokeStyle = semaf?.verdePedestre ? rgba("#d8ffec", 0.92) : corZebra;
            ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.moveTo(s1.x - 2, s1.y - 1); ctx.lineTo(s1.x + 2, s1.y + 1); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(s2.x - 2, s2.y + 1); ctx.lineTo(s2.x + 2, s2.y - 1); ctx.stroke();
          }
        }
      }

      // Calçadas elevadas com meio-fio em relevo
      const cTop = neve ? misturar(luz(tema.calcadaDia, tema.calcadaNoite), neveCor, 0.55) : luz(tema.calcadaDia, tema.calcadaNoite);
      const cDet = luz(tema.calcadaDetalheDia, tema.calcadaDetalheNoite);
      const cLadoE = luz(misturar(tema.meioFioTopo, "#4a4350", 0.35), tema.meioFioLado);
      const cLadoD = misturar(cLadoE, tema.tinta, 0.35);

      for (const bl of blocos) {
        caixaIso(ctx, bl.a0, bl.b0, bl.aw, bl.bw, 0, 2.2, cTop, cLadoE, cLadoD, tema.tinta, 0.65);

        if (tema.calcadaPadrao === "portuguesa") {
          for (let da = 6; da < bl.aw - 6; da += 10) {
            for (let db = 6; db < bl.bw - 6; db += 10) {
              if (((da + db) / 10) % 2 === 0) {
                quadSolo(ctx, bl.a0 + da, bl.b0 + db, 4, 4, 2.3, rgba(cDet, 0.42));
              }
            }
          }
        } else if (tema.calcadaPadrao === "laje") {
          for (let da = 12; da < bl.aw; da += 12) {
            const p1 = proj(bl.a0 + da, bl.b0, 2.3), p2 = proj(bl.a0 + da, bl.b0 + bl.bw, 2.3);
            ctx.strokeStyle = rgba(cDet, 0.4); ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          }
        } else {
          quadSolo(ctx, bl.a0 + 3, bl.b0 + 3, bl.aw - 6, bl.bw - 6, 2.25, null, rgba(cDet, 0.45), 0.5);
        }

        if (bl.tipo === "parque" || bl.tipo === "landmark") {
          const gr = neve ? misturar(luz(tema.gramaDia, tema.gramaNoite), neveCor, 0.6) : luz(tema.gramaDia, tema.gramaNoite);
          if (tema.id === "shibuya" && bl.tipo === "landmark") {
            quadSolo(ctx, bl.a0 + 4, bl.b0 + 4, bl.aw - 8, bl.bw - 8, 2.35, luz(tema.pracaDia, tema.pracaNoite), tema.tinta, 0.5);
          } else {
            quadSolo(ctx, bl.a0 + 6, bl.b0 + 6, bl.aw - 12, bl.bw - 12, 2.4, gr, tema.tinta, 0.5);
          }
        } else if (bl.tipo === "praca" && praca) {
          const pisoCor = luz(tema.pracaDia, tema.pracaNoite);
          quadSolo(ctx, bl.a0 + 4, bl.b0 + 4, bl.aw - 8, bl.bw - 8, 2.35, pisoCor, rgba(tema.tinta, 0.5), 0.5);
          if (tema.id !== "shibuya") {
            desenharLagoa(praca);
          }
        }
      }
      if (parque2 && tema.id === "dm") {
        // Caminho de pedra ligando Torre e Café
        quadSolo(ctx, parque2.a0 + 18, parque2.b0 + 42, 46, 12, 2.45, luz(tema.pracaDia, tema.pracaNoite), rgba(tema.tinta, 0.4), 0.5);
      }
    }

    function desenharLagoa(praca) {
      const { lagoA0, lagoB0, lagoAw, lagoBw } = praca;
      const waterRaso = luz(tema.aguaDia, misturar(tema.aguaNoite, tema.aguaDia, 0.25));
      const waterFundo = luz(misturar(tema.aguaDia, "#1f4d68", 0.45), misturar(tema.aguaNoite, "#0a1628", 0.55));
      quadSolo(ctx, lagoA0 - 1.5, lagoB0 - 1.5, lagoAw + 3, lagoBw + 3, 2.45, tema.meioFioTopo, tema.tinta, 0.6);
      quadSolo(ctx, lagoA0, lagoB0, lagoAw, lagoBw, 2.5, waterRaso, tema.tinta, 0.5);
      quadSolo(ctx, lagoA0 + 6, lagoB0 + 6, lagoAw - 12, lagoBw - 12, 2.52, waterFundo);

      // Reflexo sutil do céu / lua / luzes
      quadSolo(ctx, lagoA0 + 4, lagoB0 + 4, 16, 4, 2.55, rgba(noite > 0.4 ? tema.ouro : tema.aguaBrilho, 0.26));

      // Ondulações contínuas
      for (let k = 0; k < 4; k++) {
        const waveOff = reduced ? 0 : ((quadro * 0.45 + k * 9) % (lagoAw - 14));
        quadSolo(ctx, lagoA0 + 4 + waveOff, lagoB0 + 5 + k * 8, 6, 1.1, 2.58, rgba(tema.aguaBrilho, 0.48));
      }

      // Carpas koi nadando em curvas suaves
      const coresKoi = ["#ff7e3a", "#fff6eb", "#ffd15c"];
      const evLago = evProg(tema.id === "savassi" ? "savassi-pampulha" : "dm-lago");
      for (let i = 0; i < 3; i++) {
        const ang = (reduced ? i * 2.1 : tempo * 0.0012 + i * 2.09);
        const ka = lagoA0 + lagoAw * 0.5 + Math.cos(ang) * (lagoAw * 0.28);
        const kb = lagoB0 + lagoBw * 0.5 + Math.sin(ang * 1.3) * (lagoBw * 0.24);
        const salto = evLago !== null ? Math.sin(evLago * Math.PI) * (i === 0 ? 7 : 4) : 0;
        const kp = proj(ka, kb, 2.65 + salto);
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(Math.round(kp.x - 2.5), Math.round(kp.y - 1.5), 5, 3);
        ctx.fillStyle = coresKoi[i];
        ctx.fillRect(Math.round(kp.x - 2), Math.round(kp.y - 1), 4, 2);
      }

      // Igrejinha da Pampulha reconhecível (abóbadas brancas + campanário lateral!) + pedalinho com esteira e reflexo em Savassi
      if (tema.id === "savassi") {
        const igA = lagoA0 + 12, igB = lagoB0 + 8;
        // Reflexo estilizado branco invertido na água
        const pr = proj(igA + 10, igB + 8, 2.56);
        ctx.fillStyle = rgba("#f5f3ea", 0.28);
        ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 4, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
        // Abóbadas parabólicas brancas
        const igBase = proj(igA + 6, igB, 2.6);
        poligono(ctx, [
          { x: igBase.x - 10, y: igBase.y + 2 },
          { x: igBase.x - 6, y: igBase.y - 10 },
          { x: igBase.x - 1, y: igBase.y - 4 },
          { x: igBase.x + 5, y: igBase.y - 13 },
          { x: igBase.x + 11, y: igBase.y + 2 },
        ], luz("#f7f4eb", "#b6bfd4"), tema.tinta, 0.7);
        // Painel azulejado azul-turquesa
        ctx.fillStyle = "#3f8fc4";
        ctx.fillRect(Math.round(igBase.x - 2), Math.round(igBase.y - 4), 7, 5);
        // Campanário fino lateral
        caixaIso(ctx, igA + 20, igB - 1, 3, 3, 2.5, 19, "#f7f4eb", "#e3ded2", "#b3afc0", tema.tinta, 0.55);

        // Barquinho / pedalinho com esteira (wake) e reflexo espelhado (inspirado em pixel-city-atlas/references/water.md)
        const barco = estadoBarcoPampulha(tempo, reduced);
        const wPts = barco.wake.map(w => ({
          ...w,
          wa: lagoA0 + w.a * lagoAw,
          wb: lagoB0 + w.b * lagoBw,
        }));
        // Esteira (wake) — espuma quebrada divergente alargando e esmaecendo atrás da popa
        for (let k = wPts.length - 1; k >= 0; k--) {
          const wk = wPts[k];
          const ant = k > 0 ? wPts[k - 1] : { wa: lagoA0 + barco.a * lagoAw, wb: lagoB0 + barco.b * lagoBw };
          const da = ant.wa - wk.wa, db = ant.wb - wk.wb;
          const len = Math.hypot(da, db) || 1;
          const na = -db / len, nb = da / len;
          const off = wk.largura * 0.6;
          const pEsq = proj(wk.wa + na * off, wk.wb + nb * off, 2.58);
          const pDir = proj(wk.wa - na * off, wk.wb - nb * off, 2.58);
          const alpha = (1 - wk.idade) * (reduced ? 0.34 : 0.72);
          ctx.fillStyle = rgba("#f5fdff", alpha);
          const tamEsp = k % 2 === 0 ? 2.4 : 1.7;
          ctx.fillRect(Math.round(pEsq.x - 1), Math.round(pEsq.y - 0.5), tamEsp, 1.5);
          ctx.fillRect(Math.round(pDir.x - 1), Math.round(pDir.y - 0.5), tamEsp, 1.5);
        }

        const ba = lagoA0 + barco.a * lagoAw;
        const bb = lagoB0 + barco.b * lagoBw;
        const bp = proj(ba, bb, 2.62);
        const ha = Math.cos(barco.heading), hb = Math.sin(barco.heading);
        const dirTela = proj(ha, hb, 0);
        const angTela = Math.atan2(dirTela.y, dirTela.x);
        const trem = reduced ? 0 : Math.sin(tempo * 0.008) * 0.9;

        // Reflexo espelhado do casco/toldo na linha d'água com leve tremulação horizontal
        ctx.save();
        ctx.translate(Math.round(bp.x + trem), Math.round(bp.y + 4.5));
        ctx.rotate(angTela * 0.22);
        ctx.fillStyle = rgba("#f7f4eb", 0.26);
        ctx.fillRect(-5, 0, 10, 2.5);
        ctx.fillStyle = rgba("#3f8fc4", 0.22);
        ctx.fillRect(-3, 2, 6, 1.8);
        ctx.restore();

        // Casco pixel-art + faixa azul-turquesa + toldo + ocupante orientado conforme heading
        ctx.save();
        ctx.translate(Math.round(bp.x), Math.round(bp.y));
        const flip = dirTela.x < 0 ? -1 : 1;
        ctx.scale(flip, 1);
        // Sombra de contato
        ctx.fillStyle = rgba("#0d2233", 0.4);
        ctx.fillRect(-5.5, 0.5, 11, 2);
        // Casco creme com proa afilada
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(-5, -2.5, 10, 3.5);
        ctx.fillRect(4.5, -2, 2, 2);
        ctx.fillStyle = "#fff7e6";
        ctx.fillRect(-4, -2, 8.5, 2.2);
        ctx.fillStyle = "#3f8fc4";
        ctx.fillRect(-4, -0.8, 8, 1);
        // Ocupante pixel-art
        ctx.fillStyle = "#e9556e";
        ctx.fillRect(-2, -5, 3, 3);
        ctx.fillStyle = "#f2b386";
        ctx.fillRect(-1.5, -7, 2.5, 2.2);
        // Toldo listrado leve do pedalinho
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(-4.5, -8.5, 6, 2);
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(-4, -8, 2.5, 1.2);
        ctx.fillStyle = "#fff7e6";
        ctx.fillRect(-1.5, -8, 2.5, 1.2);
        ctx.restore();
      }

      // Ondulações concêntricas elípticas quando clicado
      if (evLago !== null) {
        const cp = proj(lagoA0 + lagoAw * 0.5, lagoB0 + lagoBw * 0.5, 2.65);
        for (let r = 0; r < 2; r++) {
          const prog = limitar(evLago * 1.4 - r * 0.25);
          if (prog <= 0 || prog >= 1) continue;
          ctx.strokeStyle = rgba("#e6fbff", 1 - prog);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(cp.x, cp.y, 4 + prog * 24, 2 + prog * 12, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function desenharArvore(arv) {
      const { a, b, tam = 1, fase = 0 } = arv;
      const z0 = 2.2;
      const base = proj(a, b, z0);
      ctx.fillStyle = rgba("#111020", 0.32);
      ctx.beginPath(); ctx.ellipse(base.x + 2, base.y + 1, 7 * tam, 3.5 * tam, 0, 0, Math.PI * 2); ctx.fill();

      const trH = 9 * tam;
      caixaIso(ctx, a - 1.5, b - 1.5, 3, 3, z0, z0 + trH, "#8f5f42", "#6e4630", "#523222", tema.tinta, 0.6);

      const dx = vento(fase) * 0.8;
      const f0 = luz(tema.folhas[0], misturar(tema.folhas[0], "#14242c", 0.45));
      const f1 = luz(tema.folhas[1], misturar(tema.folhas[1], "#1c363e", 0.45));
      const f2 = luz(tema.folhas[2], misturar(tema.folhas[2], "#2a5458", 0.4));
      const f3 = neve ? neveCor : luz(tema.folhas[3], misturar(tema.folhas[3], "#4a807a", 0.35));

      caixaIso(ctx, a - 6.5 * tam + dx * 0.3, b - 6.5 * tam, 13 * tam, 13 * tam, z0 + trH - 2, z0 + trH + 4 * tam, f2, f1, f0, tema.tinta, 0.6);
      caixaIso(ctx, a - 4.8 * tam + dx * 0.6, b - 4.8 * tam, 9.6 * tam, 9.6 * tam, z0 + trH + 3 * tam, z0 + trH + 8.5 * tam, f3, f2, f1, tema.tinta, 0.55);
      if (fase % 2 === 0 && !neve) {
        const florPt = proj(a + 2 * tam + dx * 0.5, b + 3 * tam, z0 + trH + 5 * tam);
        ctx.fillStyle = tema.flor;
        ctx.fillRect(Math.round(florPt.x - 1), Math.round(florPt.y - 1), 2.5, 2.5);
        const florPt2 = proj(a - 3 * tam + dx * 0.4, b - 1 * tam, z0 + trH + 7 * tam);
        ctx.fillRect(Math.round(florPt2.x - 1), Math.round(florPt2.y - 1), 2, 2);
      }
    }

    function desenharPoste(poste) {
      const z0 = 2.2;
      const ptBase = proj(poste.a, poste.b, z0);
      const ptTopo = proj(poste.a, poste.b, z0 + 18);
      ctx.fillStyle = rgba("#0d0e1a", 0.32);
      ctx.beginPath(); ctx.ellipse(ptBase.x + 1, ptBase.y + 0.5, 3, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = tema.tinta; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(ptBase.x, ptBase.y); ctx.lineTo(ptTopo.x, ptTopo.y); ctx.stroke();
      ctx.strokeStyle = "#6c7388"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ptBase.x, ptBase.y); ctx.lineTo(ptTopo.x, ptTopo.y); ctx.stroke();
      const aceso = noite > 0.28 || fechado;
      ctx.fillStyle = aceso ? tema.luzPoste : "#d8d6df";
      ctx.fillRect(ptTopo.x - 2, ptTopo.y - 2, 4, 3);
      if (aceso) {
        ctx.fillStyle = rgba(tema.luzPoste, 0.14);
        ctx.beginPath(); ctx.arc(ptTopo.x, ptTopo.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(tema.luzPoste, 0.26);
        ctx.beginPath(); ctx.arc(ptTopo.x, ptTopo.y, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(tema.luzPoste, 0.16);
        ctx.beginPath(); ctx.ellipse(ptBase.x, ptBase.y + 1, 9, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // --- Desenho dos Landmarks Icônicos por Distrito ---
    function registrarLandmarkArea(lm, topoZ, raioMin = 24) {
      const zBase = lm.id === "shibuya-scramble" ? 0.2 : 2.2;
      const pBase = proj(lm.a, lm.b, zBase);
      const pTopo = proj(lm.a, lm.b, zBase + (lm.h || 20));
      const tBase = paraTela(pBase.x, pBase.y, cam, largura, altura);
      const tTopo = paraTela(pTopo.x, pTopo.y, cam, largura, altura);
      const wTela = Math.max(raioMin * 2, Math.abs(lm.w || 28) * cam.zoom * 1.1);
      const hTela = Math.max(raioMin * 2, Math.abs(tBase.y - tTopo.y) + 22);
      return {
        id: lm.id,
        nome: lm.nome,
        tipo: "landmark",
        cx: tBase.x,
        cy: (tBase.y + tTopo.y) * 0.5,
        x: tBase.x - wTela * 0.5,
        y: Math.min(tTopo.y, tBase.y) - 10,
        w: wTela,
        h: hTela,
        depth: lm.depth,
      };
    }

    function desenharLandmark(lm) {
      const z0 = 2.2;
      const ev = evProg(lm.id);

      if (lm.id === "dm-torre") {
        const a0 = lm.a - 9, b0 = lm.b - 9;
        // Base e torre esguia de tijolo/aço
        caixaIso(ctx, a0 - 3, b0 - 3, 24, 24, z0, z0 + 14, "#6f778d", "#8d6454", "#64443b", tema.tinta, 0.85);
        caixaIso(ctx, a0, b0, 18, 18, z0 + 14, z0 + 60, "#7f8da6", "#9f6c56", "#6c483d", tema.tinta, 0.85);
        caixaIso(ctx, a0 - 1.5, b0 - 1.5, 21, 21, z0 + 60, z0 + 65, "#4f5e78", "#5f708e", "#3d4a62", tema.tinta, 0.75);
        // Mostrador de relógio iluminado em creme/âmbar com ponteiros reais
        const rc = proj(a0 + 9, b0 + 18, z0 + 50);
        ctx.fillStyle = tema.tinta;
        ctx.beginPath(); ctx.arc(rc.x, rc.y, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = misturar("#fff4dc", "#ffc54d", noite > 0.3 ? 0.35 : 0.12);
        ctx.beginPath(); ctx.arc(rc.x, rc.y, 6, 0, Math.PI * 2); ctx.fill();
        const angHora = ((hora % 12) / 12) * Math.PI * 2 - Math.PI * 0.5;
        const min = (hora - Math.floor(hora)) * 60;
        const angMin = (min / 60) * Math.PI * 2 - Math.PI * 0.5;
        ctx.strokeStyle = tema.tinta; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(rc.x, rc.y); ctx.lineTo(rc.x + Math.cos(angHora) * 3.2, rc.y + Math.sin(angHora) * 3.2); ctx.stroke();
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(rc.x, rc.y); ctx.lineTo(rc.x + Math.cos(angMin) * 4.6, rc.y + Math.sin(angMin) * 4.6); ctx.stroke();
        // Farol âmbar pulsando no topo
        const ft = proj(lm.a, lm.b, z0 + 72);
        ctx.strokeStyle = tema.tinta; ctx.lineWidth = 2;
        const fBase = proj(lm.a, lm.b, z0 + 65);
        ctx.beginPath(); ctx.moveTo(fBase.x, fBase.y); ctx.lineTo(ft.x, ft.y); ctx.stroke();
        const pulso = reduced ? 0.75 : (0.55 + Math.sin(tempo * 0.004) * 0.45);
        ctx.fillStyle = rgba("#ffc54d", 0.25 * pulso);
        ctx.beginPath(); ctx.arc(ft.x, ft.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffdb78";
        ctx.beginPath(); ctx.arc(ft.x, ft.y, 3, 0, Math.PI * 2); ctx.fill();
        if (ev !== null) {
          ctx.strokeStyle = rgba("#ffc54d", 1 - ev);
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ft.x, ft.y, 5 + ev * 36, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (lm.id === "dm-cafe") {
        const a0 = lm.a - 11, b0 = lm.b - 9;
        caixaIso(ctx, a0, b0, 22, 18, z0, z0 + 18, "#8c6148", "#d9b994", "#a8835e", tema.tinta, 0.75);
        // Toldo listrado âmbar/creme
        for (let s = 0; s < 4; s++) {
          const fc = s % 2 === 0 ? "#ffc54d" : "#fff4dc";
          caixaIso(ctx, a0 + s * 5.5, b0 + 18, 5.5, 5, z0 + 10, z0 + 13, fc, fc, misturar(fc, tema.tinta, 0.25), tema.tinta, 0.45);
        }
        // Balcão quente iluminado
        quadSolo(ctx, a0 + 3, b0 + 18.2, 16, 1.8, z0 + 4.5, "#ffc54d");
        // Duas mesinhas externas com cadeirinhas
        for (const ma of [a0 + 3, a0 + 15]) {
          caixaIso(ctx, ma, b0 + 25, 5, 5, z0, z0 + 4.2, "#fff4dc", "#c9b394", "#9e886c", tema.tinta, 0.45);
          caixaIso(ctx, ma - 2.5, b0 + 26, 2, 2, z0, z0 + 2.5, "#8c5c3c", "#6c442c", "#4e301e", tema.tinta, 0.35);
          caixaIso(ctx, ma + 5.5, b0 + 26, 2, 2, z0, z0 + 2.5, "#8c5c3c", "#6c442c", "#4e301e", tema.tinta, 0.35);
        }
        // Vaporzinho de café subindo suavemente
        for (let k = 0; k < 3; k++) {
          const d = reduced ? k * 3 : ((tempo * 0.012 + k * 4.5) % 13);
          const vp = proj(a0 + 11, b0 + 19, z0 + 14 + d);
          ctx.fillStyle = rgba("#fff7e8", Math.max(0.1, 0.55 - d * 0.035));
          ctx.beginPath(); ctx.arc(vp.x + Math.sin(d * 0.5) * 1.4, vp.y, 1.8 + d * 0.1, 0, Math.PI * 2); ctx.fill();
        }
        if (ev !== null) {
          // Agente saindo com café fumegante e brilho quente
          const ap = proj(a0 + 11 + ev * 14, b0 + 24 + ev * 4, z0);
          ctx.fillStyle = rgba("#ffc54d", 0.35 * (1 - ev));
          ctx.beginPath(); ctx.arc(ap.x, ap.y - 6, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#e9556e"; ctx.fillRect(ap.x - 2, ap.y - 8, 4, 5);
          ctx.fillStyle = "#f2b386"; ctx.fillRect(ap.x - 2, ap.y - 12, 4, 4);
          ctx.fillStyle = "#fff4dc"; ctx.fillRect(ap.x + 3, ap.y - 7, 3, 3);
        }
      } else if (lm.id === "dm-estacao") {
        const a0 = lm.a - 14, b0 = lm.b - 5;
        // Abrigo iluminado com cobertura e banco
        caixaIso(ctx, a0, b0, 28, 10, z0 + 12, z0 + 14, "#4b607f", "#3a4d68", "#273549", tema.tinta, 0.65);
        caixaIso(ctx, a0 + 2, b0 + 1, 24, 2, z0, z0 + 12, "#8aa0bd", "#5c7494", "#3b4d68", tema.tinta, 0.5);
        // Banco
        caixaIso(ctx, a0 + 5, b0 + 4, 18, 4, z0, z0 + 4, "#c9925c", "#a37041", "#784f2b", tema.tinta, 0.5);
        // Placa 'DM'
        const pl = proj(a0 + 25, b0 + 6, z0 + 17);
        ctx.fillStyle = "#1d2236"; ctx.fillRect(pl.x - 7, pl.y - 4, 14, 8);
        ctx.strokeStyle = tema.ouro; ctx.lineWidth = 1; ctx.strokeRect(pl.x - 7, pl.y - 4, 14, 8);
        ctx.fillStyle = tema.ouro; ctx.font = "bold 6.5px Figtree, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("DM", pl.x, pl.y + 0.5);
        // Micro-ônibus / bonde DM com embarque & desembarque real (approach -> stop -> board -> depart)
        const bonde = estadoBondeDM(tempo, eventoAtivo);
        const busA = lm.a - 11 + bonde.a, busB = lm.b + bonde.b;
        const paradoOuEmbarque = bonde.fase === "parado" || bonde.fase === "embarque";
        // Sombra no asfalto
        quadSolo(ctx, busA + 1, busB + 1, 24, 9.5, 0.25, rgba("#0c0d1b", 0.42));
        // Cone de farol suave à frente à noite ou chuva
        if (noite > 0.28 || chuva) {
          poligono(ctx, [
            proj(busA + 24, busB + 1, 2.5), proj(busA + 42, busB - 2.5, 0.3),
            proj(busA + 42, busB + 11.5, 0.3), proj(busA + 24, busB + 8.5, 2.5),
          ], rgba("#fff3b0", 0.2));
        }
        // Carroceria creme/âmbar com faixa azul-petróleo DM
        caixaIso(ctx, busA, busB, 24, 9.5, 0.9, 11.5, "#fff4dc", "#ffc54d", "#d49428", tema.tinta, 0.78);
        caixaIso(ctx, busA + 2, busB + 0.8, 20, 7.9, 6.2, 9.6, "#385270", "#6da4c9", "#3c6180", tema.tinta, 0.45);
        // Faixa azul-petróleo na lateral
        const f1 = proj(busA + 1, busB + 9.55, 4.4), f2 = proj(busA + 23, busB + 9.55, 4.4);
        ctx.strokeStyle = "#2b425c"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(f1.x, f1.y); ctx.lineTo(f2.x, f2.y); ctx.stroke();
        // Unidade de teto / pantógrafo discreto
        caixaIso(ctx, busA + 7, busB + 2, 10, 5.5, 11.5, 13, "#e4ebf5", "#c2cde0", "#8e9bb0", tema.tinta, 0.45);
        // Porta lateral acesa em âmbar/creme quente quando aberta
        if (bonde.portaAberta) {
          const pPorta = [
            proj(busA + 13.5, busB + 9.6, 1.0),
            proj(busA + 20.5, busB + 9.6, 1.0),
            proj(busA + 20.5, busB + 9.6, 8.8),
            proj(busA + 13.5, busB + 9.6, 8.8),
          ];
          poligono(ctx, pPorta, "#ffe79e", tema.tinta, 0.75);
          // Vão quente interno / degrau luminoso
          const pVao = [
            proj(busA + 15.0, busB + 9.62, 1.6),
            proj(busA + 19.0, busB + 9.62, 1.6),
            proj(busA + 19.0, busB + 9.62, 7.6),
            proj(busA + 15.0, busB + 9.62, 7.6),
          ];
          poligono(ctx, pVao, "#fff8dc");
          // Luz âmbar projetada na calçada da estação e lateral da via
          quadSolo(ctx, busA + 12.5, busB - 5.5, 9, 5.5, 0.28, rgba("#ffc54d", 0.42));
          quadSolo(ctx, busA + 12.5, busB + 9.6, 9, 4.5, 0.28, rgba("#ffc54d", 0.32));
        }
        // Pisca-alerta âmbar durante parada/embarque
        if (paradoOuEmbarque && (reduced || quadro % 4 < 2)) {
          const sigF = proj(busA + 24, busB + 4.5, 3.8);
          const sigT = proj(busA, busB + 4.5, 3.8);
          ctx.fillStyle = "#ffae36";
          ctx.fillRect(sigF.x - 1.5, sigF.y - 1.5, 3, 3);
          ctx.fillRect(sigT.x - 1.5, sigT.y - 1.5, 3, 3);
        }
        // Passageiros pixel-art: desembarcando para a calçada e aguardando/embarcando pela porta aberta
        const desenharPassageiro = (pa, pb, corRoupa, corPele) => {
          const pp = proj(pa, pb, 2.2);
          ctx.fillStyle = rgba("#0d0e1a", 0.38); ctx.fillRect(pp.x - 2.5, pp.y - 0.5, 5, 1.5);
          ctx.fillStyle = tema.tinta; ctx.fillRect(pp.x - 2, pp.y - 7, 4, 6);
          ctx.fillStyle = corRoupa; ctx.fillRect(pp.x - 1.5, pp.y - 6, 3, 4);
          ctx.fillStyle = corPele; ctx.fillRect(pp.x - 1.5, pp.y - 9.5, 3, 3);
        };
        if (bonde.desembarcando) {
          const uDes = limitar(bonde.progresso / 0.68);
          const da = lm.a + 6 - uDes * 10;
          const db = lm.b + 10.5 - uDes * 4.5;
          desenharPassageiro(da, db, "#4fc4b4", "#e69c6d");
        }
        if (bonde.embarcando) {
          const uEmb = limitar((bonde.progresso - 0.32) / 0.68);
          const ea = a0 + 18 + (lm.a + 6 - (a0 + 18)) * uEmb;
          const eb = b0 + 7 + (lm.b + 11 - (b0 + 7)) * uEmb;
          if (uEmb < 0.94) desenharPassageiro(ea, eb, "#e9556e", "#f2b386");
        } else if (bonde.fase !== "embarque") {
          // Passageiro aguardando tranquilamente no abrigo
          desenharPassageiro(a0 + 18, b0 + 7, "#e9556e", "#f2b386");
        }
      } else if (lm.id === "savassi-coreto") {
        // Coreto octogonal clássico com cúpula
        const a0 = lm.a - 11, b0 = lm.b - 11;
        caixaIso(ctx, a0, b0, 22, 22, z0, z0 + 5, "#efe4cc", "#d1bfa2", "#9e8d76", tema.tinta, 0.65);
        // Colunas
        for (const [ca, cb] of [[a0 + 2, b0 + 2], [a0 + 18, b0 + 2], [a0 + 2, b0 + 18], [a0 + 18, b0 + 18]]) {
          caixaIso(ctx, ca, cb, 2, 2, z0 + 5, z0 + 17, "#fff7e6", "#f0e4cd", "#b8aa94", tema.tinta, 0.45);
        }
        // Cúpula
        const topo = proj(lm.a, lm.b, z0 + 29);
        const e1 = proj(a0 - 2, b0 + 24, z0 + 17);
        const e2 = proj(a0 + 24, b0 + 24, z0 + 17);
        const e3 = proj(a0 + 24, b0 - 2, z0 + 17);
        poligono(ctx, [e1, e2, topo], "#4e8a7e", tema.tinta, 0.7);
        poligono(ctx, [e2, e3, topo], "#2f6158", tema.tinta, 0.7);

        // Palmeira Imperial alta de tronco anelado
        const pA = lm.a - 19, pB = lm.b - 10;
        caixaIso(ctx, pA, pB, 3, 3, z0, z0 + 36, "#c7b9a5", "#a89882", "#7d705e", tema.tinta, 0.55);
        const cp = proj(pA + 1.5, pB + 1.5, z0 + 36);
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2 + (reduced ? 0 : Math.sin(tempo * 0.002 + f) * 0.08);
          ctx.strokeStyle = f % 2 === 0 ? "#2f8545" : "#4ea352";
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(cp.x, cp.y); ctx.lineTo(cp.x + Math.cos(ang) * 12, cp.y + Math.sin(ang) * 6 + 3); ctx.stroke();
        }
        // Ipês amarelo e rosado
        for (const [ia, ib, cor] of [[lm.a + 18, lm.b - 12, "#ffd166"], [lm.a - 18, lm.b + 16, "#f29ec4"]]) {
          caixaIso(ctx, ia, ib, 2.5, 2.5, z0, z0 + 11, "#7a5138", "#613e2a", "#472c1d", tema.tinta, 0.5);
          caixaIso(ctx, ia - 5, ib - 5, 12.5, 12.5, z0 + 9, z0 + 18, cor, misturar(cor, "#c98560", 0.25), misturar(cor, tema.tinta, 0.2), tema.tinta, 0.55);
        }
        // Pétalas caindo suavemente quando !reducedMotion
        if (!reduced) {
          const qtdPet = ev !== null ? 18 : 6;
          for (let i = 0; i < qtdPet; i++) {
            const p = ((tempo * 0.0005 + i * 0.19) % 1);
            const pa = lm.a - 18 + (i % 6) * 7 + Math.sin(p * 6 + i) * 3;
            const pb = lm.b - 10 + (i % 5) * 6;
            const pp = proj(pa, pb, z0 + 22 - p * 20);
            ctx.fillStyle = i % 2 === 0 ? "#ffd166" : "#f29ec4";
            ctx.fillRect(pp.x, pp.y, 2, 2);
          }
        }
        // 3 borboletas / passarinhos delicados voando suavemente ao redor dos Ipês e do Coreto
        const coresAsa = ["#ffd166", "#f29ec4", "#fff7e6"];
        for (let b = 0; b < 3; b++) {
          if (reduced) {
            // Pousados calmamente nas copas dos Ipês em reducedMotion
            const pa = b === 0 ? lm.a + 22 : b === 1 ? lm.a - 14 : lm.a;
            const pb = b === 0 ? lm.b - 10 : b === 1 ? lm.b + 17 : lm.b - 6;
            const bp = proj(pa, pb, z0 + (b === 2 ? 24 : 18.5));
            ctx.fillStyle = coresAsa[b];
            ctx.fillRect(Math.round(bp.x - 1), Math.round(bp.y - 1), 2, 2);
          } else {
            const ang = tempo * (0.001 + b * 0.00022) + b * 2.1;
            const pa = lm.a + Math.cos(ang) * (15 + b * 4.5);
            const pb = lm.b + Math.sin(ang * 1.15) * (13 + b * 3.5);
            const pz = z0 + 18 + Math.sin(ang * 2.1) * 4 + b * 2.5;
            const bp = proj(pa, pb, pz);
            const bater = Math.sin(tempo * 0.014 + b * 1.7) > 0 ? 1.8 : 0.6;
            ctx.strokeStyle = coresAsa[b];
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(bp.x - 2.6, bp.y - bater);
            ctx.lineTo(bp.x, bp.y);
            ctx.lineTo(bp.x + 2.6, bp.y - bater);
            ctx.stroke();
          }
        }
        // Revoada de passarinhos no clique
        if (ev !== null) {
          for (let b = 0; b < 5; b++) {
            const bp = proj(lm.a - 4 + b * 5 + ev * 26, lm.b - ev * 12, z0 + 28 + ev * 24 + b * 2);
            ctx.strokeStyle = "#fff7e6"; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(bp.x - 3, bp.y); ctx.lineTo(bp.x, bp.y - 2); ctx.lineTo(bp.x + 3, bp.y); ctx.stroke();
          }
        }
      } else if (lm.id === "savassi-paodequeijo") {
        const a0 = lm.a - 9, b0 = lm.b - 8;
        caixaIso(ctx, a0, b0, 18, 16, z0, z0 + 13, "#d97856", "#fae0b4", "#c9a87c", tema.tinta, 0.7);
        for (let s = 0; s < 4; s++) {
          const fc = s % 2 === 0 ? "#cc6547" : "#fff7e6";
          caixaIso(ctx, a0 + s * 4.5, b0 + 16, 4.5, 4, z0 + 9, z0 + 11.5, fc, fc, misturar(fc, tema.tinta, 0.25), tema.tinta, 0.4);
        }
        // Cestinha dourada de pão de queijo
        const cs = proj(a0 + 9, b0 + 16.5, z0 + 5.5);
        ctx.fillStyle = "#f5b83d"; ctx.fillRect(cs.x - 4, cs.y - 2, 8, 4);
        for (let k = 0; k < 3; k++) {
          const d = reduced ? k * 3 : ((tempo * 0.011 + k * 4) % 12);
          const vp = proj(a0 + 9, b0 + 17, z0 + 8 + d);
          ctx.fillStyle = rgba("#fff7e6", Math.max(0.1, 0.52 - d * 0.04));
          ctx.beginPath(); ctx.arc(vp.x, vp.y, 1.6 + d * 0.1, 0, Math.PI * 2); ctx.fill();
        }
        if (ev !== null) {
          const ap = proj(a0 + 9 + ev * 12, b0 + 21, z0);
          ctx.fillStyle = rgba("#ffd166", 0.45 * (1 - ev));
          ctx.beginPath(); ctx.arc(ap.x, ap.y - 5, 8, 0, Math.PI * 2); ctx.fill();
        }
      } else if (lm.id === "shibuya-hachiko") {
        // Estação coberta + telão calmo + pedestal do Hachikō
        const a0 = lm.a - 20, b0 = lm.b - 14;
        caixaIso(ctx, a0, b0, 40, 20, z0, z0 + 20, "#3b4766", "#5c6c91", "#333f5c", tema.tinta, 0.8);
        // Telão pixel-art em perspectiva isométrica 2:1 real exibindo TELEMETRIA REAL da empresa (ZERO flash WCAG!)
        const tA0 = a0 + 2.5, tW = 35, tZ0 = z0 + 4.5, tZ1 = z0 + 18.5, tH = tZ1 - tZ0;
        const telaPts = [
          proj(tA0, b0 + 20.1, tZ0),
          proj(tA0 + tW, b0 + 20.1, tZ0),
          proj(tA0 + tW, b0 + 20.1, tZ1),
          proj(tA0, b0 + 20.1, tZ1),
        ];
        const paletaTela = ["#4fe3e3", "#f276b8", "#ffc54d"];
        const idx = reduced ? 0 : Math.floor(tempo / 4500) % paletaTela.length;
        const mixT = reduced ? 0 : (tempo % 4500) / 4500;
        const corBordaTela = misturar(paletaTela[idx], paletaTela[(idx + 1) % paletaTela.length], mixT);
        poligono(ctx, telaPts, "#0e1528", corBordaTela, 1.15);

        // Texto e brilho interno projetados na face isométrica (+a => (1, 0.5), +y tela => (0, 1))
        const oTela = proj(tA0, b0 + 20.15, tZ1);
        ctx.save();
        ctx.translate(oTela.x, oTela.y);
        if (typeof ctx.transform === "function") ctx.transform(1, 0.5, 0, 1, 0, 0);
        ctx.fillStyle = rgba(corBordaTela, 0.14);
        ctx.fillRect(1.5, 1.5, tW - 3, tH - 3);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 4.4px monospace";
        ctx.fillStyle = "#f2f5ff";
        ctx.fillText(telemetria.linha1, tW * 0.5, tH * 0.34, tW - 3.5);
        ctx.fillStyle = telemetria.pendencias > 0 ? "#ffc54d" : "#5ce6a5";
        ctx.fillText(telemetria.linha2, tW * 0.5, tH * 0.72, tW - 3.5);
        ctx.restore();

        // Pedestal e estátua pixel-art do Hachikō posicionados à frente/direita para nunca cobrir o telão
        const ha = lm.a + 12, hb = lm.b + 24;
        caixaIso(ctx, ha - 5, hb - 5, 10, 10, z0, z0 + 6, "#b6bccb", "#969eb0", "#697182", tema.tinta, 0.65);
        const hp = proj(ha, hb, z0 + 6);
        // Silhueta reconhecível (cachorro sentado, orelhas pontudas, rabinho enrolado)
        ctx.fillStyle = "#b89f7d";
        ctx.fillRect(hp.x - 3, hp.y - 6, 6, 6);
        ctx.fillRect(hp.x - 2.5, hp.y - 10, 5, 4);
        ctx.fillRect(hp.x - 3, hp.y - 12, 2, 2); // orelha esq
        ctx.fillRect(hp.x + 1, hp.y - 12, 2, 2); // orelha dir
        ctx.fillRect(hp.x - 5, hp.y - 5, 2, 3);   // rabo enrolado
        if (ev !== null) {
          // Brilho sutil de foto + corações sobre o Hachikō
          ctx.fillStyle = rgba("#fff8dc", 0.55 * (1 - ev));
          ctx.beginPath(); ctx.arc(hp.x, hp.y - 8, 12 * (1 - ev * 0.5), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ff6b9d";
          ctx.font = "bold 9px Figtree, monospace";
          ctx.textAlign = "center";
          ctx.fillText("♥", hp.x, hp.y - 16 - ev * 10);
        }
      } else if (lm.id === "shibuya-konbini") {
        const a0 = lm.a - 16, b0 = lm.b - 12;
        caixaIso(ctx, a0, b0, 32, 24, z0, z0 + 20, "#d3d9e6", "#f2f5ff", "#a2aec4", tema.tinta, 0.8);
        // Fachada envidraçada iluminada
        const gPts = [proj(a0 + 3, b0 + 24, z0 + 1), proj(a0 + 29, b0 + 24, z0 + 1), proj(a0 + 29, b0 + 24, z0 + 12), proj(a0 + 3, b0 + 24, z0 + 12)];
        poligono(ctx, gPts, "#fff2cf", tema.tinta, 0.6);
        // Faixa tripla clássica (verde / laranja / azul suave)
        const faixas = ["#49b885", "#f29d4b", "#5c9ce6"];
        for (let fi = 0; fi < 3; fi++) {
          const zf = z0 + 13 + fi * 2.1;
          const p1 = proj(a0, b0 + 24.2, zf), p2 = proj(a0 + 32, b0 + 24.2, zf);
          ctx.strokeStyle = faixas[fi]; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
        // Porta automática abrindo no clique + cliente com sacolinha
        if (ev !== null) {
          const dp = proj(a0 + 16, b0 + 24.5, z0 + 2);
          ctx.fillStyle = "#ffe596"; ctx.fillRect(dp.x - 5, dp.y - 8, 10, 9);
          const cp = proj(a0 + 16, b0 + 26 + ev * 12, z0);
          ctx.fillStyle = "#4fe3e3"; ctx.fillRect(cp.x - 2, cp.y - 7, 4, 5);
          ctx.fillStyle = "#fff4dc"; ctx.fillRect(cp.x + 2, cp.y - 4, 3, 3);
        }
      } else if (lm.id === "shibuya-scramble" && lm.cz) {
        // Semáforos nas quinas do cruzamento scramble
        const cz = lm.cz;
        const corners = [
          { a: cz.a0 - 2, b: cz.b0 - 2 },
          { a: cz.a1 + 2, b: cz.b1 + 2 },
        ];
        const corLuz = semaf?.fase === "pedestres" ? "#5ce6a5" : semaf?.fase === "transicao" ? "#ffc54d" : "#ff6157";
        for (const c of corners) {
          const bPt = proj(c.a, c.b, 2.2);
          const tPt = proj(c.a, c.b, 14);
          ctx.strokeStyle = tema.tinta; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(bPt.x, bPt.y); ctx.lineTo(tPt.x, tPt.y); ctx.stroke();
          ctx.fillStyle = corLuz;
          ctx.fillRect(tPt.x - 2, tPt.y - 2, 4, 4);
        }
      }
      return registrarLandmarkArea(lm, lm.h);
    }

    function desenharJanelaIso(face, a0, b0, aw, bw, u, z, w, h, acesa, corVidro, corReflexo, corLuz) {
      let pts;
      if (face === "esq") {
        const b = b0 + bw;
        pts = [proj(a0 + u, b, z), proj(a0 + u + w, b, z), proj(a0 + u + w, b, z + h), proj(a0 + u, b, z + h)];
      } else {
        const a = a0 + aw;
        pts = [proj(a, b0 + u, z), proj(a, b0 + u + w, z), proj(a, b0 + u + w, z + h), proj(a, b0 + u, z + h)];
      }
      poligono(ctx, pts, acesa ? corLuz : corVidro, tema.tinta, 0.45);
      if (!acesa) {
        const pMid = { x: (pts[0].x + pts[3].x) * 0.5, y: (pts[0].y + pts[3].y) * 0.5 };
        ctx.strokeStyle = rgba(corReflexo, 0.65); ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(pMid.x, pMid.y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
      } else {
        const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
        const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;
        ctx.fillStyle = rgba("#fff4dc", 0.55);
        ctx.fillRect(cx - 1, cy - 1, 2, 1.5);
      }
    }

    function desenharPlaca(x, y, textoBruto, cor, atual) {
      const letras = Array.from(String(textoBruto || "").trim().toUpperCase()).slice(0, 18);
      ctx.font = "bold 7.5px Figtree, Silkscreen, monospace";
      let txt = letras.join("");
      const maxW = 58;
      while (letras.length > 3 && ctx.measureText(txt).width > maxW) {
        letras.pop();
        txt = letras.join("") + "…";
      }
      const tw = Math.max(26, Math.ceil(ctx.measureText(txt).width) + 10);
      const th = 12;
      const rx = Math.round(x - tw * 0.5);
      const ry = Math.round(y - th * 0.5);
      ctx.fillStyle = rgba("#0e0e18", 0.9);
      ctx.fillRect(rx, ry, tw, th);
      ctx.strokeStyle = atual ? tema.ouro : cor;
      ctx.lineWidth = atual ? 1.5 : 1;
      ctx.strokeRect(rx, ry, tw, th);
      ctx.fillStyle = atual ? "#ffdf78" : "#fff4dc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, Math.round(x), Math.round(y + 0.5));
    }

    function desenharSelo(x, y, simbolo, corFundo) {
      const sz = 12;
      const rx = Math.round(x - sz * 0.5);
      const ry = Math.round(y - sz * 0.5);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(rx - 1, ry - 1, sz + 2, sz + 2);
      ctx.fillStyle = corFundo;
      ctx.fillRect(rx, ry, sz, sz);
      ctx.fillStyle = "#fff4dc";
      ctx.fillRect(rx, ry, sz, 1);
      ctx.fillStyle = tema.tinta;
      ctx.font = "bold 9px Figtree, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(simbolo, Math.round(x), Math.round(y + 0.5));
    }

    function desenharPredio(lote) {
      const { predio: p, estilo, a0, b0, aw, bw, h } = lote;
      const z0 = 2.2;
      const n = semente(p.id);
      const cor = hex(p.cor);
      const atual = p.id === dados.atual;

      const pal = estilo === "torre" ? tema.torrePal : estilo === "jardim" ? tema.jardimPal : tema.oficinaPal;
      const baseParede = misturar(pal[n % pal.length], cor, 0.25);
      const corTopo = neve
        ? misturar(luz(misturar(baseParede, "#fff4dc", 0.45), misturar(baseParede, "#4f597d", 0.4)), neveCor, 0.5)
        : luz(misturar(baseParede, "#fff4dc", 0.36), misturar(baseParede, "#343b5e", 0.45));
      const corEsq = luz(baseParede, misturar(baseParede, "#262845", 0.52));
      const corDir = misturar(corEsq, tema.tinta, 0.36);

      const corVidro = luz("#385d7c", "#1e2440");
      const corReflexo = luz("#a6dcf0", "#6c7ea8");
      const corLuzJanela = misturar("#ffc54d", "#fff4dc", 0.28);

      const equipeSize = p.equipe ? (p.equipe.size ?? p.equipe.length ?? 0) : 0;
      const atividade = (p.ativas || 0) + (p.trabalhos || 0) + ((p.membros && p.membros.length) || 0) + equipeSize;
      const probAcesa = limitar(0.08 + atividade * 0.14 + noite * 0.35, 0, 0.95);
      const janelaAcesa = idx => (((n + idx * 17) % 100) / 100) < probAcesa;

      quadSolo(ctx, a0 + 5, b0 + 3, aw + 3, bw + 4, z0 + 0.05, rgba("#0c0d1b", 0.35));
      if (atual) quadSolo(ctx, a0 - 3, b0 - 3, aw + 6, bw + 6, z0 + 0.12, rgba(tema.ouro, 0.28), tema.ouro, 1.4);

      caixaIso(ctx, a0, b0, aw, bw, z0, z0 + h, corTopo, corEsq, corDir, tema.tinta, 0.95);

      const pLarg = 10, pAlt = 11;
      const pA = a0 + (aw - pLarg) * 0.5;
      poligono(ctx, [
        proj(pA, b0 + bw, z0),
        proj(pA + pLarg, b0 + bw, z0),
        proj(pA + pLarg, b0 + bw, z0 + pAlt),
        proj(pA, b0 + bw, z0 + pAlt),
      ], "#2a2030", tema.tinta, 0.7);
      poligono(ctx, [
        proj(pA + 1.5, b0 + bw, z0 + 1),
        proj(pA + pLarg - 1.5, b0 + bw, z0 + 1),
        proj(pA + pLarg - 1.5, b0 + bw, z0 + pAlt - 2),
        proj(pA + 1.5, b0 + bw, z0 + pAlt - 2),
      ], (noite > 0.3 || atividade > 0) ? "#ffc54d" : "#78a4bd", tema.tinta, 0.4);

      if (estilo === "oficina") {
        caixaIso(ctx, pA - 4, b0 + bw, pLarg + 8, 4, z0 + pAlt, z0 + pAlt + 2.5, cor, misturar(cor, tema.creme, 0.2), misturar(cor, tema.tinta, 0.3), tema.tinta, 0.6);
        const andares = Math.max(1, piso((h - 14) / 11));
        for (let a = 0; a < andares; a++) {
          const jz = z0 + 14 + a * 11;
          if (jz + 7 > z0 + h - 2) break;
          for (let j = 0; j < 2; j++) {
            desenharJanelaIso("esq", a0, b0, aw, bw, 5 + j * 21, jz, 15, 7, janelaAcesa(a * 5 + j), corVidro, corReflexo, corLuzJanela);
            desenharJanelaIso("dir", a0, b0, aw, bw, 5 + j * 21, jz, 15, 7, janelaAcesa(a * 5 + j + 2), corVidro, corReflexo, corLuzJanela);
          }
        }
        for (let k = 0; k < 2; k++) {
          const sa = a0 + 3 + k * ((aw - 6) * 0.5);
          const sw = (aw - 8) * 0.5;
          const p1 = proj(sa, b0 + 3, z0 + h), p2 = proj(sa + sw, b0 + 3, z0 + h);
          const p3 = proj(sa + sw, b0 + bw - 3, z0 + h), p4 = proj(sa, b0 + bw - 3, z0 + h);
          const p5 = proj(sa, b0 + 3, z0 + h + 7), p6 = proj(sa, b0 + bw - 3, z0 + h + 7);
          poligono(ctx, [p1, p2, p3, p4], corTopo, tema.tinta, 0.5);
          poligono(ctx, [p1, p4, p6, p5], corReflexo, tema.tinta, 0.6);
          poligono(ctx, [p4, p3, p6], corEsq, tema.tinta, 0.6);
        }
        if (n % 2 === 0 || atividade > 0) {
          const chA = a0 + aw - 12, chB = b0 + 6;
          caixaIso(ctx, chA, chB, 6, 6, z0 + h, z0 + h + 13, "#6d6776", "#8c7f8c", "#524c5c", tema.tinta, 0.7);
          if (atividade > 0) {
            for (let k = 0; k < 3; k++) {
              const drift = reduced ? k * 3.5 : ((quadro * 0.5 + k * 4.5) % 14);
              const fp = proj(chA + 3 + drift * 0.3, chB + 3, z0 + h + 15 + drift);
              ctx.fillStyle = rgba("#efe8df", Math.max(0.15, 0.55 - drift * 0.03));
              ctx.beginPath(); ctx.arc(fp.x, fp.y, 2.2 + drift * 0.16, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else {
          const tx = a0 + 6, ty = b0 + 6;
          caixaIso(ctx, tx, ty, 10, 10, z0 + h + 5, z0 + h + 13, misturar(cor, tema.creme, 0.4), cor, misturar(cor, tema.tinta, 0.35), tema.tinta, 0.65);
        }
      } else if (estilo === "torre") {
        const faixas = Math.max(2, piso((h - 14) / 8));
        for (let f = 0; f < faixas; f++) {
          const jz = z0 + 13 + f * 8;
          if (jz + 5 > z0 + h - 2) break;
          desenharJanelaIso("esq", a0, b0, aw, bw, 3, jz, aw - 6, 4.5, janelaAcesa(f * 3 + 1), corVidro, corReflexo, corLuzJanela);
          desenharJanelaIso("dir", a0, b0, aw, bw, 3, jz, bw - 6, 4.5, janelaAcesa(f * 3 + 2), corVidro, corReflexo, corLuzJanela);
        }
        const sAw = aw * 0.66, sBw = bw * 0.66;
        const sA0 = a0 + (aw - sAw) * 0.5, sB0 = b0 + (bw - sBw) * 0.5;
        const sH = 14;
        caixaIso(ctx, sA0, sB0, sAw, sBw, z0 + h, z0 + h + sH, corTopo, corEsq, corDir, tema.tinta, 0.85);
        desenharJanelaIso("esq", sA0, sB0, sAw, sBw, 3, z0 + h + 4, sAw - 6, 5, janelaAcesa(99), corVidro, corReflexo, corLuzJanela);
        desenharJanelaIso("dir", sA0, sB0, sAw, sBw, 3, z0 + h + 4, sBw - 6, 5, janelaAcesa(98), corVidro, corReflexo, corLuzJanela);
        if (tema.neon) {
          const nc = tema.neon[n % tema.neon.length];
          const p1 = proj(a0 + 2, b0 + bw, z0 + h - 1), p2 = proj(a0 + aw, b0 + bw, z0 + h - 1), p3 = proj(a0 + aw, b0 + 2, z0 + h - 1);
          ctx.strokeStyle = nc; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.stroke();
        }
        const antB = proj(lote.cx, lote.cy, z0 + h + sH);
        const antT = proj(lote.cx, lote.cy, z0 + h + sH + 15);
        ctx.strokeStyle = tema.tinta; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(antB.x, antB.y); ctx.lineTo(antT.x, antT.y); ctx.stroke();
        ctx.strokeStyle = "#cbd5e6"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(antB.x, antB.y); ctx.lineTo(antT.x, antT.y); ctx.stroke();
        const pisca = reduced ? true : (quadro % 10 < 5);
        ctx.fillStyle = pisca ? "#ff5c6c" : "#80283c";
        ctx.fillRect(antT.x - 2, antT.y - 2, 4, 3);
      } else {
        const tA = pA - 5;
        for (let s = 0; s < 4; s++) {
          const faixaCor = s % 2 === 0 ? tema.creme : cor;
          caixaIso(ctx, tA + s * 5, b0 + bw, 5, 4.5, z0 + pAlt, z0 + pAlt + 2.5, faixaCor, faixaCor, misturar(faixaCor, tema.tinta, 0.25), tema.tinta, 0.45);
        }
        const andares = Math.max(1, piso((h - 13) / 11));
        for (let a = 0; a < andares; a++) {
          const jz = z0 + 13 + a * 11;
          if (jz + 7 > z0 + h - 2) break;
          for (let j = 0; j < 2; j++) {
            const u = 6 + j * 20;
            desenharJanelaIso("esq", a0, b0, aw, bw, u, jz, 12, 6.5, janelaAcesa(a * 4 + j), corVidro, corReflexo, corLuzJanela);
            caixaIso(ctx, a0 + u - 1, b0 + bw, 14, 2.2, jz - 2, jz, tema.folhas[2], tema.folhas[1], tema.folhas[0], tema.tinta, 0.45);
            desenharJanelaIso("dir", a0, b0, aw, bw, u, jz, 12, 6.5, janelaAcesa(a * 4 + j + 2), corVidro, corReflexo, corLuzJanela);
          }
        }
        const fTop = neve ? neveCor : tema.folhas[2];
        const fMid = tema.folhas[1];
        caixaIso(ctx, a0 + 4, b0 + 4, aw - 8, bw - 8, z0 + h, z0 + h + 2.5, tema.meioFioTopo, "#c9b394", "#9e886c", tema.tinta, 0.55);
        caixaIso(ctx, a0 + 7, b0 + 7, 13, 13, z0 + h + 2, z0 + h + 8.5, fTop, fMid, tema.folhas[0], tema.tinta, 0.55);
        caixaIso(ctx, a0 + aw - 19, b0 + 10, 11, 11, z0 + h + 2, z0 + h + 7, tema.folhas[3], fTop, fMid, tema.tinta, 0.5);
      }

      const topoZ = z0 + h + (estilo === "torre" ? 28 : estilo === "oficina" ? 16 : 12);
      const ptTopo = proj(lote.cx, lote.cy, topoZ);
      if (atual) {
        const bob = reduced ? 0 : (quadro % 8 < 4 ? 0 : -2.5);
        const sy = ptTopo.y - 18 + bob;
        poligono(ctx, [{ x: ptTopo.x - 6, y: sy - 6 }, { x: ptTopo.x + 6, y: sy - 6 }, { x: ptTopo.x, y: sy + 1 }], tema.ouro, tema.tinta, 1.2);
      }
      const temMissaoAtiva = (p.ativas || 0) > 0 || (p.trabalhos || 0) > 0;
      const emReuniao = (Array.isArray(p.membros) ? p.membros.length : (Number(p.membros) || 0)) >= 2
        || (p.equipe && (p.equipe.size ?? p.equipe.length ?? 0) >= 2)
        || Boolean(p.reuniao);
      if (temMissaoAtiva) {
        const fasePulso = reduced ? 0.6 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tempo * 0.0022 + n)));
        const pPortaPulso = proj(a0 + aw * 0.5, b0 + bw + 1.5, z0 + 0.25);
        ctx.strokeStyle = rgba(p.bloqueios > 0 ? "#e0a84a" : "#66e6bf", 0.28 + 0.34 * fasePulso);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(pPortaPulso.x, pPortaPulso.y, 7 + fasePulso * 2.5, 3.2 + fasePulso * 1.1, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (emReuniao) {
        // Mini-indicador discreto de reunião (canto oposto ao selo !/?/✓ para nunca sobrepor!)
        const rx = Math.round(ptTopo.x - 18), ry = Math.round(ptTopo.y - 4);
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(rx - 8, ry - 4.5, 16, 9);
        ctx.fillStyle = "#1d2236";
        ctx.fillRect(rx - 7, ry - 3.5, 14, 7);
        const faseDot = reduced ? 0 : Math.floor(tempo / 520) % 3;
        for (let di = 0; di < 3; di++) {
          ctx.fillStyle = di === faseDot ? "#ffc54d" : "#66e6bf";
          ctx.fillRect(rx - 4.5 + di * 3.8, ry - 1, 2, 2);
        }
      }
      if (p.bloqueios > 0) desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "!", "#e0a84a");
      else if (p.esperas > 0) desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "?", "#ffdd86");
      else if (p.ativas > 0 || p.trabalhos > 0) desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "✓", "#5fc48a");

      const hullWorld = [
        proj(a0, b0, z0 + h), proj(a0 + aw, b0, z0 + h),
        proj(a0 + aw, b0, z0), proj(a0 + aw, b0 + bw, z0),
        proj(a0, b0 + bw, z0), proj(a0, b0 + bw, z0 + h),
      ];
      const poly = hullWorld.map(pt => paraTela(pt.x, pt.y, cam, largura, altura));
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const pt of poly) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
      const topoTela = paraTela(ptTopo.x, ptTopo.y - (atual ? 22 : 10), cam, largura, altura);
      if (topoTela.y < minY) minY = topoTela.y;

      return {
        id: p.id, nome: p.nome || p.id, cor, atual, depth: lote.depth,
        placaPos: proj(lote.cx, b0 + bw + 5, z0 + 1),
        area: {
          id: p.id, x: Math.round(minX), y: Math.round(minY),
          w: Math.max(1, Math.round(maxX - minX)), h: Math.max(1, Math.round(maxY - minY)),
          depth: lote.depth, poly,
        },
      };
    }

    // --- Pedestres pixel-art (+ onda diagonal em X no Scramble de Shibuya) ---
    function gerarPedestres() {
      const lista = [];
      const lotesMap = new Map(layout.lotes.map(l => [l.id, l]));
      const pessoasTotal = Math.max(4, Math.min(18, layout.lotes.length * 2 + 2));

      for (let i = 0; i < pessoasTotal; i++) {
        const conn = conexoes[i] || rotas[i];
        let a, b, dir = 1;
        if (conn && lotesMap.has(conn.de) && lotesMap.has(conn.para)) {
          const de = lotesMap.get(conn.de), para = lotesMap.get(conn.para);
          const u = reduced ? (0.25 + (i % 3) * 0.25) : ((quadro * 0.012 + i * 0.31) % 1);
          const ida = ((i + (reduced ? 0 : piso(quadro / 84))) % 2) === 0;
          const f = ida ? u : 1 - u;
          a = de.porta.a + (para.porta.a - de.porta.a) * f;
          b = de.porta.b + (para.porta.b - de.porta.b) * f;
          dir = Math.sign(para.porta.a - de.porta.a) * (ida ? 1 : -1) || 1;
        } else {
          const emA = i % 2 === 0;
          if (emA) {
            const rua = layout.ruasA[i % layout.ruasA.length];
            const dist = layout.maxA - 16;
            const u = reduced ? ((i * 37) % Math.max(1, dist)) : ciclo(i * 41 + quadro * (i % 4 < 2 ? 0.8 : -0.8), dist);
            a = 8 + u;
            b = rua.b1 < layout.maxB ? rua.b1 + 3 : rua.b0 - 3;
            dir = i % 4 < 2 ? 1 : -1;
          } else {
            const rua = layout.ruasB[i % layout.ruasB.length];
            const dist = layout.maxB - 16;
            const u = reduced ? ((i * 43) % Math.max(1, dist)) : ciclo(i * 37 + quadro * (i % 4 < 2 ? 0.8 : -0.8), dist);
            a = rua.a1 < layout.maxA ? rua.a1 + 3 : rua.a0 - 3;
            b = 8 + u;
            dir = i % 4 < 2 ? 1 : -1;
          }
        }
        lista.push({ id: `ped:${i}`, tipo: "pedestre", nome: `Cidadão #${i + 1}`, a, b, i, dir, depth: a + b + 0.5 });
      }

      // Onda sincronizada atravessando as faixas diagonais em X no Scramble de Shibuya
      if (tema.id === "shibuya" && lmScrambleCz) {
        const cz = lmScrambleCz;
        const pWave = semaf?.verdePedestre ? semaf.progresso : 0;
        for (let k = 0; k < 6; k++) {
          const diag = k % 2 === 0;
          const inv = k >= 3;
          const frac = semaf?.verdePedestre
            ? (inv ? 1 - pWave : pWave)
            : (inv ? 0.96 : 0.04); // aguardando nas esquinas durante fase veículos/transição
          const a = cz.a0 + (diag ? frac : frac) * layout.ROAD;
          const b = cz.b0 + (diag ? frac : 1 - frac) * layout.ROAD;
          const off = (k % 3 - 1) * 3;
          lista.push({ id: `ped-scr:${k}`, tipo: "pedestre", nome: `Pedestre Shibuya #${k + 1}`, a: a + off * 0.6, b: b - off * 0.6, i: k + 2, dir: inv ? -1 : 1, depth: a + b + 0.7 });
        }
      }
      return lista;
    }

    // --- Pilar 2: Mensageiros temáticos carregando pastinha/pacote pelas calçadas ortogonais ---
    function gerarMensageiros() {
      const lista = [];
      const lotesMap = new Map(layout.lotes.map(l => [l.id, l]));
      const pares = [];
      for (const c of conexoes) {
        if (c && c.de !== c.para && lotesMap.has(c.de) && lotesMap.has(c.para)) {
          pares.push({ de: c.de, para: c.para, bloqueada: Boolean(c.bloqueada) });
        }
      }
      if (!pares.length && layout.lotes.length >= 2) {
        const ativos = layout.lotes.filter(l => (l.predio.ativas || 0) > 0 || (l.predio.trabalhos || 0) > 0);
        const fonte = ativos.length >= 2 ? ativos : layout.lotes;
        for (let i = 0; i < Math.min(3, fonte.length - 1); i++) {
          pares.push({ de: fonte[i].id, para: fonte[(i + 1) % fonte.length].id, bloqueada: false });
        }
      }
      for (let i = 0; i < Math.min(4, pares.length); i++) {
        const par = pares[i];
        const wps = calcularRotaVan(par.de, par.para, layout);
        if (wps.length < 2) continue;
        // Deslocamento sutil para caminhar na borda da calçada ao lado da pista
        const wpsCalcada = wps.map(pt => ({ a: pt.a, b: Math.max(2, pt.b - 6) }));
        const u = reduced ? (0.3 + i * 0.17) % 0.9 : (((tempo * 0.00014) + i * 0.29) % 1);
        const pos = amostrarRota(wpsCalcada, u);
        if (!pos) continue;
        const lOrigem = lotesMap.get(par.de);
        const lDest = lotesMap.get(par.para);
        lista.push({
          id: `msg:${i}`,
          tipo: "mensageiro",
          nome: `Mensageiro · ${lOrigem?.predio?.nome || "Projeto"} → ${lDest?.predio?.nome || "Projeto"}`,
          a: pos.a, b: pos.b, dir: pos.dir, i: i + 1,
          corPacote: hex(lOrigem?.predio?.cor || tema.ouro),
          bloqueada: par.bloqueada,
          depth: pos.a + pos.b + 0.65,
        });
      }
      return lista;
    }

    function desenharMensageiro(msg) {
      const pt = proj(msg.a, msg.b, 2.2);
      const x = Math.round(pt.x), y = Math.round(pt.y);
      const passo = reduced ? 0 : [0, 1, 0, -1][(piso(quadro / 3) + msg.i) % 4];
      ctx.fillStyle = rgba("#0d0e1a", 0.42);
      ctx.fillRect(x - 3, y - 1, 6, 2);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2 + passo * 0.5, y - 3, 2, 3);
      ctx.fillRect(x + 1 - passo * 0.5, y - 3, 2, 3);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 3, y - 8, 6, 6);
      ctx.fillStyle = "#fff4dc";
      ctx.fillRect(x - 2, y - 7, 4, 4);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2, y - 12, 5, 5);
      ctx.fillStyle = "#f2b386";
      ctx.fillRect(x - 1, y - 11, 3, 3);
      // Pastinha / pacote na cor do prédio de origem
      const px = msg.dir >= 0 ? x + 2 : x - 6;
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(px - 1, y - 7, 6, 5);
      ctx.fillStyle = msg.corPacote;
      ctx.fillRect(px, y - 6, 4, 3);
      ctx.fillStyle = msg.bloqueada ? "#ffdd86" : "#fff4dc";
      ctx.fillRect(px + 1, y - 6, 2, 1);
      const tp = paraTela(pt.x, pt.y - 6, cam, largura, altura);
      return { id: msg.id, tipo: "mensageiro", nome: msg.nome, wx: pt.x, wy: pt.y - 6, cx: tp.x, cy: tp.y, x: tp.x - 10, y: tp.y - 12, w: 20, h: 24, depth: msg.depth };
    }

    // --- Viaduto elevado discreto + trem pixel-art em Shibuya (b = -14, nunca obstrui prédios nem o Scramble!) ---
    function desenharViadutoETremShibuya() {
      if (tema.id !== "shibuya") return;
      const bVia = -14;
      const zDeck = 24;
      const bwVia = 9;
      // Pilares com vão livre por baixo
      for (let pa = 24; pa <= layout.maxA - 20; pa += 78) {
        caixaIso(ctx, pa, bVia + 2, 4, 5, 0, zDeck, "#59637d", "#454f68", "#2d3448", tema.tinta, 0.55);
      }
      // Deck elevado e guarda-corpo discreto
      caixaIso(ctx, 0, bVia, layout.maxA, bwVia, zDeck, zDeck + 3.2, "#4b5570", "#3a435c", "#262c40", tema.tinta, 0.65);
      // Trilhos claros sutis
      const tr1a = proj(0, bVia + 2.5, zDeck + 3.3), tr1b = proj(layout.maxA, bVia + 2.5, zDeck + 3.3);
      const tr2a = proj(0, bVia + 6.5, zDeck + 3.3), tr2b = proj(layout.maxA, bVia + 6.5, zDeck + 3.3);
      ctx.strokeStyle = rgba("#cfd8eb", 0.55); ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(tr1a.x, tr1a.y); ctx.lineTo(tr1b.x, tr1b.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tr2a.x, tr2a.y); ctx.lineTo(tr2b.x, tr2b.y); ctx.stroke();

      const trem = estadoTremShibuya(tempo);
      if (!trem.ativo) return;
      const compVagao = 22, espaco = 2.5;
      const cabecaA = trem.a * layout.maxA;
      for (let vi = 0; vi < trem.vagoes; vi++) {
        const va = trem.direcao > 0
          ? cabecaA - vi * (compVagao + espaco)
          : cabecaA + vi * (compVagao + espaco) - compVagao;
        if (va + compVagao < -4 || va > layout.maxA + 4) continue;
        const a0 = Math.max(0, va);
        const a1 = Math.min(layout.maxA, va + compVagao);
        if (a1 - a0 < 2) continue;
        caixaIso(ctx, a0, bVia + 1.2, a1 - a0, 6.6, zDeck + 3.4, zDeck + 11.2, "#dce3f0", "#aeb9cf", "#717e99", tema.tinta, 0.55);
        // Faixa ciano calma de metrô de Shibuya
        const f1 = proj(a0, bVia + 7.85, zDeck + 5.6), f2 = proj(a1, bVia + 7.85, zDeck + 5.6);
        ctx.strokeStyle = "#4fe3e3"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(f1.x, f1.y); ctx.lineTo(f2.x, f2.y); ctx.stroke();
        // Janelas iluminadas quentes
        for (let ju = 2.5; ju < a1 - a0 - 3; ju += 5) {
          const jp = [
            proj(a0 + ju, bVia + 7.85, zDeck + 7.0),
            proj(a0 + ju + 3.2, bVia + 7.85, zDeck + 7.0),
            proj(a0 + ju + 3.2, bVia + 7.85, zDeck + 9.4),
            proj(a0 + ju, bVia + 7.85, zDeck + 9.4),
          ];
          poligono(ctx, jp, "#ffe8a3", tema.tinta, 0.3);
        }
        // Farol dianteiro no primeiro vagão
        if (vi === 0) {
          const fa = trem.direcao > 0 ? a1 : a0;
          const fp = proj(fa, bVia + 4.5, zDeck + 6.2);
          ctx.fillStyle = rgba("#fff4c4", 0.32);
          ctx.beginPath(); ctx.arc(fp.x, fp.y, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fff8dc";
          ctx.fillRect(fp.x - 1.5, fp.y - 1.5, 3, 3);
        }
      }
    }

    // --- Micro-celebração luminosa finita (~2.2s) ---
    function desenharCelebracoes() {
      if (!celebracoes.length) return;
      const cores = ["#ffc54d", "#fff4dc", "#ffe082"];
      for (const c of celebracoes) {
        const u = limitar((tempoRelogio - c.inicio) / Math.max(1, c.duracao));
        if (u >= 1) continue;
        const lote = layout.lotes.find(l => l.id === c.alvoId);
        const lm = layout.landmarks.find(l => l.id === c.alvoId);
        const pt = lote
          ? proj(lote.cx, lote.cy, lote.h + 24)
          : lm
            ? proj(lm.a, lm.b, (lm.h || 20) + 12)
            : proj(layout.maxA * 0.5, layout.maxB * 0.5, 42);
        const alpha = reduced ? (u < 0.85 ? 0.72 : (1 - u) / 0.15 * 0.72) : (1 - u * u);
        if (reduced) {
          // Estático e calmo em reducedMotion
          ctx.strokeStyle = rgba("#ffc54d", alpha * 0.65);
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 16, 0, Math.PI * 2); ctx.stroke();
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            ctx.fillStyle = rgba(cores[i % cores.length], alpha);
            ctx.fillRect(Math.round(pt.x + Math.cos(ang) * 18 - 1.5), Math.round(pt.y + Math.sin(ang) * 12 - 1.5), 3, 3);
          }
        } else {
          ctx.strokeStyle = rgba("#ffc54d", alpha * 0.55);
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 8 + u * 26, 0, Math.PI * 2); ctx.stroke();
          for (let i = 0; i < 14; i++) {
            const ang = (i / 14) * Math.PI * 2 + 0.2;
            const raio = 6 + u * (22 + (i % 3) * 9);
            const sx = pt.x + Math.cos(ang) * raio;
            const sy = pt.y + Math.sin(ang) * raio * 0.6 - u * 16 + u * u * 12;
            ctx.fillStyle = rgba(cores[i % cores.length], alpha);
            const sz = i % 3 === 0 ? 3 : 2;
            ctx.fillRect(Math.round(sx - sz * 0.5), Math.round(sy - sz * 0.5), sz, sz);
          }
        }
      }
    }

    function desenharPedestre(ped) {
      const { a, b, i, dir } = ped;
      const pele = ["#f2b386", "#a86452", "#e69c6d"][i % 3];
      const roupa = ["#e9556e", "#4fc4b4", "#e69b3d", "#9a7be0", "#6ba4e8"][i % 5];
      const passo = reduced ? 0 : [0, 1, 0, -1][(piso(quadro / 3) + i) % 4];
      const pt = proj(a, b, 2.2);
      const x = Math.round(pt.x), y = Math.round(pt.y);

      ctx.fillStyle = rgba("#0d0e1a", 0.42);
      ctx.fillRect(x - 3, y - 1, 6, 2);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2 + passo * 0.5, y - 3, 2, 3);
      ctx.fillRect(x + 1 - passo * 0.5, y - 3, 2, 3);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 3, y - 8, 6, 6);
      ctx.fillStyle = roupa;
      ctx.fillRect(x - 2, y - 7, 4, 4);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2, y - 12, 5, 5);
      ctx.fillStyle = pele;
      ctx.fillRect(x - 1, y - 11, 3, 3);
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x + (dir > 0 ? 1 : -1), y - 10, 1, 1);
      if (chuva) {
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(x, y - 14, 1, 7);
        ctx.fillStyle = roupa;
        ctx.fillRect(x - 5, y - 16, 11, 2);
        ctx.fillRect(x - 3, y - 17, 7, 1);
      }
      const tp = paraTela(pt.x, pt.y - 6, cam, largura, altura);
      return { id: ped.id, tipo: "pedestre", nome: ped.nome, wx: pt.x, wy: pt.y - 6, cx: tp.x, cy: tp.y, x: tp.x - 10, y: tp.y - 12, w: 20, h: 24, depth: ped.depth };
    }

    // --- Tráfego leve + parada no semáforo Scramble + Van em rota ortogonal em L ---
    function gerarVeiculos() {
      const lista = [];
      const { ruasA, maxA, ROAD, lotes } = layout;
      const coresCar = ["#ef6458", "#ffc54d", "#6dc8df", "#a78be6", "#f0efe6"];
      const dist = maxA + 20;
      const bloquearScramble = Boolean(semaf && !semaf.verdeVeiculo && lmScrambleCz);

      const faixas = Math.min(3, ruasA.length);
      for (let rIdx = 0; rIdx < faixas; rIdx++) {
        const r = ruasA[rIdx];
        const porFaixa = Math.max(1, Math.min(2, piso(maxA / 150)));
        for (let s = 0; s < porFaixa; s++) {
          const dir = (rIdx % 2 === 0) ? 1 : -1;
          const b = r.b0 + ROAD * (dir > 0 ? 0.72 : 0.28);
          const off = (s * dist) / porFaixa + rIdx * 47;
          let pos = reduced ? (off % maxA) : (ciclo(off + quadro * 2.1 * dir, dist) - 10);
          // Para antes da faixa de retenção no cruzamento Scramble em fase de pedestres/transição
          if (bloquearScramble && r.b0 === lmScrambleCz.b0) {
            if (dir > 0 && pos > lmScrambleCz.a0 - 12 && pos < lmScrambleCz.a1) pos = lmScrambleCz.a0 - 12;
            if (dir < 0 && pos < lmScrambleCz.a1 + 12 && pos > lmScrambleCz.a0) pos = lmScrambleCz.a1 + 12;
          }
          if (pos > -8 && pos < maxA + 8) {
            lista.push({
              id: `car:${rIdx}-${s}`, tipo: "carro", nome: "Carro urbano",
              a: pos, b, eixo: "a", dir,
              cor: coresCar[(rIdx * 3 + s) % coresCar.length],
              carga: null, entrega: null, piscaAlerta: false,
              depth: pos + b + 0.6,
            });
          }
        }
      }

      // Van de entregas com roteamento real em L (ortogonal pelas vias) + parada e entrega física!
      const lotesMap = new Map(lotes.map(l => [l.id, l]));
      const ativas = rotas.filter(r => r && r.de !== r.para && (lotesMap.has(r.de) || lotesMap.has(r.para)));
      if (ativas.length) {
        const cicloVan = 90;
        const rota = ativas[piso(quadro / cicloVan) % ativas.length];
        const waypoints = calcularRotaVan(rota.de, rota.para, layout);
        if (waypoints.length) {
          const fq = reduced ? 35 : (quadro % cicloVan);
          const prog = fq <= 70 ? fq / 70 : 1;
          const pos = amostrarRota(waypoints, prog);
          const entregando = fq > 70 && fq <= 86;
          const dest = lotesMap.get(rota.para);
          lista.push({
            id: "van:entrega", tipo: "van", nome: `Van · ${dest?.predio?.nome || "Entrega"}`,
            a: pos.a, b: pos.b, eixo: pos.eixo, dir: pos.dir,
            cor: hex(dest?.predio?.cor || tema.ouro),
            carga: hex(lotesMap.get(rota.de)?.predio?.cor || tema.creme),
            piscaAlerta: entregando,
            entrega: entregando ? { prog: (fq - 70) / 16, destinoPorta: dest?.porta || null } : null,
            depth: pos.a + pos.b + 0.8,
          });
        }
      }
      return lista;
    }

    function desenharCarro(v) {
      const { a, b, eixo = "a", dir = 1, cor, carga, piscaAlerta, entrega } = v;
      const comp = carga ? 15 : 13;
      const larg = 7.5;
      const aw = eixo === "b" ? larg : comp;
      const bw = eixo === "b" ? comp : larg;
      const h = carga ? 7.5 : 5;
      const a0 = a - aw * 0.5, b0 = b - bw * 0.5;
      const z0 = 0.4;

      quadSolo(ctx, a0 + 1, b0 + 1, aw, bw, 0.25, rgba("#0c0d1b", 0.42));

      if (noite > 0.3 || chuva) {
        if (eixo === "a") {
          const fa = dir > 0 ? a0 + aw : a0;
          poligono(ctx, [
            proj(fa, b0 + 0.5, 1.5), proj(fa + dir * 16, b0 - 3, 0.3),
            proj(fa + dir * 16, b0 + bw + 3, 0.3), proj(fa, b0 + bw - 0.5, 1.5),
          ], rgba("#fff3b0", 0.22));
        } else {
          const fb = dir > 0 ? b0 + bw : b0;
          poligono(ctx, [
            proj(a0 + 0.5, fb, 1.5), proj(a0 - 3, fb + dir * 16, 0.3),
            proj(a0 + aw + 3, fb + dir * 16, 0.3), proj(a0 + aw - 0.5, fb, 1.5),
          ], rgba("#fff3b0", 0.22));
        }
      }

      const corTopo = carga ? tema.creme : misturar(cor, "#fff4dc", 0.24);
      const corEsq = carga ? tema.creme : cor;
      const corDir = misturar(corEsq, tema.tinta, 0.38);
      caixaIso(ctx, a0, b0, aw, bw, z0 + 1.2, z0 + h, corTopo, corEsq, corDir, tema.tinta, 0.7);

      if (carga) {
        const p1 = proj(a0 + 1, b0 + bw, z0 + 3);
        const p2 = proj(a0 + aw - 2, b0 + bw, z0 + 3);
        ctx.strokeStyle = carga; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      } else {
        const mA = eixo === "b" ? 0.8 : 3, mB = eixo === "b" ? 3 : 0.8;
        caixaIso(ctx, a0 + mA, b0 + mB, aw - mA * 2, bw - mB * 2, z0 + h, z0 + h + 3, misturar(cor, "#fff4dc", 0.3), "#4d789e", "#2d4c6b", tema.tinta, 0.6);
      }

      // Pisca-alerta âmbar durante parada de entrega
      if (piscaAlerta && (reduced || quadro % 4 < 2)) {
        const pA = proj(a0, b0, z0 + 4), pB = proj(a0 + aw, b0 + bw, z0 + 4);
        ctx.fillStyle = "#ffc54d";
        ctx.fillRect(pA.x - 2, pA.y - 2, 4, 4);
        ctx.fillRect(pB.x - 2, pB.y - 2, 4, 4);
      }

      // Pacote luminoso transferido da van para a calçada/porta de destino
      if (entrega && entrega.destinoPorta) {
        const u = limitar(entrega.prog);
        const pa = a + (entrega.destinoPorta.a - a) * u;
        const pb = b + (entrega.destinoPorta.b - b) * u;
        const pz = 2.5 + Math.sin(u * Math.PI) * 7;
        const pk = proj(pa, pb, pz);
        ctx.fillStyle = rgba("#ffdf78", 0.45);
        ctx.beginPath(); ctx.arc(pk.x, pk.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffc54d"; ctx.fillRect(pk.x - 2.5, pk.y - 2.5, 5, 5);
        ctx.strokeStyle = tema.tinta; ctx.lineWidth = 0.7; ctx.strokeRect(pk.x - 2.5, pk.y - 2.5, 5, 5);
      }

      const pt = proj(a, b, 3.5);
      const tp = paraTela(pt.x, pt.y, cam, largura, altura);
      return { id: v.id, tipo: v.tipo, nome: v.nome, wx: pt.x, wy: pt.y, cx: tp.x, cy: tp.y, x: tp.x - 16, y: tp.y - 12, w: 32, h: 24, depth: v.depth };
    }

    function desenharConexoes() {
      if (!conexoes.length) return;
      const lotesMap = new Map(layout.lotes.map(l => [l.id, l]));
      const ativas = conexoes.filter(c => c && c.de !== c.para && lotesMap.has(c.de) && lotesMap.has(c.para));
      for (let i = 0; i < ativas.length; i++) {
        const c = ativas[i];
        const l1 = lotesMap.get(c.de), l2 = lotesMap.get(c.para);
        const p1 = proj(l1.cx, l1.cy, l1.h + 10);
        const p2 = proj(l2.cx, l2.cy, l2.h + 10);
        const cor = c.bloqueada ? "#ffa14f" : "#66e6bf";
        const corPulso = c.bloqueada ? "#ffdd86" : "#a4fae0";
        const mx = (p1.x + p2.x) * 0.5;
        const my = Math.min(p1.y, p2.y) - 18 - (i % 3) * 6;
        ctx.strokeStyle = rgba(cor, 0.72);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let s = 0; s <= 20; s++) {
          const u = s / 20;
          const x = (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * mx + u * u * p2.x;
          const y = (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * my + u * u * p2.y;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const u = reduced ? 0.5 : (((quadro * 0.04) + i * 0.37) % 1);
        const px = (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * mx + u * u * p2.x;
        const py = (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * my + u * u * p2.y;
        ctx.fillStyle = corPulso;
        ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }

    function desenharClima() {
      const lw = Math.max(1, largura | 0);
      const lh = Math.max(1, altura | 0);
      if (clima === "neblina") {
        ctx.fillStyle = rgba("#d2dae8", 0.24);
        ctx.fillRect(0, 0, lw, lh);
        return;
      }
      if (!chuva && !neve) return;
      const flash = clima === "tempestade" && !reduced && (quadro % 95 === 0 || quadro % 95 === 1);
      if (flash) {
        ctx.fillStyle = rgba("#eef6ff", 0.22);
        ctx.fillRect(0, 0, lw, lh);
      }
      const qtd = Math.max(12, piso(lw * (clima === "tempestade" ? 0.28 : clima === "garoa" ? 0.07 : 0.16)));
      for (let i = 0; i < qtd; i++) {
        const y = reduced ? ((i * 53) % lh) : ((i * 53 + quadro * (neve ? 2 + (i % 2) : 9 + (i % 5))) % lh);
        const x = ciclo(i * 127 - (neve ? 0 : piso(y / 3)), lw);
        if (neve) {
          ctx.fillStyle = rgba("#f5f9ff", 0.8);
          ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
        } else {
          ctx.strokeStyle = rgba("#c9e9ff", clima === "tempestade" ? 0.6 : 0.42);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 2, y + (clima === "tempestade" ? 10 : 6));
          ctx.stroke();
        }
      }
    }

    const areas = [];
    const landmarksAreas = [];
    const atores = [];
    ctx.save();
    try {
      desenharCeuEHorizonte();

      ctx.save();
      ctx.translate(largura * 0.5, altura * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      desenharViadutoETremShibuya();
      desenharBaseEChao();

      const itens = [];
      for (const l of layout.lotes) itens.push({ tipo: "predio", depth: l.depth, ref: l });
      for (const lm of layout.landmarks) itens.push({ tipo: "landmark", depth: lm.depth, ref: lm });
      for (const arv of layout.arvores) itens.push({ tipo: "arvore", depth: arv.depth, ref: arv });
      for (const p of layout.postes) itens.push({ tipo: "poste", depth: p.depth, ref: p });
      for (const ped of gerarPedestres()) itens.push({ tipo: "pedestre", depth: ped.depth, ref: ped });
      for (const msg of gerarMensageiros()) itens.push({ tipo: "mensageiro", depth: msg.depth, ref: msg });
      for (const v of gerarVeiculos()) itens.push({ tipo: "carro", depth: v.depth, ref: v });

      const ordenados = ordenarProfundidade(itens);
      const placas = [];
      for (const it of ordenados) {
        if (it.tipo === "predio") {
          const info = desenharPredio(it.ref);
          areas.push(info.area);
          placas.push(info);
        } else if (it.tipo === "landmark") {
          const areaLm = desenharLandmark(it.ref);
          if (areaLm) landmarksAreas.push(areaLm);
        } else if (it.tipo === "arvore") {
          desenharArvore(it.ref);
        } else if (it.tipo === "poste") {
          desenharPoste(it.ref);
        } else if (it.tipo === "pedestre") {
          atores.push(desenharPedestre(it.ref));
        } else if (it.tipo === "mensageiro") {
          atores.push(desenharMensageiro(it.ref));
        } else if (it.tipo === "carro") {
          atores.push(desenharCarro(it.ref));
        }
      }

      desenharConexoes();
      desenharCelebracoes();

      for (const pl of placas) {
        desenharPlaca(pl.placaPos.x, pl.placaPos.y, pl.nome, pl.cor, pl.atual);
      }
      ctx.restore();

      desenharClima();
    } finally {
      ctx.restore();
    }

    // Metadados anexados ao array (mantém 100% compatibilidade com areas.length / Array.isArray)
    areas.landmarks = landmarksAreas;
    areas.atores = atores;
    areas.layout = layout;
    areas.semaforo = semaf;
    areas.telemetria = telemetria;
    if (layout.praca) {
      const lw = proj(layout.praca.lagoA0 + layout.praca.lagoAw * 0.5, layout.praca.lagoB0 + layout.praca.lagoBw * 0.5, 2.5);
      areas.lagoMundo = { wx: lw.x, wy: lw.y };
    }
    return areas;
  }

  // --- Pilar 3: Exportação 'Cartão Postal PNG' (1600x900, 100% offline, zero tainted canvas) ---
  function gerarCartaoPostal(opcoes = {}) {
    const L = 1600, A = 900;
    const temaObj = obterTema(opcoes.tema || opcoes.dados?.tema);
    const dados = opcoes.dados || {};
    const tempo = Math.max(0, Number(opcoes.tempo) || 0);
    const reduced = Boolean(opcoes.reducedMotion);
    const empresa = String(opcoes.empresa || "Firmópolis").trim() || "Firmópolis";
    const horarioTexto = String(opcoes.horarioTexto || dados?.ceu?.hora || "").trim();
    const climaTexto = String(opcoes.climaTexto || dados?.clima || "").trim();
    const telemetria = resumirTelemetriaReal(dados);

    const criarCanvas = typeof opcoes.criarCanvas === "function"
      ? opcoes.criarCanvas
      : (w, h) => {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          return c;
        };
    const canvas = criarCanvas(L, A);
    const ctx = canvas.getContext("2d");

    // Fundo grafite DESIGN.md
    ctx.fillStyle = "#14141A";
    ctx.fillRect(0, 0, L, A);

    // Renderiza a cena completa na janela superior do postal (1552 x 768)
    const padX = 24, padTop = 24, rodapeH = 84;
    const cenaW = L - padX * 2;
    const cenaH = A - padTop - rodapeH - 12;
    const atlasHD = obterAtlasHD();
    const layout = calcularLayout(dados.predios || [], { atual: dados.atual, tema: temaObj.id });
    const camPostal = criarCamera();
    if (atlasHD) {
      enquadrarNivelRua(camPostal, temaObj.id, cenaW, cenaH);
      camPostal.zoom = limitar(camPostal.zoom * 0.92, 0.55, 1.4);
    } else {
      enquadrarCamera(camPostal, layout.bounds, cenaW, cenaH);
    }

    ctx.save();
    if (typeof ctx.beginPath === "function" && typeof ctx.rect === "function" && typeof ctx.clip === "function") {
      ctx.beginPath();
      ctx.rect(padX, padTop, cenaW, cenaH);
      ctx.clip();
    }
    ctx.translate(padX, padTop);
    desenhar(ctx, cenaW, cenaH, dados, tempo, { tema: temaObj.id, camera: camPostal, reducedMotion: reduced });
    ctx.restore();

    // Moldura elegante grafite / âmbar (#14141A / #FFC54D) + cantoneiras pixel-art
    ctx.strokeStyle = "#FFC54D";
    ctx.lineWidth = 3;
    ctx.strokeRect(padX, padTop, cenaW, cenaH);
    ctx.strokeStyle = "rgba(255, 197, 77, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, L - 20, A - 20);

    const cantos = [
      [8, 8, 1, 1],
      [L - 8, 8, -1, 1],
      [8, A - 8, 1, -1],
      [L - 8, A - 8, -1, -1],
    ];
    ctx.fillStyle = "#FFC54D";
    for (const [cx, cy, sx, sy] of cantos) {
      ctx.fillRect(cx + (sx < 0 ? -18 : 0), cy + (sy < 0 ? -4 : 0), 18, 4);
      ctx.fillRect(cx + (sx < 0 ? -4 : 0), cy + (sy < 0 ? -18 : 0), 4, 18);
    }

    // Faixa de rodapé nítida
    const ry = A - rodapeH - 12;
    ctx.fillStyle = "#14141A";
    ctx.fillRect(padX, ry, cenaW, rodapeH);
    ctx.fillStyle = "#FFC54D";
    ctx.fillRect(padX, ry, cenaW, 2);

    ctx.textBaseline = "middle";
    // Esquerda: empresa real + distrito
    ctx.textAlign = "left";
    ctx.font = "bold 26px Figtree, sans-serif";
    ctx.fillStyle = "#FFF4DC";
    ctx.fillText(empresa, padX + 20, ry + 32);
    ctx.font = "600 17px Figtree, sans-serif";
    ctx.fillStyle = "#FFC54D";
    ctx.fillText(temaObj.nome, padX + 20, ry + 62);

    // Centro: hora, clima e telemetria real
    const projTxt = `${telemetria.projetos} ${telemetria.projetos === 1 ? "projeto" : "projetos"}`;
    const entrTxt = `${telemetria.entregas} ${telemetria.entregas === 1 ? "entrega" : "entregas"}`;
    const meta1 = [horarioTexto, climaTexto].filter(Boolean).join(" · ");
    const meta2 = `${projTxt} · ${entrTxt}` + (telemetria.pendencias > 0 ? ` · !${telemetria.pendencias}` : "");
    ctx.textAlign = "center";
    ctx.font = "600 16px Figtree, sans-serif";
    ctx.fillStyle = "#C9C5D4";
    ctx.fillText(meta1 || temaObj.nome, L * 0.5, ry + 31);
    ctx.font = "bold 18px monospace";
    ctx.fillStyle = "#FFF4DC";
    ctx.fillText(meta2, L * 0.5, ry + 60);

    // Direita: selo discreto Firmópolis · Mundo 2:1
    ctx.textAlign = "right";
    ctx.font = "bold 16px monospace";
    ctx.fillStyle = "#FFC54D";
    ctx.fillText("Firmópolis · Mundo 2:1", L - padX - 20, ry + 46);

    return {
      canvas,
      largura: L,
      altura: A,
      arquivo: `firmopolis-postal-${temaObj.id}.png`,
      telemetria,
    };
  }

  return {
    TEMAS,
    hex,
    proj,
    unproj,
    ordenarProfundidade,
    obterTema,
    calcularLayout,
    listarLandmarks,
    calcularRotaVan,
    estadoSemaforo,
    estadoBondeDM,
    estadoBarcoPampulha,
    estadoTremShibuya,
    resumirTelemetriaReal,
    dispararInteracao,
    dispararCelebracao,
    listarCelebracoes,
    gerarCartaoPostal,
    alturaPredio,
    criarCamera,
    enquadrarCamera,
    enquadrarNivelRua,
    obterBoundsHD,
    modoHDAtivo,
    moverCamera,
    aplicarZoom,
    resetarCamera,
    iniciarFollow,
    atualizarFollow,
    cancelarFollow,
    hitTest,
    hitTestInteracao,
    desenhar,
  };
})();

if (typeof window !== "undefined") window.DistritoIso = DistritoIso;
if (typeof module !== "undefined" && module.exports) module.exports = DistritoIso;
