// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Modo Turno: Central de despacho guiado de pendências no mapa do Firmópolis.
// Percorre a fila real de Recepcao.normalizarFila sem inventar eventos ou ocultar cobertura parcial.
"use strict";
(function (global) {
  function criarEstado() {
    return {
      ativo: false,
      atualId: null,
      atualOrigem: null,
      indice: 0,
      fila: [],
      resolvidos: 0,
      ultimoDestravado: "",
      nomesVistos: new Map(),
    };
  }

  function rotuloItem(item) {
    if (!item) return "";
    if (item.origem === "agentes") return item.dado?.rotulo || "Pedido do agente";
    return item.dado?.nome || "Terminal";
  }

  function origemConfirmada(origem, situacao, fontes) {
    if (fontes && origem && Object.hasOwn(fontes, origem)) {
      return fontes[origem] === "pronto";
    }
    return situacao === "pronto";
  }

  function sincronizarFila(estado, novaFila, mapaNomes, { situacao = "pronto", fontes = null } = {}) {
    const lista = Array.isArray(novaFila) ? novaFila : [];
    const nomes = mapaNomes instanceof Map ? mapaNomes : estado.nomesVistos;
    for (const p of lista) {
      if (!nomes.has(p.id)) nomes.set(p.id, rotuloItem(p));
    }
    const anteriorId = estado.atualId;
    const anteriorOrigem = estado.atualOrigem;
    const tinhaAnterior = Boolean(estado.ativo && anteriorId);
    const indiceExistente = anteriorId ? lista.findIndex(p => p.id === anteriorId) : -1;
    let destravado = false;

    if (tinhaAnterior && indiceExistente < 0) {
      if (origemConfirmada(anteriorOrigem, situacao, fontes)) {
        estado.resolvidos += 1;
        estado.ultimoDestravado = nomes.get(anteriorId) || "Pendência atendida";
        destravado = true;
      } else {
        // Queda ou leitura parcial/indisponível da origem nunca conta como pendência resolvida.
        estado.ultimoDestravado = "";
      }
    }

    estado.fila = lista;
    if (!lista.length) {
      estado.atualId = null;
      estado.atualOrigem = null;
      estado.indice = 0;
      return { mudouFoco: tinhaAnterior, destravado, atual: null };
    }

    if (indiceExistente >= 0) {
      estado.indice = indiceExistente;
      estado.atualId = lista[indiceExistente].id;
      estado.atualOrigem = lista[indiceExistente].origem || null;
      return { mudouFoco: false, destravado: false, atual: lista[indiceExistente] };
    }

    const prox = Math.min(estado.indice, lista.length - 1);
    estado.indice = Math.max(0, prox);
    estado.atualId = lista[estado.indice].id;
    estado.atualOrigem = lista[estado.indice].origem || null;
    return { mudouFoco: true, destravado, atual: lista[estado.indice] };
  }

  function mover(estado, passo) {
    const n = estado.fila.length;
    if (!n) return null;
    estado.indice = ((estado.indice + passo) % n + n) % n;
    estado.atualId = estado.fila[estado.indice].id;
    estado.atualOrigem = estado.fila[estado.indice].origem || null;
    estado.ultimoDestravado = "";
    return estado.fila[estado.indice];
  }

  function progresso(estado) {
    const pendentes = estado.fila.length;
    const resolvidos = estado.resolvidos;
    const totalTurno = pendentes + resolvidos;
    const percentual = totalTurno > 0 ? Math.round((resolvidos / totalTurno) * 100) : (pendentes === 0 ? 100 : 0);
    return {
      indice: pendentes ? estado.indice + 1 : 0,
      pendentes,
      resolvidos,
      totalTurno,
      percentual,
    };
  }

  function montar(deps) {
    const hud = deps.hud;
    const atalho = deps.atalho;
    if (!hud) {
      return {
        iniciar() {}, encerrar() {}, descartar() {}, alternar() {}, mover() {}, sincronizar() {},
        estaAtivo: () => false,
      };
    }

    const estado = criarEstado();
    let situacao = "carregando";
    let fontesAtuais = null;
    let naoClassificadas = 0;

    function tipoPrincipal(item) {
      const t = item?.tipos?.[0];
      if (t === "pergunta") return { chave: "pergunta", texto: "Pergunta" };
      if (t === "erro") return { chave: "erro", texto: "Erro" };
      return { chave: "aprovacao", texto: "Aprovação" };
    }

    function limparDom() {
      hud.hidden = true;
      hud.dataset.estado = "";
      if (deps.contador) deps.contador.textContent = "";
      if (deps.titulo) deps.titulo.textContent = "";
      if (deps.detalhe) deps.detalhe.textContent = "";
      if (deps.aviso) {
        deps.aviso.hidden = true;
        deps.aviso.textContent = "";
      }
    }

    function focarAtual() {
      const item = estado.fila[estado.indice];
      if (item && typeof deps.focar === "function") deps.focar(item);
    }

    function atualizarBotaoAtalho() {
      if (!atalho) return;
      const tem = estado.fila.length > 0;
      const permitido = typeof deps.permitido === "function" ? deps.permitido() : true;
      atalho.hidden = !permitido || (!tem && !estado.ativo);
      atalho.setAttribute("aria-pressed", String(estado.ativo));
      atalho.textContent = estado.ativo ? "Em turno" : `Despachar (${estado.fila.length})`;
    }

    function desenhar() {
      atualizarBotaoAtalho();
      if (!estado.ativo) {
        limparDom();
        return;
      }
      hud.hidden = false;
      const prog = progresso(estado);
      const item = estado.fila[estado.indice] || null;
      const semVisiveis = !item;
      const resumoCobertura = global.Recepcao
        ? global.Recepcao.resumoFila(situacao, estado.fila.length, naoClassificadas)
        : { completa: situacao === "pronto", aviso: "" };
      const limpoConfirmado = semVisiveis && resumoCobertura.completa;

      hud.dataset.estado = limpoConfirmado ? "limpo" : semVisiveis ? "incerto" : "ativo";

      const barra = deps.barra;
      if (barra) {
        barra.style.width = `${limpoConfirmado ? 100 : semVisiveis ? 100 : Math.max(8, prog.percentual)}%`;
      }

      if (deps.contador) {
        if (limpoConfirmado) {
          deps.contador.textContent = `Turno concluído · ${prog.resolvidos} ${prog.resolvidos === 1 ? "resolvida" : "resolvidas"}`;
        } else if (semVisiveis) {
          deps.contador.textContent = prog.resolvidos
            ? `Cobertura incompleta · ${prog.resolvidos} ✓`
            : "Cobertura incompleta";
        } else {
          deps.contador.textContent = `Turno ${prog.indice}/${prog.pendentes}` + (prog.resolvidos ? ` · ${prog.resolvidos} ✓` : "");
        }
      }

      if (deps.badge) {
        if (limpoConfirmado) {
          deps.badge.textContent = "Fila limpa";
          deps.badge.dataset.tipo = "limpo";
        } else if (semVisiveis) {
          deps.badge.textContent = situacao === "parcial" ? "Leitura parcial" : "Sem leitura completa";
          deps.badge.dataset.tipo = "aprovacao";
        } else {
          const tp = tipoPrincipal(item);
          deps.badge.textContent = tp.texto;
          deps.badge.dataset.tipo = tp.chave;
        }
      }

      if (deps.aviso) {
        const mensagens = [];
        if (estado.ultimoDestravado) mensagens.push(`✓ Destravado: ${estado.ultimoDestravado}`);
        if (!resumoCobertura.completa && resumoCobertura.aviso) mensagens.push(resumoCobertura.aviso);
        if (mensagens.length) {
          deps.aviso.hidden = false;
          deps.aviso.dataset.tom = !resumoCobertura.completa ? "alerta" : "ok";
          deps.aviso.textContent = mensagens.join(" · ");
        } else {
          deps.aviso.hidden = true;
          deps.aviso.textContent = "";
        }
      }

      if (semVisiveis) {
        if (deps.titulo) {
          deps.titulo.textContent = limpoConfirmado
            ? "Nenhuma pendência esperando por você"
            : "Nenhuma pendência visível na leitura atual";
        }
        if (deps.detalhe) {
          deps.detalhe.textContent = limpoConfirmado
            ? "Todas as fontes ativas deste andar foram conferidas. Você pode encerrar o turno."
            : resumoCobertura.aviso || "Confira a conexão das fontes antes de concluir que a fila zerou.";
        }
      } else {
        const info = typeof deps.descrever === "function" ? deps.descrever(item) : { titulo: rotuloItem(item), detalhe: "" };
        if (deps.titulo) deps.titulo.textContent = info.titulo;
        if (deps.detalhe) deps.detalhe.textContent = info.detalhe;
      }

      if (deps.abrir) deps.abrir.hidden = semVisiveis;
      if (deps.planejar) deps.planejar.hidden = semVisiveis || !(typeof deps.podePlanejar === "function" && deps.podePlanejar());
      if (deps.anterior) deps.anterior.disabled = estado.fila.length < 2;
      if (deps.proxima) deps.proxima.disabled = estado.fila.length < 2;
    }

    function iniciar() {
      if (document.documentElement.classList.contains("apresentacao")) return;
      if (typeof deps.permitido === "function" && !deps.permitido()) return;
      estado.ativo = true;
      estado.resolvidos = 0;
      estado.ultimoDestravado = "";
      estado.indice = 0;
      estado.atualId = estado.fila[0]?.id || null;
      estado.atualOrigem = estado.fila[0]?.origem || null;
      desenhar();
      focarAtual();
      deps.anunciar?.(estado.fila.length
        ? `Modo turno iniciado com ${estado.fila.length} ${estado.fila.length === 1 ? "pendência" : "pendências"}.`
        : "Modo turno iniciado sem pendências visíveis.");
    }

    function encerrar(devolverFoco = false) {
      if (!estado.ativo) {
        limparDom();
        return;
      }
      estado.ativo = false;
      estado.atualId = null;
      estado.atualOrigem = null;
      estado.ultimoDestravado = "";
      limparDom();
      atualizarBotaoAtalho();
      if (devolverFoco && atalho && !atalho.hidden) atalho.focus({ preventScroll: true });
    }

    function descartar() {
      estado.ativo = false;
      estado.atualId = null;
      estado.atualOrigem = null;
      estado.indice = 0;
      estado.fila = [];
      estado.resolvidos = 0;
      estado.ultimoDestravado = "";
      estado.nomesVistos.clear();
      fontesAtuais = null;
      situacao = "indisponivel";
      naoClassificadas = 0;
      limparDom();
      atualizarBotaoAtalho();
    }

    function sincronizar(fila, sit, naoClass = 0, mapaNomes = null, fontes = null) {
      situacao = sit || "indisponivel";
      naoClassificadas = naoClass || 0;
      fontesAtuais = fontes || null;
      if (typeof deps.permitido === "function" && !deps.permitido()) {
        encerrar(false);
        estado.fila = [];
        atualizarBotaoAtalho();
        return;
      }
      const res = sincronizarFila(estado, fila, mapaNomes, { situacao, fontes: fontesAtuais });
      desenhar();
      if (estado.ativo && res.mudouFoco && res.atual) {
        focarAtual();
      }
    }

    function navegar(passo) {
      if (!estado.ativo || estado.fila.length < 2) return;
      mover(estado, passo);
      desenhar();
      focarAtual();
    }

    if (atalho) atalho.addEventListener("click", () => (estado.ativo ? encerrar(true) : iniciar()));
    if (deps.abrir) deps.abrir.addEventListener("click", () => {
      const item = estado.fila[estado.indice];
      if (item && typeof deps.revisar === "function") deps.revisar(item);
    });
    if (deps.planejar) deps.planejar.addEventListener("click", () => {
      const item = estado.fila[estado.indice];
      if (item && typeof deps.planejarItem === "function") deps.planejarItem(item);
    });
    if (deps.anterior) deps.anterior.addEventListener("click", () => navegar(-1));
    if (deps.proxima) deps.proxima.addEventListener("click", () => navegar(1));
    if (deps.sair) deps.sair.addEventListener("click", () => encerrar(true));

    return {
      iniciar,
      encerrar,
      descartar,
      alternar: () => (estado.ativo ? encerrar(true) : iniciar()),
      mover: navegar,
      sincronizar,
      estaAtivo: () => estado.ativo,
    };
  }

  const api = { criarEstado, origemConfirmada, sincronizarFila, mover, progresso, montar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Turno = api;
})(typeof window !== "undefined" ? window : globalThis);
