// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Paleta de Comando Universal do Firmópolis (Ctrl+K).
// Busca unificada em pendências, agentes, terminais da ponte, salas, Cidade/missões e comandos rápidos.
"use strict";
(function (global) {
  const PREFIXOS = { "!": "pendencia", "@": "agente", "#": "lugar", ">": "comando" };
  const ORDEM_GRUPOS = ["pendencia", "agente", "lugar", "comando"];
  const TITULO_GRUPO = {
    pendencia: "Pendências abertas",
    agente: "Agentes e terminais",
    lugar: "Salas, prédios e missões",
    comando: "Comandos rápidos",
  };

  function normalizar(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function analisarConsulta(bruta, filtroChip) {
    const raw = String(bruta || "").trimStart();
    let categoria = filtroChip || "";
    let termo = raw.trim();
    if (raw.length && Object.hasOwn(PREFIXOS, raw[0])) {
      categoria = PREFIXOS[raw[0]];
      termo = raw.slice(1).trim();
    }
    return { categoria, termo, norm: normalizar(termo) };
  }

  function pontuar(item, norm) {
    const titulo = normalizar(item.titulo);
    const sub = normalizar(item.subtitulo);
    const busca = normalizar(item.palavras || "");
    if (!norm) {
      return (item.prioridade || 0) + (item.categoria === "pendencia" ? 40 : 0);
    }
    if (titulo === norm) return 200;
    if (titulo.startsWith(norm)) return 160;
    if (titulo.includes(norm)) return 120;
    if (sub.includes(norm)) return 80;
    if (busca.includes(norm)) return 60;
    // Busca por tokens separados (todas as palavras precisam bater em algum campo).
    const partes = norm.split(/\s+/).filter(Boolean);
    if (partes.length > 1) {
      const tudo = titulo + " " + sub + " " + busca;
      if (partes.every(p => tudo.includes(p))) return 50;
    }
    return 0;
  }

  function filtrarItens(itens, consulta, filtroChip = "") {
    const { categoria, termo, norm } = analisarConsulta(consulta, filtroChip);
    const lista = [];
    for (const item of Array.isArray(itens) ? itens : []) {
      if (!item || typeof item.titulo !== "string") continue;
      if (categoria && item.categoria !== categoria) continue;
      const pontos = pontuar(item, norm);
      if (norm && pontos <= 0) continue;
      lista.push({ item, pontos });
    }
    lista.sort((a, b) => {
      if (norm && b.pontos !== a.pontos) return b.pontos - a.pontos;
      const ga = ORDEM_GRUPOS.indexOf(a.item.categoria);
      const gb = ORDEM_GRUPOS.indexOf(b.item.categoria);
      if (ga !== gb) return ga - gb;
      if ((b.item.prioridade || 0) !== (a.item.prioridade || 0)) {
        return (b.item.prioridade || 0) - (a.item.prioridade || 0);
      }
      return a.item.titulo.localeCompare(b.item.titulo, "pt-BR");
    });
    return { categoria, termo, norm, resultados: lista.slice(0, 28).map(x => x.item) };
  }

  function agrupar(resultados) {
    const grupos = [];
    const mapa = new Map();
    for (const item of resultados) {
      const cat = Object.hasOwn(TITULO_GRUPO, item.categoria) ? item.categoria : "comando";
      if (!mapa.has(cat)) {
        const g = { categoria: cat, titulo: TITULO_GRUPO[cat], itens: [] };
        mapa.set(cat, g);
        grupos.push(g);
      }
      mapa.get(cat).itens.push(item);
    }
    return grupos;
  }

  function criar(deps) {
    const dlg = deps.dialogo;
    const entrada = deps.entrada;
    const lista = deps.lista;
    const contagem = deps.contagem;
    const botoesFiltro = deps.filtros || [];
    const fecharBt = deps.fechar;
    if (!dlg || !entrada || !lista) return { abrir() {}, fechar() {}, estaAberta: () => false };

    let filtro = "";
    let ativo = 0;
    let visiveis = [];
    let origemFoco = null;

    function atualizarChips(catEfetiva) {
      for (const b of botoesFiltro) {
        const val = b.dataset.palFiltro || "";
        b.setAttribute("aria-pressed", String(val === (catEfetiva || "")));
      }
    }

    function textoDestacado(pai, texto, termo) {
      if (!termo) {
        pai.textContent = texto;
        return;
      }
      const normTxt = normalizar(texto);
      const normTermo = normalizar(termo);
      const idx = normTermo ? normTxt.indexOf(normTermo) : -1;
      if (idx < 0 || normTxt.length !== texto.length) {
        pai.textContent = texto;
        return;
      }
      const mark = document.createElement("mark");
      mark.textContent = texto.slice(idx, idx + normTermo.length);
      pai.append(texto.slice(0, idx), mark, texto.slice(idx + normTermo.length));
    }

    function desenhar() {
      const todos = typeof deps.coletar === "function" ? deps.coletar() : [];
      const { categoria, termo, resultados } = filtrarItens(todos, entrada.value, filtro);
      visiveis = resultados;
      atualizarChips(categoria);
      if (ativo >= visiveis.length) ativo = Math.max(0, visiveis.length - 1);
      lista.replaceChildren();
      if (!visiveis.length) {
        const vazio = document.createElement("li");
        vazio.className = "pal-vazio";
        vazio.textContent = termo
          ? `Nada encontrado para “${termo}”. Tente outro termo ou limpe o filtro.`
          : "Nenhum item disponível neste filtro.";
        lista.append(vazio);
        if (contagem) contagem.textContent = "0 resultados";
        entrada.removeAttribute("aria-activedescendant");
        return;
      }
      const grupos = agrupar(visiveis);
      let pos = 0;
      for (const g of grupos) {
        const cab = document.createElement("li");
        cab.className = "pal-grupo";
        cab.setAttribute("role", "presentation");
        cab.textContent = g.titulo;
        lista.append(cab);
        for (const item of g.itens) {
          const i = pos++;
          const li = document.createElement("li");
          li.setAttribute("role", "presentation");
          const bt = document.createElement("button");
          bt.type = "button";
          bt.id = "pal-op-" + i;
          bt.className = "pal-item";
          bt.setAttribute("role", "option");
          bt.setAttribute("aria-selected", String(i === ativo));

          const ic = document.createElement("span");
          ic.className = "pal-icone";
          ic.setAttribute("aria-hidden", "true");
          if (item.tom) ic.dataset.tom = item.tom;
          ic.textContent = item.icone || "›";

          const txt = document.createElement("span");
          txt.className = "pal-txt";
          const strong = document.createElement("strong");
          textoDestacado(strong, item.titulo, termo);
          txt.append(strong);
          if (item.subtitulo) {
            const sub = document.createElement("span");
            sub.textContent = item.subtitulo;
            txt.append(sub);
          }

          bt.append(ic, txt);
          if (item.meta) {
            const meta = document.createElement("span");
            meta.className = "pal-meta";
            meta.textContent = item.meta;
            bt.append(meta);
          }
          bt.addEventListener("mouseenter", () => {
            if (ativo === i) return;
            ativo = i;
            marcarAtivo();
          });
          bt.addEventListener("click", () => executar(item));
          li.append(bt);
          lista.append(li);
        }
      }
      if (contagem) contagem.textContent = visiveis.length === 1 ? "1 resultado" : `${visiveis.length} resultados`;
      entrada.setAttribute("aria-activedescendant", "pal-op-" + ativo);
    }

    function marcarAtivo() {
      const botoes = lista.querySelectorAll(".pal-item");
      botoes.forEach((b, i) => b.setAttribute("aria-selected", String(i === ativo)));
      const el = document.getElementById("pal-op-" + ativo);
      if (el) {
        entrada.setAttribute("aria-activedescendant", el.id);
        el.scrollIntoView?.({ block: "nearest" });
      }
    }

    function executar(item) {
      if (!item || typeof item.executar !== "function") return;
      fechar(false);
      item.executar();
    }

    function abrir(filtroInicial = "") {
      if (document.documentElement.classList.contains("apresentacao")) return;
      if (global.AcessoSessao && !global.AcessoSessao.paginaAtiva()) return;
      if (dlg.open) {
        entrada.focus();
        return;
      }
      origemFoco = document.activeElement;
      filtro = Object.hasOwn(TITULO_GRUPO, filtroInicial) ? filtroInicial : "";
      entrada.value = "";
      ativo = 0;
      dlg.showModal();
      desenhar();
      entrada.focus();
    }

    function fechar(devolverFoco = true) {
      if (!dlg.open) return;
      dlg.close();
      visiveis = [];
      lista.replaceChildren();
      entrada.value = "";
      if (devolverFoco && origemFoco && origemFoco.isConnected && typeof origemFoco.focus === "function") {
        origemFoco.focus({ preventScroll: true });
      }
      origemFoco = null;
    }

    entrada.addEventListener("input", () => {
      ativo = 0;
      desenhar();
    });

    entrada.addEventListener("keydown", ev => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!visiveis.length) return;
        ativo = (ativo + (ev.key === "ArrowDown" ? 1 : visiveis.length - 1)) % visiveis.length;
        marcarAtivo();
      } else if (ev.key === "Home" && visiveis.length) {
        ev.preventDefault();
        ativo = 0;
        marcarAtivo();
      } else if (ev.key === "End" && visiveis.length) {
        ev.preventDefault();
        ativo = visiveis.length - 1;
        marcarAtivo();
      } else if (ev.key === "Enter" && visiveis[ativo]) {
        ev.preventDefault();
        executar(visiveis[ativo]);
      } else if (ev.key === "Escape" && entrada.value) {
        ev.preventDefault();
        ev.stopPropagation();
        entrada.value = "";
        ativo = 0;
        desenhar();
      }
    });

    for (const b of botoesFiltro) {
      b.addEventListener("click", () => {
        const val = b.dataset.palFiltro || "";
        filtro = filtro === val ? "" : val;
        if (entrada.value.length && Object.hasOwn(PREFIXOS, entrada.value.trimStart()[0])) {
          entrada.value = entrada.value.trimStart().slice(1).trimStart();
        }
        ativo = 0;
        desenhar();
        entrada.focus();
      });
    }

    if (fecharBt) fecharBt.addEventListener("click", () => fechar(true));
    dlg.addEventListener("click", ev => {
      if (ev.target === dlg) fechar(true);
    });
    dlg.addEventListener("cancel", ev => {
      ev.preventDefault();
      fechar(true);
    });

    return { abrir, fechar, estaAberta: () => !!dlg.open, atualizar: () => { if (dlg.open) desenhar(); } };
  }

  const api = { normalizar, analisarConsulta, filtrarItens, agrupar, criar, PREFIXOS, TITULO_GRUPO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Paleta = api;
})(typeof window !== "undefined" ? window : globalThis);
