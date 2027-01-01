// Motor isométrico 2:1 offline da Sala de Comando (Firmópolis).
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

  function hex(cor) {
    const s = String(cor || "").trim();
    if (/^#[\da-f]{3}$/i.test(s)) return "#" + s.slice(1).split("").map(c => c + c).join("");
    return /^#[\da-f]{6}$/i.test(s) ? s : "#5cc4ea";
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
  };

  function obterTema(id) {
    return Object.hasOwn(TEMAS, id) ? TEMAS[id] : TEMAS.dm;
  }

  // --- Câmera explorável ---
  function criarCamera(opts = {}) {
    return {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      zoom: opts.zoom ?? 1,
      minZoom: opts.minZoom ?? 0.5,
      maxZoom: opts.maxZoom ?? 2.8,
      fitted: Boolean(opts.fitted),
    };
  }

  function enquadrarCamera(cam, bounds, largura, altura) {
    if (!cam || !bounds) return cam;
    const w = Math.max(1, bounds.w || 1);
    const h = Math.max(1, bounds.h || 1);
    const padX = Math.max(12, largura * 0.04);
    const padY = Math.max(12, altura * 0.055);
    const zx = (largura - padX * 2) / w;
    const zy = (altura - padY * 2) / h;
    cam.zoom = limitar(Math.min(zx, zy), cam.minZoom ?? 0.5, cam.maxZoom ?? 2.8);
    cam.x = bounds.cx;
    cam.y = bounds.cy - Math.min(6, h * 0.02);
    cam.fitted = true;
    return cam;
  }

  function moverCamera(cam, dx, dy) {
    if (!cam) return cam;
    const z = Math.max(0.25, cam.zoom || 1);
    cam.x -= dx / z;
    cam.y -= dy / z;
    return cam;
  }

  function aplicarZoom(cam, fator, cx, cy, largura, altura) {
    if (!cam) return cam;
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

  function hitTest(areas, px, py) {
    if (!Array.isArray(areas) || !areas.length) return null;
    const ordenadas = areas.slice().sort((a, b) => (b.depth ?? 0) - (a.depth ?? 0));
    // 1. Teste exato no polígono projetado (frente vence)
    for (const a of ordenadas) {
      if (a.poly && pontoNoPoligono(px, py, a.poly)) return a;
    }
    // 2. Fallback por bounding box com pequena margem de conforto para toque
    const pad = 4;
    for (const a of ordenadas) {
      if (px >= a.x - pad && px <= a.x + a.w + pad && py >= a.y - pad && py <= a.y + a.h + pad) {
        return a;
      }
    }
    return null;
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

  // --- Layout de Quarteirões (1:1 com dados.predios) ---
  function calcularLayout(predios = [], opts = {}) {
    const lista = Array.isArray(predios) ? predios : [];
    const n = lista.length;
    const LOT = 62;       // lado do quarteirão (prédio ocupa ~44x44)
    const SW = 11;        // largura da calçada
    const ROAD = 26;      // largura da rua (duas mãos)
    const BLK = LOT + SW * 2;
    const STEP = BLK + ROAD;

    let cols, rows;
    if (n <= 1) { cols = 1; rows = 1; }
    else if (n === 2) { cols = 2; rows = 1; }
    else if (n <= 4) { cols = 2; rows = 2; }
    else if (n <= 6) { cols = 3; rows = 2; }
    else if (n <= 9) { cols = 3; rows = 3; }
    else { cols = 4; rows = Math.ceil(n / 4); }

    // Adiciona uma praça frontal/lateral dedicada quando todos os slots estão cheios
    const slotLivre = cols * rows > n;
    const totalCols = (!slotLivre && n >= 1) ? cols + (cols <= rows ? 1 : 0) : cols;
    const totalRows = (!slotLivre && n >= 1 && totalCols === cols) ? rows + 1 : rows;

    const maxA = ROAD + totalCols * STEP;
    const maxB = ROAD + totalRows * STEP;

    const lotes = [];
    const blocos = [];
    let praca = null;

    // Cria todos os quarteirões da grade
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
            lagoA0: a0 + SW + 8, lagoB0: b0 + SW + 12, lagoAw: 42, lagoBw: 34,
            cx: a0 + BLK * 0.5, cy: b0 + BLK * 0.5,
            depth: (a0 + BLK * 0.5) + (b0 + BLK * 0.5),
          };
        } else {
          bloco.tipo = "parque";
        }
        blocos.push(bloco);
      }
    }

    // Ruas horizontais (eixo A, fixo B) e verticais (eixo B, fixo A)
    const ruasA = [];
    for (let r = 0; r <= totalRows; r++) {
      ruasA.push({ eixo: "a", b0: r * STEP, b1: r * STEP + ROAD, a0: 0, a1: maxA, r });
    }
    const ruasB = [];
    for (let c = 0; c <= totalCols; c++) {
      ruasB.push({ eixo: "b", a0: c * STEP, a1: c * STEP + ROAD, b0: 0, b1: maxB, c });
    }

    // Cruzamentos (faixas de pedestres)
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

    // Árvores e postes posicionados nas calçadas e praças (sem sobrepor portas nem fachadas)
    const arvores = [];
    const postes = [];
    for (const bl of blocos) {
      const s = semente(bl.loteId || `${bl.r}-${bl.c}`);
      // Postes em dois cantos da calçada de cada quarteirão
      postes.push({ a: bl.a0 + 4, b: bl.b0 + bl.bw - 4, depth: bl.a0 + 4 + bl.b0 + bl.bw - 4 });
      postes.push({ a: bl.a0 + bl.aw - 4, b: bl.b0 + 4, depth: bl.a0 + bl.aw - 4 + bl.b0 + 4 });
      if (bl.tipo === "predio") {
        // Duas árvores laterais nas quinas traseiras/laterais, preservando porta frontal e placas
        const variante = s % 3;
        arvores.push({ a: bl.a0 + 6, b: bl.b0 + 6, tam: 1 + (s % 2) * 0.15, fase: s % 7, depth: bl.a0 + 6 + bl.b0 + 6 });
        if (variante !== 0) {
          arvores.push({ a: bl.a0 + bl.aw - 6, b: bl.b0 + bl.bw - 6, tam: 0.9, fase: (s + 3) % 7, depth: bl.a0 + bl.aw + bl.b0 + bl.bw - 12 });
        } else {
          arvores.push({ a: bl.a0 + 6, b: bl.b0 + bl.bw - 10, tam: 0.85, fase: (s + 2) % 7, depth: bl.a0 + bl.b0 + bl.bw - 4 });
        }
      } else if (bl.tipo === "praca") {
        arvores.push({ a: bl.a0 + 10, b: bl.b0 + 10, tam: 1.2, fase: 1, depth: bl.a0 + 10 + bl.b0 + 10 });
        arvores.push({ a: bl.a0 + bl.aw - 10, b: bl.b0 + 10, tam: 1.1, fase: 4, depth: bl.a0 + bl.aw + bl.b0 });
        arvores.push({ a: bl.a0 + 10, b: bl.b0 + bl.bw - 10, tam: 1.05, fase: 2, depth: bl.a0 + bl.b0 + bl.bw });
      } else {
        arvores.push({ a: bl.a0 + bl.aw * 0.3, b: bl.b0 + bl.bw * 0.35, tam: 1.25, fase: 0, depth: bl.a0 + bl.b0 + 40 });
        arvores.push({ a: bl.a0 + bl.aw * 0.72, b: bl.b0 + bl.bw * 0.65, tam: 1.15, fase: 3, depth: bl.a0 + bl.b0 + 95 });
        arvores.push({ a: bl.a0 + bl.aw * 0.35, b: bl.b0 + bl.bw * 0.75, tam: 0.95, fase: 5, depth: bl.a0 + bl.b0 + 80 });
      }
    }

    // Limites projetados em coordenadas de mundo (incluindo altura de prédios/antenas/placas)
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
    const pad = 8;
    minX -= pad; maxX += pad; minY -= pad; maxY += pad;
    const bounds = {
      minX, maxX, minY, maxY,
      w: maxX - minX, h: maxY - minY,
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
    };

    return {
      maxA, maxB, totalCols, totalRows,
      ROAD, SW, LOT, BLK, STEP,
      lotes, blocos, praca, ruasA, ruasB, cruzamentos, arvores, postes, bounds,
    };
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
    // Face esquerda (solar, voltada para +b)
    poligono(ctx, [p010, p110, p111, p011], corEsq, tinta, lineW);
    // Face direita (sombreada, voltada para +a)
    poligono(ctx, [p110, p100, p101, p111], corDir, tinta, lineW);
    // Face topo (mais clara)
    poligono(ctx, [p001, p101, p111, p011], corTopo, tinta, lineW);
    return { p000, p100, p110, p010, p001, p101, p111, p011 };
  }

  // --- Desenho principal ---
  function desenhar(ctx, largura, altura, dados = {}, t = 0, opcoes = {}) {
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

    const layout = calcularLayout(predios, { atual: dados.atual });
    const cam = opcoes.camera || criarCamera();
    if (!cam.fitted) enquadrarCamera(cam, layout.bounds, largura, altura);

    function desenharCeuEHorizonte() {
      const cCima = ceu.cima && noite < 0.2 ? misturar(tema.ceuDia[0], ceu.cima, 0.25) : luz(tema.ceuDia[0], tema.ceuNoite[0]);
      const cMeio = luz(fechado ? misturar(tema.ceuDia[1], "#8f98ab", 0.55) : misturar(tema.ceuDia[1], "#f2a082", entardecer * 0.45), tema.ceuNoite[1]);
      const cBaixo = ceu.baixo && noite < 0.2 ? misturar(tema.ceuDia[2], ceu.baixo, 0.25) : luz(fechado ? misturar(tema.ceuDia[2], "#a7aebc", 0.55) : misturar(tema.ceuDia[2], "#ffc98f", entardecer * 0.5), tema.ceuNoite[2]);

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

      // Estrelas à noite
      if (noite > 0.42 && !fechado) {
        const qtd = Math.min(70, Math.max(16, piso(largura / 9)));
        for (let i = 0; i < qtd; i++) {
          const sx = (i * 137 + 19) % Math.max(1, largura);
          const sy = (i * i * 11 + i * 7 + 9) % Math.max(1, piso(altura * 0.46));
          const brilho = reduced ? 0.8 : ((piso(quadro / 8) + i) % 7 === 0 ? 1 : 0.55);
          ctx.fillStyle = rgba("#fff4dc", brilho * noite);
          ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
        }
      }

      // Sol ou Lua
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

      // Nuvens suaves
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

      // Silhueta distante conforme o tema (serra BH / skyline Shibuya / baía DM)
      const hy = piso(altura * 0.48);
      const corLonge = luz(tema.horizonteLongeDia, tema.horizonteLongeNoite);
      const corPerto = luz(tema.horizonteDia, tema.horizonteNoite);
      if (tema.horizonte === "serra") {
        // Serra do Curral / montanhas onduladas em duas camadas
        const serra1 = [{ x: 0, y: altura }, { x: 0, y: hy - 10 }];
        for (let x = 0; x <= largura + 40; x += 40) {
          const pico = Math.sin(x * 0.008) * 22 + Math.cos(x * 0.019) * 10;
          serra1.push({ x, y: hy - 22 - pico });
        }
        serra1.push({ x: largura, y: altura });
        poligono(ctx, serra1, rgba(corLonge, 0.48));

        const serra2 = [{ x: 0, y: altura }, { x: 0, y: hy + 4 }];
        for (let x = 0; x <= largura + 36; x += 36) {
          const pico = Math.sin(x * 0.011 + 1.4) * 14 + Math.cos(x * 0.025) * 7;
          serra2.push({ x, y: hy + 2 - pico });
        }
        serra2.push({ x: largura, y: altura });
        poligono(ctx, serra2, rgba(corPerto, 0.35));
      } else if (tema.horizonte === "skyline") {
        // Torres urbanas distantes com luzinhas calmas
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
        // Baía calma do Distrito DM com torres baixas no horizonte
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
      const { maxA, maxB, ROAD, SW, blocos, ruasA, ruasB, cruzamentos, praca } = layout;
      const baseTop = luz(tema.asfaltoDia, tema.asfaltoNoite);
      const baseEsq = luz(misturar(tema.baseDia, "#444860", 0.3), tema.baseNoite);
      const baseDir = luz(misturar(tema.baseDia, "#0d0f18", 0.45), misturar(tema.baseNoite, "#07070c", 0.4));
      const esp = 12;

      // Sombra geral da maquete isométrica
      quadSolo(ctx, 6, 6, maxA + 2, maxB + 2, -esp - 1, rgba("#080912", 0.32));

      // Pedestal 3D da cidade (laterais + topo do asfalto)
      const p010 = proj(0, maxB, -esp);
      const p110 = proj(maxA, maxB, -esp);
      const p100 = proj(maxA, 0, -esp);
      const p011 = proj(0, maxB, 0);
      const p111 = proj(maxA, maxB, 0);
      const p101 = proj(maxA, 0, 0);
      poligono(ctx, [p010, p110, p111, p011], baseEsq, tema.tinta, 1);
      poligono(ctx, [p110, p100, p101, p111], baseDir, tema.tinta, 1);
      quadSolo(ctx, 0, 0, maxA, maxB, 0, baseTop, tema.tinta, 1);

      // Reflexo úmido sutil no asfalto em chuva ou em Shibuya à noite
      if (chuva || (tema.id === "shibuya" && noite > 0.35)) {
        const corRef = tema.asfaltoReflexo;
        for (const r of ruasA) {
          quadSolo(ctx, 4, r.b0 + 6, maxA - 8, ROAD - 12, 0.1, rgba(corRef, chuva ? 0.14 : 0.1));
        }
      }

      // Faixas centrais das ruas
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

      // Faixas de pedestres nos cruzamentos (largas em Shibuya)
      const nListras = tema.id === "shibuya" ? 6 : 4;
      const corZebra = rgba(tema.creme, noite > 0.5 ? 0.65 : 0.88);
      for (const cz of cruzamentos) {
        // Borda sul/norte e leste/oeste
        for (let i = 0; i < nListras; i++) {
          const off = 3 + (i * (ROAD - 6)) / nListras;
          const larg = (ROAD - 6) / (nListras * 1.9);
          // Faixas nos lados das ruas conectadas
          if (cz.a0 > 0) quadSolo(ctx, cz.a0 - 5, cz.b0 + off, 4.5, larg, 0.2, corZebra);
          if (cz.a1 < maxA) quadSolo(ctx, cz.a1 + 0.5, cz.b0 + off, 4.5, larg, 0.2, corZebra);
          if (cz.b0 > 0) quadSolo(ctx, cz.a0 + off, cz.b0 - 5, larg, 4.5, 0.2, corZebra);
          if (cz.b1 < maxB) quadSolo(ctx, cz.a0 + off, cz.b1 + 0.5, larg, 4.5, 0.2, corZebra);
        }
      }

      // Calçadas elevadas com meio-fio em relevo
      const cTop = neve ? misturar(luz(tema.calcadaDia, tema.calcadaNoite), neveCor, 0.55) : luz(tema.calcadaDia, tema.calcadaNoite);
      const cDet = luz(tema.calcadaDetalheDia, tema.calcadaDetalheNoite);
      const cLadoE = luz(misturar(tema.meioFioTopo, "#4a4350", 0.35), tema.meioFioLado);
      const cLadoD = misturar(cLadoE, tema.tinta, 0.35);

      for (const bl of blocos) {
        caixaIso(ctx, bl.a0, bl.b0, bl.aw, bl.bw, 0, 2.2, cTop, cLadoE, cLadoD, tema.tinta, 0.65);

        // Padrão de calçada característico do tema
        if (tema.calcadaPadrao === "portuguesa") {
          // Mosaico português alternado (Savassi · BH)
          for (let da = 6; da < bl.aw - 6; da += 10) {
            for (let db = 6; db < bl.bw - 6; db += 10) {
              if (((da + db) / 10) % 2 === 0) {
                quadSolo(ctx, bl.a0 + da, bl.b0 + db, 4, 4, 2.3, rgba(cDet, 0.42));
              }
            }
          }
        } else if (tema.calcadaPadrao === "laje") {
          // Grelha urbana Shibuya
          for (let da = 12; da < bl.aw; da += 12) {
            const p1 = proj(bl.a0 + da, bl.b0, 2.3), p2 = proj(bl.a0 + da, bl.b0 + bl.bw, 2.3);
            ctx.strokeStyle = rgba(cDet, 0.4); ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          }
        } else {
          // Juntas quentes de pedra (Distrito DM)
          quadSolo(ctx, bl.a0 + 3, bl.b0 + 3, bl.aw - 6, bl.bw - 6, 2.25, null, rgba(cDet, 0.45), 0.5);
        }

        // Gramado em blocos de parque ou praça
        if (bl.tipo === "parque") {
          const gr = neve ? misturar(luz(tema.gramaDia, tema.gramaNoite), neveCor, 0.6) : luz(tema.gramaDia, tema.gramaNoite);
          quadSolo(ctx, bl.a0 + 6, bl.b0 + 6, bl.aw - 12, bl.bw - 12, 2.4, gr, tema.tinta, 0.5);
        } else if (bl.tipo === "praca" && praca) {
          const pisoCor = luz(tema.pracaDia, tema.pracaNoite);
          quadSolo(ctx, bl.a0 + 4, bl.b0 + 4, bl.aw - 8, bl.bw - 8, 2.35, pisoCor, rgba(tema.tinta, 0.5), 0.5);
          const gr = neve ? misturar(luz(tema.gramaDia, tema.gramaNoite), neveCor, 0.5) : luz(tema.gramaDia, tema.gramaNoite);
          quadSolo(ctx, bl.a0 + 7, bl.b0 + 7, bl.aw - 14, 14, 2.4, gr);
          // Espelho d'água pixel-art com reflexo
          const water = luz(tema.aguaDia, tema.aguaNoite);
          quadSolo(ctx, praca.lagoA0 - 1.5, praca.lagoB0 - 1.5, praca.lagoAw + 3, praca.lagoBw + 3, 2.45, tema.meioFioTopo, tema.tinta, 0.6);
          quadSolo(ctx, praca.lagoA0, praca.lagoB0, praca.lagoAw, praca.lagoBw, 2.5, water, tema.tinta, 0.5);
          // Marolinhas animadas
          for (let k = 0; k < 4; k++) {
            const waveOff = reduced ? 0 : ((quadro * 0.4 + k * 7) % (praca.lagoAw - 10));
            const pa = praca.lagoA0 + 4 + waveOff;
            const pb = praca.lagoB0 + 6 + k * 7;
            quadSolo(ctx, pa, pb, 5, 1.2, 2.6, rgba(tema.aguaBrilho, 0.52));
          }
          // Banco da praça
          caixaIso(ctx, bl.a0 + 18, bl.b0 + 16, 12, 4, 2.4, 5.2, "#b57e52", "#8e5c39", "#694127", tema.tinta, 0.5);
        }
      }
    }

    function desenharArvore(arv) {
      const { a, b, tam = 1, fase = 0 } = arv;
      const z0 = 2.2;
      const base = proj(a, b, z0);
      // Sombra de contato
      ctx.fillStyle = rgba("#111020", 0.32);
      ctx.beginPath(); ctx.ellipse(base.x + 2, base.y + 1, 7 * tam, 3.5 * tam, 0, 0, Math.PI * 2); ctx.fill();

      // Tronco
      const trH = 9 * tam;
      caixaIso(ctx, a - 1.5, b - 1.5, 3, 3, z0, z0 + trH, "#8f5f42", "#6e4630", "#523222", tema.tinta, 0.6);

      // Copa em 3 camadas sombreadas pixel-art
      const dx = vento(fase) * 0.8;
      const f0 = luz(tema.folhas[0], misturar(tema.folhas[0], "#14242c", 0.45));
      const f1 = luz(tema.folhas[1], misturar(tema.folhas[1], "#1c363e", 0.45));
      const f2 = luz(tema.folhas[2], misturar(tema.folhas[2], "#2a5458", 0.4));
      const f3 = neve ? neveCor : luz(tema.folhas[3], misturar(tema.folhas[3], "#4a807a", 0.35));

      caixaIso(ctx, a - 6.5 * tam + dx * 0.3, b - 6.5 * tam, 13 * tam, 13 * tam, z0 + trH - 2, z0 + trH + 4 * tam, f2, f1, f0, tema.tinta, 0.6);
      caixaIso(ctx, a - 4.8 * tam + dx * 0.6, b - 4.8 * tam, 9.6 * tam, 9.6 * tam, z0 + trH + 3 * tam, z0 + trH + 8.5 * tam, f3, f2, f1, tema.tinta, 0.55);
      // Flores ocasionais (ipê na Savassi, sakura calma em Shibuya, broto no DM)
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
        // Halo âmbar quente à noite
        ctx.fillStyle = rgba(tema.luzPoste, 0.14);
        ctx.beginPath(); ctx.arc(ptTopo.x, ptTopo.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(tema.luzPoste, 0.26);
        ctx.beginPath(); ctx.arc(ptTopo.x, ptTopo.y, 6.5, 0, Math.PI * 2); ctx.fill();
        // Poça de luz na calçada
        ctx.fillStyle = rgba(tema.luzPoste, 0.16);
        ctx.beginPath(); ctx.ellipse(ptBase.x, ptBase.y + 1, 9, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    function desenharJanelaIso(face, a0, b0, aw, bw, u, z, w, h, acesa, corVidro, corReflexo, corLuz) {
      let pts;
      if (face === "esq") {
        const b = b0 + bw;
        pts = [
          proj(a0 + u, b, z),
          proj(a0 + u + w, b, z),
          proj(a0 + u + w, b, z + h),
          proj(a0 + u, b, z + h),
        ];
      } else {
        const a = a0 + aw;
        pts = [
          proj(a, b0 + u, z),
          proj(a, b0 + u + w, z),
          proj(a, b0 + u + w, z + h),
          proj(a, b0 + u, z + h),
        ];
      }
      poligono(ctx, pts, acesa ? corLuz : corVidro, tema.tinta, 0.45);
      if (!acesa) {
        // Brilho sutil de vidro
        const pMid = { x: (pts[0].x + pts[3].x) * 0.5, y: (pts[0].y + pts[3].y) * 0.5 };
        ctx.strokeStyle = rgba(corReflexo, 0.65); ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(pMid.x, pMid.y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
      } else {
        // Núcleo creme quente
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

      // Sombra de contato projetada no chão
      quadSolo(ctx, a0 + 5, b0 + 3, aw + 3, bw + 4, z0 + 0.05, rgba("#0c0d1b", 0.35));

      // Contorno/base dourada se for o prédio atual
      if (atual) {
        quadSolo(ctx, a0 - 3, b0 - 3, aw + 6, bw + 6, z0 + 0.12, rgba(tema.ouro, 0.28), tema.ouro, 1.4);
      }

      // Corpo principal (3 faces sombreadas consistentemente)
      caixaIso(ctx, a0, b0, aw, bw, z0, z0 + h, corTopo, corEsq, corDir, tema.tinta, 0.95);

      // Porta frontal voltada para a calçada (+b)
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

      // --- Família 1: OFICINA (galpão shed, janelões largos, chaminé c/ fumaça ou caixa d'água) ---
      if (estilo === "oficina") {
        // Toldo industrial acima da porta
        caixaIso(ctx, pA - 4, b0 + bw, pLarg + 8, 4, z0 + pAlt, z0 + pAlt + 2.5, cor, misturar(cor, tema.creme, 0.2), misturar(cor, tema.tinta, 0.3), tema.tinta, 0.6);

        // Janelões largos em faixas
        const andares = Math.max(1, piso((h - 14) / 11));
        for (let a = 0; a < andares; a++) {
          const jz = z0 + 14 + a * 11;
          if (jz + 7 > z0 + h - 2) break;
          for (let j = 0; j < 2; j++) {
            desenharJanelaIso("esq", a0, b0, aw, bw, 5 + j * 21, jz, 15, 7, janelaAcesa(a * 5 + j), corVidro, corReflexo, corLuzJanela);
            desenharJanelaIso("dir", a0, b0, aw, bw, 5 + j * 21, jz, 15, 7, janelaAcesa(a * 5 + j + 2), corVidro, corReflexo, corLuzJanela);
          }
        }

        // Telhado shed com claraboia (2 dentes de serra)
        for (let k = 0; k < 2; k++) {
          const sa = a0 + 3 + k * ((aw - 6) * 0.5);
          const sw = (aw - 8) * 0.5;
          const p1 = proj(sa, b0 + 3, z0 + h);
          const p2 = proj(sa + sw, b0 + 3, z0 + h);
          const p3 = proj(sa + sw, b0 + bw - 3, z0 + h);
          const p4 = proj(sa, b0 + bw - 3, z0 + h);
          const p5 = proj(sa, b0 + 3, z0 + h + 7);
          const p6 = proj(sa, b0 + bw - 3, z0 + h + 7);
          poligono(ctx, [p1, p2, p3, p4], corTopo, tema.tinta, 0.5);
          poligono(ctx, [p1, p4, p6, p5], corReflexo, tema.tinta, 0.6); // claraboia inclinada
          poligono(ctx, [p4, p3, p6], corEsq, tema.tinta, 0.6);
        }

        // Chaminé com fumacinha sutil quando ativo ou caixa-d'água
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
          // Caixa-d'água sobre cavalete
          const tx = a0 + 6, ty = b0 + 6;
          caixaIso(ctx, tx, ty, 10, 10, z0 + h + 5, z0 + h + 13, misturar(cor, tema.creme, 0.4), cor, misturar(cor, tema.tinta, 0.35), tema.tinta, 0.65);
          ctx.strokeStyle = tema.tinta; ctx.lineWidth = 1.2;
          const b1 = proj(tx + 1, ty + 9, z0 + h), t1 = proj(tx + 1, ty + 9, z0 + h + 5);
          const b2 = proj(tx + 9, ty + 9, z0 + h), t2 = proj(tx + 9, ty + 9, z0 + h + 5);
          ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(t1.x, t1.y); ctx.moveTo(b2.x, b2.y); ctx.lineTo(t2.x, t2.y); ctx.stroke();
        }
      }

      // --- Família 2: TORRE (recuos/setbacks, fachada envidraçada horizontal, antena/LED) ---
      else if (estilo === "torre") {
        // Faixas horizontais de vidro curtain-wall
        const faixas = Math.max(2, piso((h - 14) / 8));
        for (let f = 0; f < faixas; f++) {
          const jz = z0 + 13 + f * 8;
          if (jz + 5 > z0 + h - 2) break;
          desenharJanelaIso("esq", a0, b0, aw, bw, 3, jz, aw - 6, 4.5, janelaAcesa(f * 3 + 1), corVidro, corReflexo, corLuzJanela);
          desenharJanelaIso("dir", a0, b0, aw, bw, 3, jz, bw - 6, 4.5, janelaAcesa(f * 3 + 2), corVidro, corReflexo, corLuzJanela);
        }

        // Recuo superior (setback)
        const sAw = aw * 0.66, sBw = bw * 0.66;
        const sA0 = a0 + (aw - sAw) * 0.5, sB0 = b0 + (bw - sBw) * 0.5;
        const sH = 14;
        caixaIso(ctx, sA0, sB0, sAw, sBw, z0 + h, z0 + h + sH, corTopo, corEsq, corDir, tema.tinta, 0.85);
        desenharJanelaIso("esq", sA0, sB0, sAw, sBw, 3, z0 + h + 4, sAw - 6, 5, janelaAcesa(99), corVidro, corReflexo, corLuzJanela);
        desenharJanelaIso("dir", sA0, sB0, sAw, sBw, 3, z0 + h + 4, sBw - 6, 5, janelaAcesa(98), corVidro, corReflexo, corLuzJanela);

        // Friso luminoso do tema (calmo em Shibuya)
        if (tema.neon) {
          const nc = tema.neon[n % tema.neon.length];
          const p1 = proj(a0 + 2, b0 + bw, z0 + h - 1);
          const p2 = proj(a0 + aw, b0 + bw, z0 + h - 1);
          const p3 = proj(a0 + aw, b0 + 2, z0 + h - 1);
          ctx.strokeStyle = nc; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.stroke();
        }

        // Antena com LED piscante
        const antB = proj(lote.cx, lote.cy, z0 + h + sH);
        const antT = proj(lote.cx, lote.cy, z0 + h + sH + 15);
        ctx.strokeStyle = tema.tinta; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(antB.x, antB.y); ctx.lineTo(antT.x, antT.y); ctx.stroke();
        ctx.strokeStyle = "#cbd5e6"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(antB.x, antB.y); ctx.lineTo(antT.x, antT.y); ctx.stroke();
        const pisca = reduced ? true : (quadro % 10 < 5);
        ctx.fillStyle = pisca ? "#ff5c6c" : "#80283c";
        ctx.fillRect(antT.x - 2, antT.y - 2, 4, 3);
        if (pisca) {
          ctx.fillStyle = rgba("#ff5c6c", 0.35);
          ctx.beginPath(); ctx.arc(antT.x, antT.y, 5, 0, Math.PI * 2); ctx.fill();
        }
      }

      // --- Família 3: JARDIM (sacadas, floreiras, copa/pergolado no terraço, toldo creme) ---
      else {
        // Toldo creme listrado na entrada
        const tA = pA - 5;
        for (let s = 0; s < 4; s++) {
          const faixaCor = s % 2 === 0 ? tema.creme : cor;
          caixaIso(ctx, tA + s * 5, b0 + bw, 5, 4.5, z0 + pAlt, z0 + pAlt + 2.5, faixaCor, faixaCor, misturar(faixaCor, tema.tinta, 0.25), tema.tinta, 0.45);
        }

        // Janelas com sacadas e floreiras verdes
        const andares = Math.max(1, piso((h - 13) / 11));
        for (let a = 0; a < andares; a++) {
          const jz = z0 + 13 + a * 11;
          if (jz + 7 > z0 + h - 2) break;
          for (let j = 0; j < 2; j++) {
            const u = 6 + j * 20;
            desenharJanelaIso("esq", a0, b0, aw, bw, u, jz, 12, 6.5, janelaAcesa(a * 4 + j), corVidro, corReflexo, corLuzJanela);
            // Floreira
            caixaIso(ctx, a0 + u - 1, b0 + bw, 14, 2.2, jz - 2, jz, tema.folhas[2], tema.folhas[1], tema.folhas[0], tema.tinta, 0.45);
            desenharJanelaIso("dir", a0, b0, aw, bw, u, jz, 12, 6.5, janelaAcesa(a * 4 + j + 2), corVidro, corReflexo, corLuzJanela);
          }
        }

        // Pergolado + copa verde no terraço
        const fTop = neve ? neveCor : tema.folhas[2];
        const fMid = tema.folhas[1];
        caixaIso(ctx, a0 + 4, b0 + 4, aw - 8, bw - 8, z0 + h, z0 + h + 2.5, tema.meioFioTopo, "#c9b394", "#9e886c", tema.tinta, 0.55);
        // Vigas do pergolado
        for (let k = 0; k < 3; k++) {
          const va = a0 + 8 + k * 12;
          const p1 = proj(va, b0 + 6, z0 + h + 8);
          const p2 = proj(va, b0 + bw - 6, z0 + h + 8);
          ctx.strokeStyle = "#8a5c3c"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
        // Folhagem viva no terraço
        caixaIso(ctx, a0 + 7, b0 + 7, 13, 13, z0 + h + 2, z0 + h + 8.5, fTop, fMid, tema.folhas[0], tema.tinta, 0.55);
        caixaIso(ctx, a0 + aw - 19, b0 + 10, 11, 11, z0 + h + 2, z0 + h + 7, tema.folhas[3], fTop, fMid, tema.tinta, 0.5);
        if (!neve) {
          const fl = proj(a0 + 13, b0 + 14, z0 + h + 9);
          ctx.fillStyle = tema.flor; ctx.fillRect(fl.x - 1, fl.y - 1, 3, 3);
        }
      }

      // Topo em tela para placa, selo e seta do prédio atual
      const topoZ = z0 + h + (estilo === "torre" ? 28 : estilo === "oficina" ? 16 : 12);
      const ptTopo = proj(lote.cx, lote.cy, topoZ);

      // Seta dourada discreta no prédio 'atual'
      if (atual) {
        const bob = reduced ? 0 : (quadro % 8 < 4 ? 0 : -2.5);
        const sy = ptTopo.y - 18 + bob;
        poligono(ctx, [
          { x: ptTopo.x - 6, y: sy - 6 },
          { x: ptTopo.x + 6, y: sy - 6 },
          { x: ptTopo.x, y: sy + 1 },
        ], tema.ouro, tema.tinta, 1.2);
      }

      // Selo pixel-art nítido de espera/estado
      if (p.bloqueios > 0) {
        desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "!", "#e0a84a");
      } else if (p.esperas > 0) {
        desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "?", "#ffdd86");
      } else if (p.ativas > 0 || p.trabalhos > 0) {
        desenharSelo(ptTopo.x + 18, ptTopo.y - 4, "✓", "#5fc48a");
      }

      // Área de clique em coordenadas lógicas do canvas (0..largura, 0..altura)
      const hullWorld = [
        proj(a0, b0, z0 + h),
        proj(a0 + aw, b0, z0 + h),
        proj(a0 + aw, b0, z0),
        proj(a0 + aw, b0 + bw, z0),
        proj(a0, b0 + bw, z0),
        proj(a0, b0 + bw, z0 + h),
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
        id: p.id,
        nome: p.nome || p.id,
        cor,
        atual,
        depth: lote.depth,
        placaPos: proj(lote.cx, b0 + bw + 5, z0 + 1),
        area: {
          id: p.id,
          x: Math.round(minX),
          y: Math.round(minY),
          w: Math.max(1, Math.round(maxX - minX)),
          h: Math.max(1, Math.round(maxY - minY)),
          depth: lote.depth,
          poly,
        },
      };
    }

    // --- Pedestres pixel-art nas calçadas ---
    function gerarPedestres() {
      const lista = [];
      const lotesMap = new Map(layout.lotes.map(l => [l.id, l]));
      const pessoasTotal = Math.max(3, Math.min(18, layout.lotes.length * 2 + 2));

      for (let i = 0; i < pessoasTotal; i++) {
        // Prioriza trajetos entre prédios conectados ou em rota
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
          // Passeio contínuo pelas calçadas ao longo das ruas horizontais/verticais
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
        lista.push({ tipo: "pedestre", a, b, i, dir, depth: a + b + 0.5 });
      }
      return lista;
    }

    function desenharPedestre(ped) {
      const { a, b, i, dir } = ped;
      const pele = ["#f2b386", "#a86452", "#e69c6d"][i % 3];
      const roupa = ["#e9556e", "#4fc4b4", "#e69b3d", "#9a7be0", "#6ba4e8"][i % 5];
      const passo = reduced ? 0 : [0, 1, 0, -1][(piso(quadro / 3) + i) % 4];
      const pt = proj(a, b, 2.2);
      const x = Math.round(pt.x), y = Math.round(pt.y);

      // Sombra de contato nos pés
      ctx.fillStyle = rgba("#0d0e1a", 0.42);
      ctx.fillRect(x - 3, y - 1, 6, 2);
      // Pernas
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2 + passo * 0.5, y - 3, 2, 3);
      ctx.fillRect(x + 1 - passo * 0.5, y - 3, 2, 3);
      // Tronco
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 3, y - 8, 6, 6);
      ctx.fillStyle = roupa;
      ctx.fillRect(x - 2, y - 7, 4, 4);
      // Cabeça
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x - 2, y - 12, 5, 5);
      ctx.fillStyle = pele;
      ctx.fillRect(x - 1, y - 11, 3, 3);
      // Olhinho na direção
      ctx.fillStyle = tema.tinta;
      ctx.fillRect(x + (dir > 0 ? 1 : -1), y - 10, 1, 1);
      // Guarda-chuva em clima chuvoso
      if (chuva) {
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(x, y - 14, 1, 7);
        ctx.fillStyle = roupa;
        ctx.fillRect(x - 5, y - 16, 11, 2);
        ctx.fillRect(x - 3, y - 17, 7, 1);
      }
    }

    // --- Tráfego leve sem colisões + Van de entregas ---
    function gerarVeiculos() {
      const lista = [];
      const { ruasA, maxA, ROAD, lotes } = layout;
      const coresCar = ["#ef6458", "#ffc54d", "#6dc8df", "#a78be6", "#f0efe6"];
      const dist = maxA + 20;

      // Garante espaçamento mínimo nas faixas opostas
      const faixas = Math.min(3, ruasA.length);
      for (let rIdx = 0; rIdx < faixas; rIdx++) {
        const r = ruasA[rIdx];
        const porFaixa = Math.max(1, Math.min(2, piso(maxA / 150)));
        for (let s = 0; s < porFaixa; s++) {
          // Faixa +a (b = b0 + ROAD*0.72) e faixa -a (b = b0 + ROAD*0.28)
          const dir = (rIdx % 2 === 0) ? 1 : -1;
          const b = r.b0 + ROAD * (dir > 0 ? 0.72 : 0.28);
          const off = (s * dist) / porFaixa + rIdx * 47;
          const pos = reduced ? (off % maxA) : (ciclo(off + quadro * 2.1 * dir, dist) - 10);
          if (pos > -8 && pos < maxA + 8) {
            lista.push({
              tipo: "carro", a: pos, b, dir,
              cor: coresCar[(rIdx * 3 + s) % coresCar.length],
              carga: null,
              depth: pos + b + 0.6,
            });
          }
        }
      }

      // Van de entregas quando houver rotas ativas
      const lotesMap = new Map(lotes.map(l => [l.id, l]));
      const ativas = rotas.filter(r => r && r.de !== r.para && (lotesMap.has(r.de) || lotesMap.has(r.para)));
      if (ativas.length) {
        const rota = ativas[piso(quadro / 60) % ativas.length];
        const de = lotesMap.get(rota.de), para = lotesMap.get(rota.para);
        const f = reduced ? 0.5 : limitar(((quadro % 60) - 4) / 52);
        const smooth = f * f * (3 - 2 * f);
        const a1 = de ? de.porta.a : 0;
        const b1 = de ? de.porta.b + 5 : ROAD * 0.7;
        const a2 = para ? para.porta.a : maxA;
        const b2 = para ? para.porta.b + 5 : ROAD * 0.7;
        const a = a1 + (a2 - a1) * smooth;
        const b = b1 + (b2 - b1) * smooth;
        lista.push({
          tipo: "carro", a, b,
          dir: Math.sign(a2 - a1) || 1,
          cor: hex(para?.predio?.cor || tema.ouro),
          carga: hex(de?.predio?.cor || tema.creme),
          depth: a + b + 0.8,
        });
      }
      return lista;
    }

    function desenharCarro(v) {
      const { a, b, dir, cor, carga } = v;
      const aw = carga ? 15 : 13;
      const bw = 7.5;
      const h = carga ? 7.5 : 5;
      const a0 = a - aw * 0.5, b0 = b - bw * 0.5;
      const z0 = 0.4;

      // Sombra de contato
      quadSolo(ctx, a0 + 1, b0 + 1, aw, bw, 0.25, rgba("#0c0d1b", 0.42));

      // Faróis à noite ou chuva
      if (noite > 0.3 || chuva) {
        const fa = dir > 0 ? a0 + aw : a0;
        const cone = [
          proj(fa, b0 + 0.5, 1.5),
          proj(fa + dir * 16, b0 - 3, 0.3),
          proj(fa + dir * 16, b0 + bw + 3, 0.3),
          proj(fa, b0 + bw - 0.5, 1.5),
        ];
        poligono(ctx, cone, rgba("#fff3b0", 0.22));
      }

      // Carroceria isométrica
      const corTopo = carga ? tema.creme : misturar(cor, "#fff4dc", 0.24);
      const corEsq = carga ? tema.creme : cor;
      const corDir = misturar(corEsq, tema.tinta, 0.38);
      caixaIso(ctx, a0, b0, aw, bw, z0 + 1.2, z0 + h, corTopo, corEsq, corDir, tema.tinta, 0.7);

      if (carga) {
        // Faixa de identidade da caixa de entrega na van
        const p1 = proj(a0 + 1, b0 + bw, z0 + 3);
        const p2 = proj(a0 + aw - 5, b0 + bw, z0 + 3);
        ctx.strokeStyle = carga; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      } else {
        // Cabine/vidros
        caixaIso(ctx, a0 + 3, b0 + 0.8, aw - 6, bw - 1.6, z0 + h, z0 + h + 3, misturar(cor, "#fff4dc", 0.3), "#4d789e", "#2d4c6b", tema.tinta, 0.6);
      }

      // Rodas pixel-art
      for (const da of [2.5, aw - 3.5]) {
        const pw = proj(a0 + da, b0 + bw, z0 + 0.6);
        ctx.fillStyle = tema.tinta;
        ctx.fillRect(Math.round(pw.x - 1.5), Math.round(pw.y - 1.5), 3, 3);
      }
      // Luz traseira
      const tl = proj(dir > 0 ? a0 : a0 + aw, b0 + bw * 0.5, z0 + 3);
      ctx.fillStyle = "#ff6157";
      ctx.fillRect(Math.round(tl.x - 1), Math.round(tl.y - 1), 2, 2);
    }

    // --- Arcos de conexões entre prédios ---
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
        const passos = 20;
        for (let s = 0; s <= passos; s++) {
          const u = s / passos;
          const x = (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * mx + u * u * p2.x;
          const y = (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * my + u * u * p2.y;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        // Pulso discreto viajando ao longo do arco
        const u = reduced ? 0.5 : (((quadro * 0.04) + i * 0.37) % 1);
        const px = (1 - u) * (1 - u) * p1.x + 2 * (1 - u) * u * mx + u * u * p2.x;
        const py = (1 - u) * (1 - u) * p1.y + 2 * (1 - u) * u * my + u * u * p2.y;
        ctx.fillStyle = corPulso;
        ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // --- Precipitação e névoa (coordenadas de tela) ---
    function desenharClima() {
      if (clima === "neblina") {
        ctx.fillStyle = rgba("#d2dae8", 0.24);
        ctx.fillRect(0, 0, largura, altura);
        return;
      }
      if (!chuva && !neve) return;
      const flash = clima === "tempestade" && !reduced && (quadro % 95 === 0 || quadro % 95 === 1);
      if (flash) {
        ctx.fillStyle = rgba("#eef6ff", 0.22);
        ctx.fillRect(0, 0, largura, altura);
      }
      const qtd = Math.max(12, piso(largura * (clima === "tempestade" ? 0.28 : clima === "garoa" ? 0.07 : 0.16)));
      for (let i = 0; i < qtd; i++) {
        const y = reduced ? ((i * 53) % altura) : ((i * 53 + quadro * (neve ? 2 + (i % 2) : 9 + (i % 5))) % altura);
        const x = ciclo(i * 127 - (neve ? 0 : piso(y / 3)), largura);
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

    // --- Renderização principal ---
    let areas = [];
    ctx.save();
    try {
      desenharCeuEHorizonte();

      // Mundo isométrico sob transformação de câmera
      ctx.save();
      ctx.translate(largura * 0.5, altura * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      desenharBaseEChao();

      // Junta todos os elementos com profundidade e ordena via painter's algorithm
      const itens = [];
      for (const l of layout.lotes) itens.push({ tipo: "predio", depth: l.depth, ref: l });
      for (const arv of layout.arvores) itens.push({ tipo: "arvore", depth: arv.depth, ref: arv });
      for (const p of layout.postes) itens.push({ tipo: "poste", depth: p.depth, ref: p });
      for (const ped of gerarPedestres()) itens.push({ tipo: "pedestre", depth: ped.depth, ref: ped });
      for (const v of gerarVeiculos()) itens.push({ tipo: "carro", depth: v.depth, ref: v });

      const ordenados = ordenarProfundidade(itens);
      const placas = [];
      for (const it of ordenados) {
        if (it.tipo === "predio") {
          const info = desenharPredio(it.ref);
          areas.push(info.area);
          placas.push(info);
        } else if (it.tipo === "arvore") {
          desenharArvore(it.ref);
        } else if (it.tipo === "poste") {
          desenharPoste(it.ref);
        } else if (it.tipo === "pedestre") {
          desenharPedestre(it.ref);
        } else if (it.tipo === "carro") {
          desenharCarro(it.ref);
        }
      }

      // Arcos de conexão por cima dos telhados
      desenharConexoes();

      // Placas de alto contraste por cima da cena para nunca ficarem cortadas por árvores
      for (const pl of placas) {
        desenharPlaca(pl.placaPos.x, pl.placaPos.y, pl.nome, pl.cor, pl.atual);
      }

      ctx.restore();

      // Clima em coordenadas de tela
      desenharClima();
    } finally {
      ctx.restore();
    }
    return areas;
  }

  const api = {
    TEMAS,
    proj,
    unproj,
    ordenarProfundidade,
    obterTema,
    calcularLayout,
    alturaPredio,
    criarCamera,
    enquadrarCamera,
    moverCamera,
    aplicarZoom,
    resetarCamera,
    hitTest,
    desenhar,
  };
  return api;
})();

if (typeof window !== "undefined") window.DistritoIso = DistritoIso;
if (typeof module !== "undefined" && module.exports) module.exports = DistritoIso;
