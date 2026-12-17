"use strict";
const Farol = (() => {
  const rotulos = {
    consultando: "Consultando o GitHub…",
    sem_checks: "Sem verificações conclusivas",
    pendente: "Há verificações em andamento ou em espera",
    acao_necessaria: "Ação necessária no GitHub; confira no PR",
    falhou: "Uma ou mais verificações falharam ou foram interrompidas",
    passou: "Sucessos observados; nenhuma falha ou pendência visível",
    indisponivel: "Não foi possível verificar",
  };
  const ordemSinais = ["falhou", "acao_necessaria", "pendente", "passou"];
  function sinaisValidos(res) {
    if (!Object.hasOwn(res, "sinais")) return res.estado !== "acao_necessaria"; // servidor anterior
    const { sinais, estado } = res;
    if (!Array.isArray(sinais) || (sinais.length ? sinais[0] : "sem_checks") !== estado) return false;
    let anterior = -1;
    for (const e of sinais) {
      const i = ordemSinais.indexOf(e);
      if (i <= anterior) return false;
      anterior = i;
    }
    return true;
  }
  function evidencias(res) {
    if (!res || res.estado === "indisponivel" || res.estado === "consultando") return [];
    const sinais = Array.isArray(res.sinais) ? res.sinais : [];
    const extras = ["acao_necessaria", "pendente"]
      .filter(e => e !== res.estado && sinais.includes(e)).map(e => rotulos[e]);
    const f = res.fontes;
    if (f && ["actions", "checks", "status"].every(k => Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= 100)) {
      extras.push("Registros por fonte (podem se sobrepor): " +
        `${f.actions} ${f.actions === 1 ? "workflow" : "workflows"} do Actions neste commit (evento de PR) · ` +
        `${f.checks} ${f.checks === 1 ? "registro" : "registros"} de Checks · ${f.status} de status de commit`);
    }
    return extras;
  }
  function criar(consultar, mostrar) {
    let atual = "", alvo = null, sequencia = 0;
    function selecionar(sessao, projeto, ref) {
      const chave = ref && projeto && sessao ? JSON.stringify([sessao, projeto, ref.geracao]) : "";
      if (chave === atual) return;
      atual = chave; alvo = chave ? { projeto, geracao: ref.geracao } : null;
      sequencia++; mostrar(null);
    }
    async function verificar() {
      if (!alvo) return;
      const { projeto, geracao } = alvo;
      const vez = ++sequencia;
      mostrar({ estado: "consultando" });
      try {
        const r = await consultar(projeto, geracao);
        if (vez !== sequencia) return;
        if (r.projeto !== projeto || r.geracao !== geracao || !Object.hasOwn(rotulos, r.estado) ||
            r.estado === "consultando" || !sinaisValidos(r) ||
            (r.estado !== "indisponivel" && !/^[a-f0-9]{40}$/.test(r.sha))) {
          throw new Error();
        }
        mostrar(r);
      } catch {
        if (vez === sequencia) mostrar({ estado: "indisponivel" });
      }
    }
    return { selecionar, verificar };
  }
  return { criar, evidencias, rotulos };
})();
if (typeof module !== "undefined") module.exports = Farol;
