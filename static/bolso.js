// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Modo Bolso: visão tática mobile-first para destravar pendências e entregas da Cidade com o polegar.
// Respeita integralmente a honestidade de cobertura das fontes (nunca mascara fonte parcial/indisponível).
"use strict";
(function (global) {
  function organizarBolso(snap) {
    const pendencias = Array.isArray(snap?.pendencias) ? snap.pendencias : [];
    const missoes = Array.isArray(snap?.missoes) ? snap.missoes : [];
    const bloqueadas = missoes.filter(m => !m.entregue && m.bloqueada);
    const ativas = missoes.filter(m => !m.entregue && !m.bloqueada);
    const cobertura = snap?.cobertura || { completa: false, aviso: "Sem leitura confirmada das fontes." };
    return {
      pendencias,
      bloqueadas,
      ativas,
      totalAcaoCidade: bloqueadas.length + ativas.length,
      cobertura,
    };
  }

  function criar(deps) {
    const dlg = deps.dialogo;
    const corpo = deps.corpo;
    const status = deps.status;
    const abas = deps.abas || [];
    const fecharBt = deps.fechar;
    if (!dlg || !corpo) {
      return { abrir() {}, fechar() {}, descartar() {}, atualizar() {}, estaAberto: () => false };
    }

    let aba = "pendencias";
    let ultimo = null;
    let origemFoco = null;

    function marcarAbas() {
      for (const b of abas) {
        b.setAttribute("aria-pressed", String(b.dataset.bolsoAba === aba));
      }
    }

    function criarBotao(texto, acao, classe = "botao fantasma") {
      const bt = document.createElement("button");
      bt.type = "button";
      bt.className = classe;
      bt.textContent = texto;
      bt.addEventListener("click", acao);
      return bt;
    }

    function desenhar() {
      if (!dlg.open) return;
      marcarAbas();
      const dados = organizarBolso(ultimo);
      if (status) {
        status.textContent = dados.cobertura.completa
          ? `${dados.pendencias.length} ${dados.pendencias.length === 1 ? "pendência" : "pendências"} · fontes ativas confirmadas`
          : (dados.cobertura.aviso || "Cobertura parcial das fontes.");
        status.dataset.tom = dados.cobertura.completa ? "ok" : "alerta";
      }
      corpo.replaceChildren();

      if (aba === "pendencias") {
        if (!dados.pendencias.length) {
          const vazio = document.createElement("div");
          vazio.className = "bolso-vazio";
          const h = document.createElement("strong");
          h.textContent = dados.cobertura.completa
            ? "Tudo livre neste andar"
            : "Nenhuma pendência visível nesta leitura";
          const p = document.createElement("p");
          p.textContent = dados.cobertura.completa
            ? "Nenhum agente ou terminal espera por você agora."
            : (dados.cobertura.aviso || "Confira as fontes desconectadas antes de concluir que acabou.");
          vazio.append(h, p);
          corpo.append(vazio);
          return;
        }
        const topoAcao = document.createElement("div");
        topoAcao.className = "bolso-topo-acao";
        topoAcao.append(criarBotao(`Iniciar Turno Guiado (${dados.pendencias.length})`, () => {
          fechar(false);
          deps.iniciarTurno?.();
        }, "botao"));
        corpo.append(topoAcao);

        for (const p of dados.pendencias) {
          const card = document.createElement("article");
          card.className = "bolso-card";
          const tag = document.createElement("span");
          tag.className = "turno-badge";
          tag.dataset.tipo = p.tipoChave || "aprovacao";
          tag.textContent = p.tipo || "Aprovação";
          const tit = document.createElement("strong");
          tit.textContent = p.titulo;
          const det = document.createElement("p");
          det.textContent = p.detalhe || "";
          const acoes = document.createElement("div");
          acoes.className = "bolso-card-acoes";
          acoes.append(
            criarBotao("Revisar pedido", () => { fechar(false); deps.abrirPendencia?.(p.id); }, "botao"),
            criarBotao("Planejar na Cidade", () => { fechar(false); deps.planejarPendencia?.(p.id); })
          );
          card.append(tag, tit, det, acoes);
          corpo.append(card);
        }
        return;
      }

      if (aba === "cidade") {
        const lista = [...dados.bloqueadas, ...dados.ativas];
        if (!lista.length) {
          const vazio = document.createElement("div");
          vazio.className = "bolso-vazio";
          const h = document.createElement("strong");
          h.textContent = "Nenhuma missão aberta na Cidade";
          const p = document.createElement("p");
          p.textContent = "Abra a Cidade para criar missões ou aplicar um roteiro com portões humanos.";
          vazio.append(h, p, criarBotao("Abrir Cidade", () => { fechar(false); deps.abrirCidade?.(); }, "botao"));
          corpo.append(vazio);
          return;
        }
        for (const m of lista.slice(0, 12)) {
          const card = document.createElement("article");
          card.className = "bolso-card";
          const tag = document.createElement("span");
          tag.className = "turno-badge";
          tag.dataset.tipo = m.bloqueada ? "aprovacao" : "limpo";
          tag.textContent = m.bloqueada ? "Bloqueada" : "Em andamento";
          const tit = document.createElement("strong");
          tit.textContent = m.titulo;
          const acoes = document.createElement("div");
          acoes.className = "bolso-card-acoes";
          acoes.append(criarBotao("Abrir na Cidade", () => { fechar(false); deps.abrirMissao?.(m.projeto, m.id); }, "botao"));
          card.append(tag, tit, acoes);
          corpo.append(card);
        }
        return;
      }

      // Aba de ações táticas
      const grade = document.createElement("div");
      grade.className = "bolso-acoes-grade";
      const comandos = [
        ["Passagem de Turno & Boletim", "Gere o handover em Markdown ou o cartão pixel-art do dia.", () => { fechar(false); deps.abrirBoletim?.(); }],
        ["Sala de Guerra (Incidente)", "Reúna sinais, anote timeline e exporte Post-Mortem.", () => { fechar(false); deps.abrirGuerra?.(); }],
        ["Paleta de Comando", "Busque qualquer agente, terminal, sala ou missão.", () => { fechar(false); deps.abrirPaleta?.(); }],
        ["Cidade (Pipeline e Roteiros)", "Veja o fluxo de dependências e portões humanos.", () => { fechar(false); deps.abrirCidade?.(); }],
        ["Mesa de Agentes", "Abra Lia (ata) e Bento (plano de ação).", () => { fechar(false); deps.abrirMesa?.(); }],
      ];
      for (const [titulo, desc, fn] of comandos) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "bolso-atalho";
        const st = document.createElement("strong");
        st.textContent = titulo;
        const sm = document.createElement("small");
        sm.textContent = desc;
        card.append(st, sm);
        card.addEventListener("click", fn);
        grade.append(card);
      }
      corpo.append(grade);
    }

    function abrir(abaInicial = "pendencias") {
      if (document.documentElement.classList.contains("apresentacao")) return;
      if (global.AcessoSessao && !global.AcessoSessao.paginaAtiva()) return;
      if (typeof deps.permitido === "function" && !deps.permitido()) return;
      aba = ["pendencias", "cidade", "acoes"].includes(abaInicial) ? abaInicial : "pendencias";
      if (!dlg.open) {
        origemFoco = document.activeElement;
        dlg.showModal();
      }
      ultimo = typeof deps.coletar === "function" ? deps.coletar() : ultimo;
      desenhar();
      fecharBt?.focus();
    }

    function limparDom() {
      corpo.replaceChildren();
      if (status) status.textContent = "";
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
        aba = b.dataset.bolsoAba || "pendencias";
        desenhar();
      });
    }
    fecharBt?.addEventListener("click", () => fechar(true));
    dlg.addEventListener("click", ev => { if (ev.target === dlg) fechar(true); });
    dlg.addEventListener("cancel", ev => { ev.preventDefault(); fechar(true); });

    return {
      abrir,
      fechar,
      descartar,
      atualizar(snap) {
        ultimo = snap;
        if (dlg.open) desenhar();
      },
      estaAberto: () => !!dlg.open,
    };
  }

  const api = { organizarBolso, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Bolso = api;
})(typeof window !== "undefined" ? window : globalThis);
