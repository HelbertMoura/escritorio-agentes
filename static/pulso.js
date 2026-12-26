// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Pulso e Briefing do Turno: visão operacional ao vivo do andar, respeitando cobertura real das fontes.
"use strict";
(function (global) {
  const ROTULO_COBERTURA = {
    pronto: "Ao vivo",
    parcial: "Parcial",
    desatualizado: "Desatualizada",
    indisponivel: "Indisponível",
    carregando: "Conferindo",
    desligada: "Desligada",
  };

  function calcularDistribuicao(contagens) {
    const esp = Math.max(0, Number(contagens?.esp) || 0);
    const trab = Math.max(0, Number(contagens?.trab) || 0);
    const livres = Math.max(0, Number(contagens?.livres) || 0);
    const fora = Math.max(0, Number(contagens?.fora) || 0);
    const total = esp + trab + livres + fora;
    const pct = n => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);
    return {
      total,
      segmentos: [
        { chave: "esp", rotulo: "Esperando você", n: esp, pct: pct(esp) },
        { chave: "trab", rotulo: "Trabalhando", n: trab, pct: pct(trab) },
        { chave: "livres", rotulo: "Livres", n: livres, pct: pct(livres) },
        { chave: "fora", rotulo: "Fora", n: fora, pct: pct(fora) },
      ],
    };
  }

  function resumirSalasQuentes(salas) {
    return (Array.isArray(salas) ? salas : [])
      .filter(s => s && (s.ocupados > 0 || s.esperando > 0))
      .sort((a, b) => (b.esperando || 0) - (a.esperando || 0)
        || (b.trabalhando || 0) - (a.trabalhando || 0)
        || (b.ocupados || 0) - (a.ocupados || 0)
        || String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"))
      .slice(0, 4);
  }

  function montarFontes(fontes, coberturaPonte) {
    const lista = [];
    const ag = fontes?.agentes || "desligada";
    if (ag !== "desligada") {
      lista.push({
        id: "agentes",
        nome: "agentes.chat",
        estado: Object.hasOwn(ROTULO_COBERTURA, ag) ? ag : "indisponivel",
        rotulo: ROTULO_COBERTURA[ag] || "Indisponível",
      });
    }
    let pt = fontes?.ponte || "desligada";
    const tucano = coberturaPonte?.tucano;
    if (pt === "pronto" && (tucano?.estado === "parcial" || tucano?.estado === "indisponivel")) {
      pt = "parcial";
    }
    if (pt !== "desligada") {
      lista.push({
        id: "ponte",
        nome: "Ponte",
        estado: Object.hasOwn(ROTULO_COBERTURA, pt) ? pt : "indisponivel",
        rotulo: ROTULO_COBERTURA[pt] || "Indisponível",
      });
    }
    if (!lista.length) {
      lista.push({ id: "nenhuma", nome: "Fontes", estado: "desligada", rotulo: "Desligadas" });
    }
    return lista;
  }

  function montar(deps) {
    const raiz = deps.raiz;
    const distEl = deps.dist;
    const fontesEl = deps.fontes;
    const painel = deps.painel;
    const toggle = deps.toggle;
    const despachar = deps.despachar;
    if (!raiz || !distEl || !fontesEl || !painel || !toggle) {
      return { atualizar() {}, alternar() {}, fechar() {} };
    }

    let aberto = false;
    let ultimo = null;

    function aplicarAbertura() {
      painel.hidden = !aberto;
      toggle.setAttribute("aria-expanded", String(aberto));
      toggle.textContent = aberto ? "Ocultar briefing" : "Briefing";
    }

    function criarBotaoItem(titulo, meta, acao) {
      const li = document.createElement("li");
      const bt = document.createElement("button");
      bt.type = "button";
      bt.className = "pulso-item-bt";
      const sp = document.createElement("span");
      sp.textContent = titulo;
      bt.append(sp);
      if (meta) {
        const sm = document.createElement("small");
        sm.textContent = meta;
        bt.append(sm);
      }
      bt.addEventListener("click", acao);
      li.append(bt);
      return li;
    }

    function desenharPainel(snap) {
      if (!aberto || !snap) return;
      painel.replaceChildren();

      // Cartão 1: Atenção imediata
      const c1 = document.createElement("section");
      c1.className = "pulso-card";
      const h1 = document.createElement("h3");
      h1.textContent = "Atenção imediata";
      const p1 = document.createElement("p");
      const totalPend = snap.pendencias?.length || 0;
      if (totalPend > 0) {
        const avisoCobertura = !snap.cobertura?.completa && snap.cobertura?.aviso ? " " + snap.cobertura.aviso : "";
        p1.textContent = `${totalPend} ${totalPend === 1 ? "pendência visível" : "pendências visíveis"} esperando sua decisão agora.${avisoCobertura}`;
      } else {
        p1.textContent = snap.cobertura?.completa
          ? "Nenhuma pendência aberta nas fontes ativas deste andar."
          : (snap.cobertura?.aviso || "Sem leitura completa das fontes neste momento.");
      }
      c1.append(h1, p1);
      if (totalPend > 0) {
        const ul = document.createElement("ul");
        ul.className = "pulso-lista";
        for (const p of snap.pendencias.slice(0, 3)) {
          ul.append(criarBotaoItem(p.titulo, p.tipo, () => deps.abrirPendencia?.(p.id)));
        }
        c1.append(ul);
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "botao pulso-card-acao";
        bt.textContent = "Iniciar turno guiado";
        bt.addEventListener("click", () => deps.iniciarTurno?.());
        c1.append(bt);
      }
      painel.append(c1);

      // Cartão 2: Salas em movimento
      const c2 = document.createElement("section");
      c2.className = "pulso-card";
      const h2 = document.createElement("h3");
      h2.textContent = "Salas em movimento";
      c2.append(h2);
      const quentes = resumirSalasQuentes(snap.salas);
      if (!quentes.length) {
        const p2 = document.createElement("p");
        p2.textContent = "Nenhuma sala ocupada neste momento.";
        c2.append(p2);
      } else {
        const ul2 = document.createElement("ul");
        ul2.className = "pulso-lista";
        for (const s of quentes) {
          const meta = [
            s.esperando ? `! ${s.esperando}` : "",
            `${s.ocupados} aqui`,
          ].filter(Boolean).join(" · ");
          ul2.append(criarBotaoItem(s.nome, meta, () => deps.focarSala?.(s.ref)));
        }
        c2.append(ul2);
      }
      painel.append(c2);

      // Cartão 3: Cidade e Missões
      const c3 = document.createElement("section");
      c3.className = "pulso-card";
      const h3 = document.createElement("h3");
      h3.textContent = "Cidade e missões";
      const p3 = document.createElement("p");
      const cid = snap.cidade;
      if (cid && (cid.ativas || cid.bloqueadas || cid.entregues)) {
        p3.textContent = `${cid.ativas} ${cid.ativas === 1 ? "ativa" : "ativas"} · ${cid.bloqueadas} ${cid.bloqueadas === 1 ? "bloqueada" : "bloqueadas"} · ${cid.entregues} ${cid.entregues === 1 ? "entregue" : "entregues"}.`;
      } else {
        p3.textContent = "Organize projetos em prédios, dependências em fluxo e roteiros de entrega.";
      }
      const bt3 = document.createElement("button");
      bt3.type = "button";
      bt3.className = "botao fantasma pulso-card-acao";
      bt3.textContent = "Abrir Cidade";
      bt3.addEventListener("click", () => deps.abrirCidade?.());
      c3.append(h3, p3, bt3);
      painel.append(c3);

      // Cartão 4: Comandos rápidos
      const c4 = document.createElement("section");
      c4.className = "pulso-card";
      const h4 = document.createElement("h3");
      h4.textContent = "Comando rápido";
      const ul4 = document.createElement("ul");
      ul4.className = "pulso-lista";
      ul4.append(
        criarBotaoItem("Paleta universal", "Ctrl+K", () => deps.abrirPaleta?.()),
        criarBotaoItem("Modo Bolso", "Shift+B", () => deps.abrirBolso?.()),
        criarBotaoItem("Boletim & Passagem", "PNG / .md", () => deps.abrirBoletim?.()),
        criarBotaoItem("Sala de Guerra", "Shift+G", () => deps.abrirGuerra?.()),
        criarBotaoItem("Atalhos e MCP", "?", () => deps.abrirAtalhos?.())
      );
      c4.append(h4, ul4);
      painel.append(c4);
    }

    function limparDom() {
      ultimo = null;
      aberto = false;
      aplicarAbertura();
      painel.replaceChildren();
      distEl.replaceChildren();
      fontesEl.replaceChildren();
      raiz.hidden = true;
    }

    function atualizar(snap) {
      if (!snap || snap.oculto) {
        limparDom();
        return;
      }
      ultimo = snap;
      raiz.hidden = false;

      const dist = calcularDistribuicao(snap.contagens);
      distEl.replaceChildren();
      for (const seg of dist.segmentos) {
        if (!seg.n) continue;
        const bt = document.createElement("button");
        bt.type = "button";
        bt.className = "pulso-seg " + seg.chave;
        bt.style.width = seg.pct + "%";
        bt.title = `${seg.rotulo}: ${seg.n} (${Math.round(seg.pct)}%)`;
        bt.setAttribute("aria-label", `Filtrar por ${seg.rotulo}: ${seg.n}`);
        bt.addEventListener("click", () => deps.filtrarEstado?.(seg.chave));
        distEl.append(bt);
      }

      const listaFontes = montarFontes(snap.fontes, snap.coberturaPonte);
      fontesEl.replaceChildren();
      for (const f of listaFontes) {
        const sp = document.createElement("span");
        sp.className = "pulso-chip";
        sp.dataset.estado = f.estado;
        sp.title = `${f.nome}: ${f.rotulo}`;
        const i = document.createElement("i");
        i.setAttribute("aria-hidden", "true");
        sp.append(i, `${f.nome} · ${f.rotulo}`);
        fontesEl.append(sp);
      }

      if (despachar) {
        const n = snap.pendencias?.length || 0;
        despachar.hidden = n === 0;
        despachar.textContent = `Despachar (${n})`;
      }

      if (aberto) desenharPainel(snap);
    }

    toggle.addEventListener("click", () => {
      aberto = !aberto;
      aplicarAbertura();
      if (aberto) desenharPainel(ultimo);
    });
    if (despachar) despachar.addEventListener("click", () => deps.iniciarTurno?.());

    aplicarAbertura();
    return {
      atualizar,
      alternar: () => { aberto = !aberto; aplicarAbertura(); if (aberto) desenharPainel(ultimo); },
      fechar: () => { aberto = false; aplicarAbertura(); painel.replaceChildren(); },
      descartar: limparDom,
    };
  }

  const api = { calcularDistribuicao, resumirSalasQuentes, montarFontes, montar, ROTULO_COBERTURA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Pulso = api;
})(typeof window !== "undefined" ? window : globalThis);
