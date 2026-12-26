// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Passagem de Turno (Handover) e Boletim Visual Pixel-Art do Dia.
// O cartão PNG contém apenas contagens agregadas reais e clima — nunca texto privado de tarefas ou conversas.
"use strict";
(function (global) {
  function dataFormatada(ts = Date.now()) {
    try {
      return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(ts);
    } catch {
      return new Date(ts).toISOString();
    }
  }

  function gerarPassagemMarkdown(snap, agora = Date.now()) {
    const empresa = snap?.empresa || "Firmópolis";
    const andar = snap?.andar || "Andar principal";
    const cobertura = snap?.cobertura || { completa: false, aviso: "Sem leitura confirmada das fontes." };
    const fontes = Array.isArray(snap?.fontes) ? snap.fontes : [];
    const pendencias = Array.isArray(snap?.pendencias) ? snap.pendencias : [];
    const bloqueiosCidade = Array.isArray(snap?.bloqueiosCidade) ? snap.bloqueiosCidade : [];
    const salas = Array.isArray(snap?.salas) ? snap.salas : [];

    const linhas = [
      `# Passagem de Turno · ${empresa}`,
      "",
      `- **Andar:** ${andar}`,
      `- **Gerado em:** ${dataFormatada(agora)}`,
      `- **Cobertura das fontes:** ${cobertura.completa ? "Completa nas fontes ativas" : (cobertura.aviso || "Parcial / indisponível")}`,
      "",
      "## Saúde das fontes",
      "",
    ];
    if (!fontes.length) {
      linhas.push("- Nenhuma fonte reportada nesta leitura.");
    } else {
      for (const f of fontes) linhas.push(`- **${f.nome}:** ${f.rotulo}`);
    }

    linhas.push("", "## Pendências abertas", "");
    if (!pendencias.length) {
      linhas.push(cobertura.completa
        ? "- Nenhuma pendência aberta nas fontes ativas."
        : "- Nenhuma pendência visível na parte lida (confira as fontes com leitura incompleta).");
    } else {
      for (const p of pendencias) {
        linhas.push(`- [${p.tipo || "Pendência"}] ${p.titulo}${p.detalhe ? ` _(${p.detalhe})_` : ""}`);
      }
    }

    linhas.push("", "## Bloqueios e caminho crítico na Cidade", "");
    if (!bloqueiosCidade.length) {
      linhas.push("- Nenhuma missão bloqueada registrada no plano deste andar.");
    } else {
      for (const m of bloqueiosCidade) {
        linhas.push(`- ${m.titulo}${m.dependeTitulo ? ` _(aguarda: ${m.dependeTitulo})_` : ""}`);
      }
    }

    linhas.push("", "## Salas com atividade agora", "");
    if (!salas.length) {
      linhas.push("- Nenhuma sala ocupada no momento.");
    } else {
      for (const s of salas) {
        linhas.push(`- **${s.nome}:** ${s.ocupados} no local${s.esperando ? ` · ${s.esperando} esperando` : ""}`);
      }
    }

    return linhas.join("\n") + "\n";
  }

  function gerarResumoPublicoMarkdown(snap, agora = Date.now()) {
    const empresa = snap?.empresa || "Firmópolis";
    const c = snap?.contagens || {};
    const cid = snap?.cidade || { ativas: 0, bloqueadas: 0, entregues: 0 };
    const notaCobertura = snap?.cobertura?.completa
      ? "Cobertura completa nas fontes ativas."
      : (snap?.cobertura?.aviso || "Inclui apenas o recorte visível das fontes ativas.");
    return [
      `# Boletim do Dia · ${empresa}`,
      "",
      `Data: ${dataFormatada(agora)} · ${snap?.periodo || "Ao vivo"}`,
      "",
      `- Trabalhando agora: **${c.trab || 0}**`,
      `- Esperando decisão: **${c.esp || 0}**`,
      `- Entregas na Cidade: **${cid.entregues || 0}** (${cid.ativas || 0} ativas · ${cid.bloqueadas || 0} bloqueadas)`,
      `- Fontes ativas: **${(snap?.fontes || []).filter(f => f.estado === "pronto" || f.estado === "parcial").length}**`,
      `- Cobertura: ${notaCobertura}`,
      "",
      "_Gerado localmente no Firmópolis, sem textos privados de tarefas ou conversas._",
      "",
    ].join("\n");
  }

  // Cartão pixel-art 640x360 determinístico e livre de texto privado.
  function desenharCartaoPixel(ctx, w, h, snap, agora = Date.now()) {
    const r = (x, y, a, b, cor) => {
      ctx.fillStyle = cor;
      ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(a)), Math.max(1, Math.round(b)));
    };
    const escuro = (snap?.escuro ?? 0.8) > 0.45;
    const ceu = escuro ? ["#0b1024", "#141d39", "#232a54", "#3c3b6d"] : ["#3978bd", "#529bd6", "#7cc4e6", "#d8e9e8"];
    const faixa = Math.ceil(h / ceu.length);
    for (let i = 0; i < ceu.length; i++) r(0, i * faixa, w, faixa + 1, ceu[i]);

    // Estrelas à noite ou nuvens leves de dia
    if (escuro) {
      for (let i = 0; i < 42; i++) {
        const x = (i * 97 + 23) % (w - 16) + 8;
        const y = (i * 53 + 11) % 130 + 10;
        r(x, y, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2, i % 3 === 0 ? "#fff4dc" : "#9bb0dc");
      }
      // Lua pixelada
      r(w - 92, 30, 32, 32, "#fff4dc");
      r(w - 86, 26, 20, 40, "#fff4dc");
      r(w - 96, 36, 40, 20, "#fff4dc");
      r(w - 84, 36, 8, 8, "#d9dff5");
    } else {
      for (let i = 0; i < 4; i++) {
        const x = 40 + i * 155, y = 26 + (i % 2) * 18;
        r(x, y, 64, 14, "#fff7e6");
        r(x + 12, y - 8, 36, 10, "#fff7e6");
      }
    }

    // Horizonte de prédios em pixel art
    const base = 186;
    const alturas = [58, 84, 46, 98, 66, 112, 74, 52, 90, 62, 78, 48];
    for (let i = 0; i < alturas.length; i++) {
      const bw = 54, bx = i * 54, bh = alturas[i], by = base - bh;
      r(bx, by, bw - 2, bh, escuro ? "#14182c" : "#3d4f7a");
      r(bx + bw - 8, by, 6, bh, escuro ? "#0e1120" : "#2f3d61");
      for (let wy = by + 10; wy < base - 10; wy += 14) {
        for (let wx = bx + 8; wx < bx + bw - 14; wx += 12) {
          if ((wx + wy + i * 7) % 3 !== 0) {
            r(wx, wy, 6, 6, escuro ? "#ffc54d" : "#dce9f8");
          }
        }
      }
    }
    // Filete de chão e painel inferior
    r(0, base, w, 4, "#f5b83d");
    r(0, base + 4, w, h - base - 4, "#14141a");

    // Moldura pixel externa
    r(0, 0, w, 4, "#f5b83d");
    r(0, h - 4, w, 4, "#f5b83d");
    r(0, 0, 4, h, "#f5b83d");
    r(w - 4, 0, 4, h, "#f5b83d");

    // Cabeçalho
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#fff4dc";
    ctx.font = "22px Pixeloid, monospace";
    const empresa = String(snap?.empresa || "Firmópolis").slice(0, 28);
    ctx.fillText(empresa, 28, 28);

    ctx.fillStyle = "#f5b83d";
    ctx.font = "13px Pixeloid, monospace";
    ctx.fillText("BOLETIM DO DIA · " + dataFormatada(agora), 28, 58);

    // 4 cartões de métricas agregadas
    const c = snap?.contagens || {};
    const cid = snap?.cidade || { ativas: 0, bloqueadas: 0, entregues: 0 };
    const fontesAtivas = (snap?.fontes || []).filter(f => f.estado === "pronto" || f.estado === "parcial").length;
    const cards = [
      ["TRABALHANDO", String(c.trab || 0), "#5fc48a"],
      ["ESPERANDO", String(c.esp || 0), "#f5b83d"],
      ["ENTREGAS", String(cid.entregues || 0), "#5cc4ea"],
      ["FONTES", String(fontesAtivas), "#ac80df"],
    ];
    const cw = 136, ch = 96, gap = 14, x0 = 28, y0 = base + 24;
    cards.forEach(([rotulo, valor, cor], idx) => {
      const x = x0 + idx * (cw + gap);
      r(x, y0, cw, ch, "#1c1c22");
      r(x, y0, cw, 4, cor);
      r(x, y0 + ch - 4, cw, 4, "#2e2e38");
      ctx.fillStyle = "#b5ae9e";
      ctx.font = "11px Pixeloid, monospace";
      ctx.fillText(rotulo, x + 12, y0 + 16);
      ctx.fillStyle = "#fff4dc";
      ctx.font = "30px Pixeloid, monospace";
      ctx.fillText(valor, x + 12, y0 + 42);
    });

    // Rodapé honesto sobre cobertura
    ctx.fillStyle = "#b5ae9e";
    ctx.font = "12px Figtree, sans-serif";
    const nota = snap?.cobertura?.completa
      ? "Fontes ativas confirmadas · Sem dados privados neste cartão"
      : "Inclui apenas o recorte visível das fontes ativas · Sem dados privados";
    ctx.fillText(nota, 28, h - 30);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f5b83d";
    ctx.font = "12px Pixeloid, monospace";
    ctx.fillText("FIRMÓPOLIS", w - 28, h - 30);
  }

  function baixar(conteudo, nome, mime) {
    const a = document.createElement("a");
    a.href = typeof conteudo === "string" && conteudo.startsWith("data:")
      ? conteudo
      : URL.createObjectURL(new Blob([conteudo], { type: mime }));
    a.download = nome;
    a.click();
    if (!a.href.startsWith("data:")) setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function criar(deps) {
    const dlg = deps.dialogo;
    const canvas = deps.canvas;
    const texto = deps.texto;
    const aviso = deps.aviso;
    const abas = deps.abas || [];
    const painelVisual = deps.painelVisual;
    const painelHandover = deps.painelHandover;
    const fecharBt = deps.fechar;
    if (!dlg || !canvas || !texto) {
      return { abrir() {}, fechar() {}, descartar() {} };
    }

    let aba = "visual";
    let ultimo = null;
    let origemFoco = null;

    function renderizar() {
      for (const b of abas) b.setAttribute("aria-pressed", String(b.dataset.bolAba === aba));
      if (painelVisual) painelVisual.hidden = aba !== "visual";
      if (painelHandover) painelHandover.hidden = aba !== "handover";
      if (!ultimo) return;
      if (aba === "visual") {
        const ctx = canvas.getContext("2d");
        if (ctx) desenharCartaoPixel(ctx, canvas.width, canvas.height, ultimo);
      } else {
        texto.value = gerarPassagemMarkdown(ultimo);
      }
    }

    function abrir(abaInicial = "visual") {
      if (document.documentElement.classList.contains("apresentacao")) return;
      if (global.AcessoSessao && !global.AcessoSessao.paginaAtiva()) return;
      if (typeof deps.permitido === "function" && !deps.permitido()) return;
      aba = abaInicial === "handover" ? "handover" : "visual";
      ultimo = typeof deps.coletar === "function" ? deps.coletar() : {};
      if (aviso) aviso.textContent = "";
      if (!dlg.open) {
        origemFoco = document.activeElement;
        dlg.showModal();
      }
      renderizar();
      fecharBt?.focus();
    }

    function limparDom() {
      texto.value = "";
      if (aviso) aviso.textContent = "";
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }

    function fechar(devolverFoco = true) {
      if (dlg.open) dlg.close();
      limparDom();
      if (devolverFoco && origemFoco && origemFoco.isConnected && typeof origemFoco.focus === "function") {
        origemFoco.focus({ preventScroll: true });
      }
      origemFoco = null;
    }

    function descartar() {
      ultimo = null;
      fechar(false);
    }

    for (const b of abas) {
      b.addEventListener("click", () => {
        aba = b.dataset.bolAba === "handover" ? "handover" : "visual";
        if (aviso) aviso.textContent = "";
        renderizar();
      });
    }

    deps.baixarPng?.addEventListener("click", () => {
      if (!ultimo) return;
      baixar(canvas.toDataURL("image/png"), "boletim-firmopolis.png", "image/png");
      if (aviso) aviso.textContent = "Boletim PNG baixado.";
    });
    deps.copiarResumo?.addEventListener("click", async () => {
      if (!ultimo) return;
      const md = gerarResumoPublicoMarkdown(ultimo);
      try {
        await navigator.clipboard.writeText(md);
        if (aviso) aviso.textContent = "Resumo copiado para a área de transferência.";
      } catch {
        baixar(md, "boletim-firmopolis.md", "text/markdown;charset=utf-8");
        if (aviso) aviso.textContent = "Resumo baixado em Markdown.";
      }
    });
    deps.copiarHandover?.addEventListener("click", async () => {
      if (!texto.value) return;
      try {
        await navigator.clipboard.writeText(texto.value);
        if (aviso) aviso.textContent = "Passagem de turno copiada.";
      } catch {
        baixar(texto.value, "passagem-turno-firmopolis.md", "text/markdown;charset=utf-8");
        if (aviso) aviso.textContent = "Passagem de turno baixada em Markdown.";
      }
    });
    deps.baixarHandover?.addEventListener("click", () => {
      if (!texto.value) return;
      baixar(texto.value, "passagem-turno-firmopolis.md", "text/markdown;charset=utf-8");
      if (aviso) aviso.textContent = "Passagem de turno baixada (.md).";
    });

    fecharBt?.addEventListener("click", () => fechar(true));
    dlg.addEventListener("click", ev => { if (ev.target === dlg) fechar(true); });
    dlg.addEventListener("cancel", ev => { ev.preventDefault(); fechar(true); });

    return { abrir, fechar, descartar };
  }

  const api = { gerarPassagemMarkdown, gerarResumoPublicoMarkdown, desenharCartaoPixel, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Boletim = api;
})(typeof window !== "undefined" ? window : globalThis);
