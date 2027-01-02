// Áudio ambiental e trilha procedural espacial opt-in da Sala de Comando (Firmópolis · Onda 2).
// 100% Web Audio API local/procedural (zero CDN, zero arquivos externos).
// Estritamente opt-in: ativo=false no boot, NUNCA cria AudioContext sem clique explícito.
"use strict";

const DistritoAudio = (() => {
  const MAX_GAIN = 0.14;
  const limitar = (n, min = 0, max = 1) => Math.max(min, Math.min(max, Number(n) || 0));

  // Progressões harmônicas calmas distintas por tema (frequências em Hz)
  const TRILHAS = {
    dm: {
      nome: "Lo-fi Noturno",
      bpm: 74,
      onda: "triangle",
      corteFiltro: 680,
      delay: 0.03,
      pico: 0.16,
      tipoAmbiente: "lago",
      acordes: [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [130.81, 164.81, 196.0, 246.94], // Cmaj7
      ],
    },
    savassi: {
      nome: "Bossa Solar",
      bpm: 92,
      onda: "sine",
      corteFiltro: 1150,
      delay: 0.14,
      pico: 0.16,
      tipoAmbiente: "lago",
      acordes: [
        [146.83, 220.0, 277.18, 369.99], // Dmaj7
        [123.47, 185.0, 220.0, 293.66],  // Bm7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [110.0, 164.81, 196.0, 277.18],  // A7
      ],
    },
    rio: {
      nome: "Samba-Bossa Carioca",
      bpm: 96,
      onda: "sine",
      corteFiltro: 1280,
      delay: 0.12,
      pico: 0.17,
      tipoAmbiente: "mar",
      acordes: [
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [146.83, 196.0, 220.0, 261.63],  // D7sus4
      ],
    },
    shibuya: {
      nome: "City-Pop Calmo",
      bpm: 102,
      onda: "sine",
      corteFiltro: 960,
      delay: 0.09,
      pico: 0.18,
      tipoAmbiente: "urbano",
      acordes: [
        [130.81, 155.56, 233.08, 293.66], // Cm9
        [103.83, 155.56, 196.0, 261.63],  // Abmaj7
        [174.61, 207.65, 261.63, 311.13], // Fm9
        [196.0, 246.94, 293.66, 349.23],  // G7
      ],
    },
    ny: {
      nome: "Jazz SoHo Noturno",
      bpm: 86,
      onda: "triangle",
      corteFiltro: 820,
      delay: 0.06,
      pico: 0.15,
      tipoAmbiente: "urbano",
      acordes: [
        [116.54, 155.56, 196.0, 261.63], // Bbmaj9
        [130.81, 155.56, 196.0, 233.08], // Cm7
        [174.61, 207.65, 261.63, 311.13], // Fm7
        [146.83, 174.61, 207.65, 261.63], // Dm7b5
      ],
    },
    paris: {
      nome: "Valsa do Sena",
      bpm: 84,
      onda: "sine",
      corteFiltro: 1020,
      delay: 0.16,
      pico: 0.15,
      tipoAmbiente: "rio",
      acordes: [
        [164.81, 196.0, 246.94, 329.63], // Em
        [130.81, 164.81, 196.0, 246.94], // Cmaj7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [123.47, 146.83, 185.0, 246.94], // Bm7
      ],
    },
  };

  const TEMAS_OK = ["dm", "savassi", "rio", "shibuya", "ny", "paris"];
  const NIVEL_CHUVA = { limpo: 0, nublado: 0.04, neblina: 0.05, neve: 0.03, garoa: 0.25, chuva: 0.55, tempestade: 0.85 };

  let ativo = false;
  let tema = "dm";
  let clima = "limpo";
  let proximidadeLago = 0;
  let ctx = null;
  let master = null;
  let comp = null;
  let ganhoChuva = null;
  let ganhoLago = null;
  let timer = null;
  let passo = 0;
  let ultimaNota = 0;
  let ultimoEfeito = "";
  let noiseNodes = [];

  function normalizarTema(t) {
    return TEMAS_OK.includes(t) ? t : "dm";
  }

  function definirGanhoSuave(param, valor, agora) {
    if (!param) return;
    if (typeof param.setTargetAtTime === "function") param.setTargetAtTime(valor, agora, 0.12);
    else param.value = valor;
  }

  function criarNoRuido(audioCtx, filtroTipo, freq, q = 0.8) {
    if (!audioCtx.createBuffer || !audioCtx.createBufferSource) return null;
    const len = Math.max(1024, (audioCtx.sampleRate || 44100) * 2);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate || 44100);
    const data = buf.getChannelData ? buf.getChannelData(0) : null;
    if (data) {
      let ult = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        ult = (ult + 0.02 * w) / 1.02;
        data[i] = ult * 2.2;
      }
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filtro = audioCtx.createBiquadFilter ? audioCtx.createBiquadFilter() : null;
    if (filtro) {
      filtro.type = filtroTipo;
      if (filtro.frequency) filtro.frequency.value = freq;
      if (filtro.Q) filtro.Q.value = q;
    }
    const ganho = audioCtx.createGain();
    if (ganho.gain) ganho.gain.value = 0;

    if (filtro) {
      src.connect(filtro);
      filtro.connect(ganho);
    } else {
      src.connect(ganho);
    }
    ganho.connect(comp || master);
    src.start?.();
    noiseNodes.push(src);
    return ganho;
  }

  function aplicarGanhosAmbiente() {
    if (!ctx || !ativo) return;
    const agora = ctx.currentTime || 0;
    const cfg = TRILHAS[tema] || TRILHAS.dm;
    const nivelChuva = Object.hasOwn(NIVEL_CHUVA, clima) ? NIVEL_CHUVA[clima] : 0;
    definirGanhoSuave(ganhoChuva?.gain, nivelChuva * 0.12, agora);
    const ganhoBaseAgua = cfg.tipoAmbiente === "mar"
      ? Math.max(0.45, limitar(proximidadeLago)) * (0.065 + 0.025 * Math.sin(passo * 0.9))
      : cfg.tipoAmbiente === "rio"
        ? Math.max(0.3, limitar(proximidadeLago)) * 0.055
        : cfg.tipoAmbiente === "urbano"
          ? 0.018
          : limitar(proximidadeLago) * 0.075;
    definirGanhoSuave(ganhoLago?.gain, ganhoBaseAgua, agora);
  }

  function tocarAcorde() {
    if (!ativo || !ctx || !master) return;
    const cfg = TRILHAS[tema] || TRILHAS.dm;
    const acorde = cfg.acordes[passo % cfg.acordes.length];
    const agora = ctx.currentTime || 0;
    const dur = (60 / cfg.bpm) * 2.2;

    const filtro = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
    if (filtro) {
      filtro.type = "lowpass";
      if (filtro.frequency) filtro.frequency.value = cfg.corteFiltro;
      filtro.connect(comp || master);
    }
    const destino = filtro || comp || master;

    for (let i = 0; i < acorde.length; i++) {
      const freq = acorde[i];
      if (!ctx.createOscillator || !ctx.createGain) break;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = cfg.onda;
      if (osc.frequency) osc.frequency.value = freq;
      const delay = i * (cfg.delay ?? 0.03);
      const t0 = agora + delay;
      const pico = (cfg.pico ?? 0.16) / Math.max(1, acorde.length);
      if (g.gain) {
        if (typeof g.gain.setValueAtTime === "function") g.gain.setValueAtTime(0.0001, t0);
        else g.gain.value = 0.0001;
        g.gain.linearRampToValueAtTime?.(pico, t0 + 0.08);
        g.gain.exponentialRampToValueAtTime?.(0.0001, t0 + dur);
      }
      osc.connect(g);
      g.connect(destino);
      osc.start?.(t0);
      osc.stop?.(t0 + dur + 0.05);
      ultimaNota = freq;
    }
    passo++;
  }

  function agendarLoop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (!ativo) return;
    const cfg = TRILHAS[tema] || TRILHAS.dm;
    const intervaloMs = Math.max(600, Math.round((60 / cfg.bpm) * 2000));
    tocarAcorde();
    timer = setInterval(tocarAcorde, intervaloMs);
  }

  function pararNos() {
    if (timer) { clearInterval(timer); timer = null; }
    for (const s of noiseNodes) {
      try { s.stop?.(); } catch { /* noop */ }
      try { s.disconnect?.(); } catch { /* noop */ }
    }
    noiseNodes = [];
    if (master?.gain) {
      try {
        if (typeof master.gain.setValueAtTime === "function") master.gain.setValueAtTime(0, ctx?.currentTime || 0);
        else master.gain.value = 0;
      } catch { /* noop */ }
    }
  }

  function criarAudioContext(factory) {
    if (typeof factory === "function") return factory();
    if (typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) return new AC();
    }
    return null;
  }

  function ativar(opts = {}) {
    if (opts.tema) tema = normalizarTema(opts.tema);
    if (opts.clima) clima = String(opts.clima);
    if (Number.isFinite(opts.proximidadeLago)) proximidadeLago = limitar(opts.proximidadeLago);

    if (!ctx) {
      ctx = criarAudioContext(opts.ctxFactory);
      if (!ctx) return false;
      master = ctx.createGain();
      if (master.gain) master.gain.value = 0;
      master.connect(ctx.destination);

      if (typeof ctx.createDynamicsCompressor === "function") {
        comp = ctx.createDynamicsCompressor();
        comp.connect(master);
      } else {
        comp = master;
      }
      ganhoChuva = criarNoRuido(ctx, "lowpass", 950, 0.7);
      ganhoLago = criarNoRuido(ctx, "bandpass", 520, 1.4);
    }

    ctx.resume?.();
    if (!noiseNodes.length) {
      ganhoChuva = criarNoRuido(ctx, "lowpass", 950, 0.7);
      ganhoLago = criarNoRuido(ctx, "bandpass", 520, 1.4);
    }
    ativo = true;
    definirGanhoSuave(master.gain, MAX_GAIN, ctx.currentTime || 0);
    aplicarGanhosAmbiente();
    agendarLoop();
    return true;
  }

  function desativar() {
    ativo = false;
    pararNos();
    try { ctx?.suspend?.(); } catch { /* noop */ }
    return false;
  }

  function alternar(opts = {}) {
    return ativo ? desativar() : ativar(opts);
  }

  function definirTema(novoTema) {
    const t = normalizarTema(novoTema);
    if (t === tema) return tema;
    tema = t;
    passo = 0;
    if (ativo) agendarLoop();
    return tema;
  }

  function atualizarAmbiente({ clima: novoClima, proximidadeLago: prox } = {}) {
    if (typeof novoClima === "string" && novoClima) clima = novoClima;
    if (Number.isFinite(prox)) proximidadeLago = limitar(prox);
    aplicarGanhosAmbiente();
  }

  function tocarEfeito(tipo = "chime") {
    ultimoEfeito = String(tipo || "chime");
    if (!ativo || !ctx || !master || !ctx.createOscillator || !ctx.createGain) return false;
    const mapa = {
      agua: [659.25, 880, 0.24],
      cafe: [523.25, 659.25, 0.2],
      bonde: [587.33, 440, 0.28],
      coreto: [783.99, 1046.5, 0.22],
      hachiko: [880, 1174.66, 0.25],
      semaforo: [698.46, 698.46, 0.16],
      konbini: [659.25, 523.25, 0.22],
      torre: [392.0, 523.25, 0.4],
      bondinho: [587.33, 739.99, 0.28],
      subway: [440.0, 329.63, 0.3],
      eiffel: [523.25, 659.25, 0.35],
      bistro: [698.46, 880.0, 0.22],
      chime: [523.25, 783.99, 0.2],
    };
    const [f1, f2, dur] = Object.hasOwn(mapa, tipo) ? mapa[tipo] : mapa.chime;
    const agora = ctx.currentTime || 0;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    if (osc.frequency) {
      if (typeof osc.frequency.setValueAtTime === "function") osc.frequency.setValueAtTime(f1, agora);
      else osc.frequency.value = f1;
      osc.frequency.exponentialRampToValueAtTime?.(f2, agora + dur * 0.6);
    }
    if (g.gain) {
      if (typeof g.gain.setValueAtTime === "function") g.gain.setValueAtTime(0.0001, agora);
      else g.gain.value = 0.0001;
      g.gain.linearRampToValueAtTime?.(0.18, agora + 0.02);
      g.gain.exponentialRampToValueAtTime?.(0.0001, agora + dur);
    }
    osc.connect(g);
    g.connect(comp || master);
    osc.start?.(agora);
    osc.stop?.(agora + dur + 0.03);
    return true;
  }

  function estado() {
    return {
      ativo,
      tema,
      clima,
      proximidadeLago,
      temContexto: Boolean(ctx),
      maxGain: MAX_GAIN,
      ultimaNota,
      ultimoEfeito,
    };
  }

  return {
    TRILHAS,
    TEMAS_OK,
    MAX_GAIN,
    ativar,
    desativar,
    alternar,
    definirTema,
    atualizarAmbiente,
    tocarEfeito,
    estado,
  };
})();

if (typeof window !== "undefined") window.DistritoAudio = DistritoAudio;
if (typeof module !== "undefined" && module.exports) module.exports = DistritoAudio;
