// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Observações da fila já lida neste andar. O resumo nunca guarda registros, títulos ou identidades.
"use strict";
(function (global) {
  const COBERTURA = {
    pronto: "Leitura atual", parcial: "Leitura parcial", desatualizado: "Leitura desatualizada",
    indisponivel: "Leitura indisponível", carregando: "Aguardando leitura", desligada: "Fonte desligada",
  };
  const ORIGENS = ["agentes", "ponte"];
  const ROTULO = { agentes: "agentes.chat", ponte: "Ponte" };
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
  const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const temLeitura = status => status === "pronto" || status === "parcial";

  const MOTIVOS_TUCANO = { teto_fonte: "limite da listagem", teto_ponte: "limite da ponte",
    leitura_incompleta: "leitura incompleta", fora: "sem leitura recente" };
  function resumoTucano(t) {
    const motivo = Object.hasOwn(MOTIVOS_TUCANO, t?.motivo) ? MOTIVOS_TUCANO[t.motivo] : "";
    if (t?.estado === "pronto") return "Tucano · leitura confirmada na janela consultada.";
    if (t?.estado === "parcial") return "Tucano · leitura parcial" + (motivo ? " (" + motivo + ")." : ".");
    if (t?.estado === "indisponivel") return "Tucano · fonte indisponível" + (motivo ? " (" + motivo + ")." : ".")
      + " Sinais antigos não entram nesta contagem.";
    return "Sem confirmação da cobertura por fonte.";
  }

  function resumir(fontes, fila, agora = Date.now(), coberturaPonte = null) {
    return ORIGENS.map(origem => {
      const status = fontes?.[origem], cobertura = Object.hasOwn(COBERTURA, status) ? status : "indisponivel";
      const confirma = temLeitura(cobertura);
      const linha = { origem, cobertura, aprovacao: confirma ? 0 : null, pergunta: confirma ? 0 : null,
        semHorario: confirma ? 0 : null, maisAntiga: null };
      if (!confirma) return linha;
      const tucano = origem === "ponte" ? coberturaPonte?.tucano : null;
      if (tucano?.estado === "parcial" || tucano?.estado === "indisponivel") linha.cobertura = "parcial";
      if (tucano) linha.evidencia = resumoTucano(tucano);

      const vistos = new Set(), prefixo = origem === "agentes" ? "run:" : "term:";
      for (const p of fila || []) {
        if (p?.origem !== origem) continue;
        if (tucano?.estado === "indisponivel" && p.dado?.provedor === "Tucano") continue;
        const status = p.dado?.status;
        const tipo = origem === "agentes"
          ? (status === "waiting_approval" ? "aprovacao" : status === "waiting_input" ? "pergunta" : "")
          : p.tipos?.[0];
        if (tipo !== "aprovacao" && tipo !== "pergunta") {
          if (origem === "agentes") linha.cobertura = "parcial";   // o fallback da fila não prova uma aprovação
          continue;
        }
        if (typeof p.id !== "string" || !p.id.startsWith(prefixo) || !p.id.slice(prefixo.length).trim()) {
          linha.cobertura = "parcial";
          continue;
        }
        if (vistos.has(p.id)) continue;
        vistos.add(p.id);
        linha[tipo]++;
        // "desde" do agentes.chat é quando a leitura viu esse estado, não quando o pedido foi feito.
        // Não usa o "desde" normalizado da fila (pode ser início da tarefa), nem o timestamp da ponte.
        const desde = origem === "agentes" && typeof p.dado?.desde === "string" && ISO.test(p.dado.desde)
          ? Date.parse(p.dado.desde) : NaN;
        if (!Number.isFinite(desde) || desde > agora) linha.semHorario++;
        else if (linha.maisAntiga === null || desde < linha.maisAntiga) linha.maisAntiga = desde;
      }
      return linha;
    });
  }

  function descrever(linha) {
    const titulo = ROTULO[linha.origem], estado = COBERTURA[linha.cobertura];
    if (!temLeitura(linha.cobertura)) return { titulo, estado, resumo: "Sem contagem atual confirmada.", horario: "" };
    const temEspera = linha.aprovacao + linha.pergunta > 0;
    const n = (q, singular, plural) => q ? q + " " + (q === 1 ? singular : plural) : "";
    const totais = [n(linha.aprovacao, "pedido de aprovação", "pedidos de aprovação"), n(linha.pergunta, "pergunta", "perguntas")].filter(Boolean).join(" · ");
    const parcial = linha.cobertura === "parcial";
    const resumo = parcial ? (totais || "Nenhuma espera na parte lida") + " · total desconhecido."
      : temEspera ? totais : "Nenhuma espera observada.";
    const horario = [
      linha.maisAntiga !== null ? "Observação mais antiga com horário: " + fmt.format(linha.maisAntiga) : "",
      linha.semHorario > 0 ? linha.semHorario + (linha.semHorario === 1 ? " espera sem horário confirmado" : " esperas sem horário confirmado") : "",
    ].filter(Boolean).join(" · ");
    const evidencia = linha.origem === "ponte" ? linha.evidencia || resumoTucano(null) : "";
    return { titulo, estado, resumo, horario, evidencia };
  }

  const api = { resumir, descrever };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.Gargalos = api;
})(typeof window !== "undefined" ? window : globalThis);
