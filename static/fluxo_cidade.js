// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Motor de Grafo de Fluxo (Pipeline), filtros e Roteiros de Missão (Playbooks) da Cidade v2.
// 100% compatível com o contrato de cidade.py e Missoes — sem alterar o esquema do plano.
"use strict";
(function (global) {
  const ROTEIROS = [
    {
      id: "entrega",
      nome: "Entrega completa",
      descricao: "Da investigação até a conferência final, em 4 missões encadeadas com portões humanos.",
      etapas: [
        "Mapear escopo e critérios",
        "Implementar solução",
        "Revisar código e testes",
        "Conferir entrega final",
      ],
      detalhes: [
        { papel: "Scout", portao: false },
        { papel: "Implementação", portao: false },
        { papel: "Revisão independente", portao: true },
        { papel: "Aceite humano", portao: true },
      ],
    },
    {
      id: "bug",
      nome: "Correção de falha",
      descricao: "Reprodução controlada, correção com regressão e validação humana.",
      etapas: [
        "Reproduzir falha e isolar causa",
        "Corrigir com teste de regressão",
        "Validar correção na prévia",
      ],
      detalhes: [
        { papel: "Diagnóstico", portao: false },
        { papel: "Correção", portao: false },
        { papel: "Aprovação", portao: true },
      ],
    },
    {
      id: "lancamento",
      nome: "Lançamento / Release",
      descricao: "Checklist encadeado com portão humano antes de publicar.",
      etapas: [
        "Conferir pendências e suíte de testes",
        "Atualizar notas da versão",
        "Validar prévia desktop e celular",
      ],
      detalhes: [
        { papel: "QA", portao: false },
        { papel: "Release notes", portao: false },
        { papel: "GO de produção", portao: true },
      ],
    },
    {
      id: "pesquisa",
      nome: "Investigação técnica",
      descricao: "Levantamento de evidências, análise de opções e plano.",
      etapas: [
        "Levantar evidências e restrições",
        "Comparar alternativas e riscos",
        "Consolidar decisão e próximos passos",
      ],
      detalhes: [
        { papel: "Pesquisa", portao: false },
        { papel: "Arquitetura", portao: false },
        { papel: "Decisão", portao: true },
      ],
    },
  ];

  function expandirRoteiro(roteiroId, assunto = "") {
    const r = ROTEIROS.find(x => x.id === roteiroId);
    if (!r) return [];
    const prefixo = String(assunto || "").trim();
    return r.etapas.map(etapa => {
      const cheio = prefixo ? `${prefixo}: ${etapa}` : etapa;
      return cheio.slice(0, 120);
    });
  }

  function expandirRoteiroDetalhado(roteiroId, assunto = "", portoesCustom = null) {
    const r = ROTEIROS.find(x => x.id === roteiroId);
    if (!r) return [];
    const titulos = expandirRoteiro(roteiroId, assunto);
    return titulos.map((titulo, i) => {
      const det = r.detalhes?.[i] || { papel: "Agente", portao: false };
      const portao = Array.isArray(portoesCustom) && typeof portoesCustom[i] === "boolean"
        ? portoesCustom[i]
        : !!det.portao;
      const tituloFinal = portao && !titulo.startsWith("[Portão]") ? `[Portão] ${titulo}`.slice(0, 120) : titulo;
      return { titulo: tituloFinal, papel: det.papel, portao };
    });
  }

  function filtrarMissoes(tarefas, plano, filtro, M) {
    const lista = Array.isArray(tarefas) ? tarefas : [];
    if (!filtro || filtro === "todas") return lista;
    return lista.filter(m => {
      const entregue = M.entregue(m);
      const bloqueada = M.bloqueada(plano, m);
      if (filtro === "entregues") return entregue;
      if (filtro === "bloqueadas") return !entregue && bloqueada;
      if (filtro === "ativas") return !entregue && !bloqueada;
      return true;
    });
  }

  function analisarFluxo(plano, fila, projetoId, M) {
    const todas = Array.isArray(plano?.tarefas) ? plano.tarefas : [];
    const porId = new Map(todas.map(m => [m.id, m]));
    const filhos = new Map();
    for (const m of todas) {
      if (m.depende && porId.has(m.depende)) {
        if (!filhos.has(m.depende)) filhos.set(m.depende, []);
        filhos.get(m.depende).push(m.id);
      }
    }

    const nivelMemo = new Map();
    function nivel(id, pilha = new Set()) {
      if (nivelMemo.has(id)) return nivelMemo.get(id);
      const m = porId.get(id);
      if (!m || !m.depende || !porId.has(m.depende) || pilha.has(id)) {
        nivelMemo.set(id, 0);
        return 0;
      }
      pilha.add(id);
      const v = nivel(m.depende, pilha) + 1;
      nivelMemo.set(id, v);
      return v;
    }

    // Caminho crítico entre missões ainda não entregues (protegido contra ciclos).
    const caminhoMemo = new Map();
    function maiorCaminho(id, pilha = new Set()) {
      if (caminhoMemo.has(id)) return caminhoMemo.get(id);
      if (pilha.has(id)) return [];
      const m = porId.get(id);
      if (!m || M.entregue(m)) return [];
      const proximaPilha = new Set(pilha);
      proximaPilha.add(id);
      const prox = (filhos.get(id) || [])
        .map(cid => maiorCaminho(cid, proximaPilha))
        .sort((a, b) => b.length - a.length)[0] || [];
      const res = [id, ...prox];
      caminhoMemo.set(id, res);
      return res;
    }

    let critico = [];
    for (const m of todas) {
      if (M.entregue(m)) continue;
      const cand = maiorCaminho(m.id);
      if (cand.length > critico.length) critico = cand;
    }
    const conjuntoCritico = new Set(critico.length >= 2 ? critico : []);

    // Conexões entre prédios diferentes causadas por dependências ativas.
    const conexoesMapa = new Map();
    for (const m of todas) {
      if (!m.depende || !porId.has(m.depende) || M.entregue(m)) continue;
      const pai = porId.get(m.depende);
      const de = M.ultimo(pai).projeto;
      const para = M.ultimo(m).projeto;
      if (de && para && de !== para) {
        const chave = de + "->" + para;
        const bloq = !M.entregue(pai);
        const atual = conexoesMapa.get(chave);
        conexoesMapa.set(chave, { de, para, bloqueada: (atual?.bloqueada || false) || bloq });
      }
    }

    // Nós do projeto escolhido (ou todos se projetoId vazio).
    const escopo = projetoId ? todas.filter(m => M.ultimo(m).projeto === projetoId) : todas;
    const colunas = {
      bloqueadas: [],
      prontas: [],
      conferir: [],
      entregues: [],
    };
    for (const m of escopo) {
      const x = fila && Object.hasOwn(fila, m.id) ? fila[m.id] : null;
      const entregue = M.entregue(m);
      const bloq = M.bloqueada(plano, m);
      const situacao = typeof M.andamento === "function" ? M.andamento(plano, m, x) : { rotulo: entregue ? "Entregue" : bloq ? "Bloqueada" : "Em andamento", podeConferir: false };
      const dep = m.depende ? porId.get(m.depende) : null;
      const no = {
        id: m.id,
        missao: m,
        titulo: m.titulo,
        projeto: M.ultimo(m).projeto,
        equipe: M.ultimo(m).equipe,
        nivel: nivel(m.id),
        dependeId: m.depende || "",
        dependeTitulo: dep?.titulo || "",
        desbloqueia: (filhos.get(m.id) || []).length,
        critico: conjuntoCritico.has(m.id),
        portaoHumano: m.titulo.startsWith("[Portão]"),
        situacao,
        estado: entregue ? "entregue" : situacao.podeConferir ? "conferir" : bloq ? "bloqueada" : "pronta",
      };
      if (no.estado === "entregue") colunas.entregues.push(no);
      else if (no.estado === "conferir") colunas.conferir.push(no);
      else if (no.estado === "bloqueada") colunas.bloqueadas.push(no);
      else colunas.prontas.push(no);
    }

    function cadeiaDe(id) {
      const set = new Set();
      if (!id || !porId.has(id)) return set;
      set.add(id);
      let cur = porId.get(id);
      while (cur?.depende && porId.has(cur.depende) && !set.has(cur.depende)) {
        set.add(cur.depende);
        cur = porId.get(cur.depende);
      }
      const pilha = [id];
      while (pilha.length) {
        const atual = pilha.pop();
        for (const f of filhos.get(atual) || []) {
          if (!set.has(f)) {
            set.add(f);
            pilha.push(f);
          }
        }
      }
      return set;
    }

    return {
      colunas,
      critico,
      conexoes: [...conexoesMapa.values()],
      cadeiaDe,
      totais: {
        total: escopo.length,
        bloqueadas: colunas.bloqueadas.length,
        prontas: colunas.prontas.length,
        conferir: colunas.conferir.length,
        entregues: colunas.entregues.length,
        cadeiaCritica: critico.length,
      },
    };
  }

  const api = { ROTEIROS, expandirRoteiro, expandirRoteiroDetalhado, filtrarMissoes, analisarFluxo };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.FluxoCidade = api;
})(typeof window !== "undefined" ? window : globalThis);
