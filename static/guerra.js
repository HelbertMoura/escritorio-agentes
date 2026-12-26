// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Sala de Guerra (Modo Incidente Multi-Agente): reúne sinais ativos, timeline cronológica e gera Post-Mortem em Markdown.
"use strict";
(function (global) {
  const SEVERIDADES = { P1: "P1 · Crítico", P2: "P2 · Alto", P3: "P3 · Moderado" };
  const TIPOS = {
    sintoma: "Sintoma",
    hipotese: "Hipótese",
    acao: "Ação tomada",
    decisao: "Decisão",
    prevencao: "Ação preventiva",
  };

  function criarSessao({ titulo = "", severidade = "P2", inicio = Date.now() } = {}) {
    return {
      titulo: String(titulo || "").trim(),
      severidade: Object.hasOwn(SEVERIDADES, severidade) ? severidade : "P2",
      inicio,
      registros: [],
    };
  }

  function adicionarRegistro(sessao, { tipo = "acao", texto = "", em = Date.now() } = {}) {
    const limpo = String(texto || "").trim();
    if (!limpo || sessao.registros.length >= 120) return null;
    const item = {
      tipo: Object.hasOwn(TIPOS, tipo) ? tipo : "acao",
      texto: limpo.slice(0, 500),
      em,
    };
    sessao.registros.push(item);
    return item;
  }

  function formatarDuracao(ms) {
    const seg = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(seg / 60);
    const h = Math.floor(min / 60);
    if (h > 0) return `${h}h ${String(min % 60).padStart(2, "0")}m`;
    return `${min}m ${String(seg % 60).padStart(2, "0")}s`;
  }

  function formatarHora(ts) {
    try {
      return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(ts);
    } catch {
      return new Date(ts).toISOString();
    }
  }

  function gerarPostMortemMarkdown(sessao, sinais = {}, agora = Date.now()) {
    const titulo = sessao.titulo || "Incidente sem título";
    const sev = SEVERIDADES[sessao.severidade] || SEVERIDADES.P2;
    const duracao = formatarDuracao(Math.max(0, agora - sessao.inicio));
    const pendencias = Array.isArray(sinais.pendencias) ? sinais.pendencias : [];
    const bloqueios = Array.isArray(sinais.bloqueiosCidade) ? sinais.bloqueiosCidade : [];
    const cobertura = sinais.cobertura || { completa: false, aviso: "Cobertura não confirmada." };
    const prevencoes = sessao.registros.filter(r => r.tipo === "prevencao");

    const linhas = [
      `# Post-Mortem · ${titulo}`,
      "",
      `- **Severidade:** ${sev}`,
      `- **Duração da Sala de Guerra:** ${duracao}`,
      `- **Cobertura das fontes no encerramento:** ${cobertura.completa ? "Completa nas fontes ativas" : (cobertura.aviso || "Parcial / indisponível")}`,
      "",
      "## Sinais observados durante o incidente",
      "",
    ];
    if (!pendencias.length && !bloqueios.length) {
      linhas.push("- Nenhum sinal aberto no encerramento.");
    } else {
      for (const p of pendencias) linhas.push(`- [Pendência · ${p.tipo || "Atenção"}] ${p.titulo}`);
      for (const b of bloqueios) linhas.push(`- [Cidade · Bloqueio] ${b.titulo}`);
    }

    linhas.push("", "## Linha do tempo", "");
    if (!sessao.registros.length) {
      linhas.push("- _Nenhum registro anotado._");
    } else {
      for (const r of sessao.registros) {
        linhas.push(`- **${formatarHora(r.em)} · ${TIPOS[r.tipo]}:** ${r.texto}`);
      }
    }

    linhas.push("", "## Ações preventivas", "");
    if (!prevencoes.length) {
      linhas.push("- _Nenhuma ação preventiva registrada ainda._");
    } else {
      for (const p of prevencoes) linhas.push(`- [ ] ${p.texto}`);
    }

    return linhas.join("\n") + "\n";
  }

  function baixar(conteudo, nome) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([conteudo], { type: "text/markdown;charset=utf-8" }));
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function criar(deps) {
    const dlg = deps.dialogo;
    if (!dlg) return { abrir() {}, fechar() {}, descartar() {}, atualizarSinais() {} };

    let sessao = null;
    let sinaisAtuais = {};
    let relogioId = 0;
    let origemFoco = null;

    function atualizarRelogio() {
      if (!sessao || !deps.relogio) return;
      deps.relogio.textContent = formatarDuracao(Date.now() - sessao.inicio);
    }

    function desenharSinais() {
      const box = deps.sinais;
      if (!box) return;
      box.replaceChildren();
      const pend = Array.isArray(sinaisAtuais.pendencias) ? sinaisAtuais.pendencias : [];
      const bloq = Array.isArray(sinaisAtuais.bloqueiosCidade) ? sinaisAtuais.bloqueiosCidade : [];
      if (!pend.length && !bloq.length) {
        const p = document.createElement("p");
        p.className = "guerra-vazio";
        p.textContent = sinaisAtuais.cobertura?.completa
          ? "Nenhum sinal crítico aberto agora."
          : (sinaisAtuais.cobertura?.aviso || "Sem leitura completa das fontes.");
        box.append(p);
        return;
      }
      for (const item of pend.slice(0, 6)) {
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "pulso-item-bt";
        const sp = document.createElement("span");
        sp.textContent = item.titulo;
        const sm = document.createElement("small");
        sm.textContent = item.tipo || "Pendência";
        bt.append(sp, sm);
        bt.addEventListener("click", () => { fechar(false); deps.abrirPendencia?.(item.id); });
        box.append(bt);
      }
      for (const m of bloq.slice(0, 6)) {
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "pulso-item-bt";
        const sp = document.createElement("span");
        sp.textContent = m.titulo;
        const sm = document.createElement("small");
        sm.textContent = "Bloqueio Cidade";
        bt.append(sp, sm);
        bt.addEventListener("click", () => { fechar(false); deps.abrirMissao?.(m.projeto, m.id); });
        box.append(bt);
      }
    }

    function desenharTimeline() {
      const lista = deps.timeline;
      if (!lista || !sessao) return;
      lista.replaceChildren();
      if (!sessao.registros.length) {
        const li = document.createElement("li");
        li.className = "guerra-vazio";
        li.textContent = "Anote sintomas, hipóteses, decisões e ações preventivas para gerar o Post-Mortem.";
        lista.append(li);
        return;
      }
      for (const r of [...sessao.registros].reverse()) {
        const li = document.createElement("li");
        li.className = "guerra-reg";
        const topo = document.createElement("strong");
        topo.textContent = `${formatarHora(r.em)} · ${TIPOS[r.tipo]}`;
        const p = document.createElement("p");
        p.textContent = r.texto;
        li.append(topo, p);
        if (r.tipo === "prevencao" && deps.levarCidade) {
          const bt = document.createElement("button");
          bt.type = "button";
          bt.className = "botao fantasma";
          bt.textContent = "Criar missão na Cidade";
          bt.addEventListener("click", () => { fechar(false); deps.levarCidade(r.texto); });
          li.append(bt);
        }
        lista.append(li);
      }
    }

    function abrir() {
      if (document.documentElement.classList.contains("apresentacao")) return;
      if (global.AcessoSessao && !global.AcessoSessao.paginaAtiva()) return;
      if (typeof deps.permitido === "function" && !deps.permitido()) return;
      if (!sessao) sessao = criarSessao();
      sinaisAtuais = typeof deps.coletar === "function" ? deps.coletar() : {};
      if (deps.titulo) deps.titulo.value = sessao.titulo;
      if (deps.severidade) deps.severidade.value = sessao.severidade;
      if (deps.aviso) deps.aviso.textContent = "";
      if (!dlg.open) {
        origemFoco = document.activeElement;
        dlg.showModal();
      }
      desenharSinais();
      desenharTimeline();
      atualizarRelogio();
      clearInterval(relogioId);
      relogioId = setInterval(atualizarRelogio, 1000);
      (deps.titulo?.value ? deps.entrada : deps.titulo)?.focus();
    }

    function limparDom() {
      if (deps.titulo) deps.titulo.value = "";
      if (deps.entrada) deps.entrada.value = "";
      if (deps.aviso) deps.aviso.textContent = "";
      deps.sinais?.replaceChildren();
      deps.timeline?.replaceChildren();
    }

    function fechar(devolverFoco = true) {
      clearInterval(relogioId);
      relogioId = 0;
      if (dlg.open) dlg.close();
      limparDom();
      if (devolverFoco && origemFoco && origemFoco.isConnected && typeof origemFoco.focus === "function") {
        origemFoco.focus({ preventScroll: true });
      }
      origemFoco = null;
    }

    function descartar() {
      clearInterval(relogioId);
      relogioId = 0;
      sessao = null;
      sinaisAtuais = {};
      if (dlg.open) dlg.close();
      limparDom();
      origemFoco = null;
    }

    deps.titulo?.addEventListener("input", () => { if (sessao) sessao.titulo = deps.titulo.value.trim(); });
    deps.severidade?.addEventListener("change", () => { if (sessao) sessao.severidade = deps.severidade.value; });
    deps.form?.addEventListener("submit", ev => {
      ev.preventDefault();
      if (!sessao || !deps.entrada) return;
      const adicionado = adicionarRegistro(sessao, { tipo: deps.tipo?.value, texto: deps.entrada.value });
      if (!adicionado) return;
      deps.entrada.value = "";
      desenharTimeline();
      deps.entrada.focus();
    });
    deps.baixar?.addEventListener("click", () => {
      if (!sessao) return;
      const md = gerarPostMortemMarkdown(sessao, sinaisAtuais);
      baixar(md, "post-mortem-firmopolis.md");
      if (deps.aviso) deps.aviso.textContent = "Post-Mortem baixado em Markdown (.md).";
    });
    deps.copiar?.addEventListener("click", async () => {
      if (!sessao) return;
      const md = gerarPostMortemMarkdown(sessao, sinaisAtuais);
      try {
        await navigator.clipboard.writeText(md);
        if (deps.aviso) deps.aviso.textContent = "Post-Mortem copiado para a área de transferência.";
      } catch {
        baixar(md, "post-mortem-firmopolis.md");
        if (deps.aviso) deps.aviso.textContent = "Post-Mortem baixado (.md).";
      }
    });
    deps.encerrar?.addEventListener("click", () => {
      const md = sessao ? gerarPostMortemMarkdown(sessao, sinaisAtuais) : "";
      if (md && sessao.registros.length) baixar(md, "post-mortem-firmopolis.md");
      descartar();
    });
    deps.fechar?.addEventListener("click", () => fechar(true));
    dlg.addEventListener("click", ev => { if (ev.target === dlg) fechar(true); });
    dlg.addEventListener("cancel", ev => { ev.preventDefault(); fechar(true); });

    return {
      abrir,
      fechar,
      descartar,
      atualizarSinais(s) {
        sinaisAtuais = s || {};
        if (dlg.open) desenharSinais();
      },
      estaAtiva: () => Boolean(sessao),
    };
  }

  const api = { SEVERIDADES, TIPOS, criarSessao, adicionarRegistro, formatarDuracao, gerarPostMortemMarkdown, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Guerra = api;
})(typeof window !== "undefined" ? window : globalThis);
