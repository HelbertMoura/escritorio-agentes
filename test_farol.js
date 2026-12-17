"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const Farol = require("./static/farol.js");

test("só o pedido mais recente da referência visível pode publicar resultado", async () => {
  const pedidos = [], resultados = [];
  const f = Farol.criar((projeto, geracao) => new Promise(resolve => pedidos.push({ projeto, geracao, resolve })),
    estado => resultados.push(estado));
  const antigo = { url: "https://github.com/a/b/pull/1", geracao: "1" };
  const atual = { url: "https://github.com/a/b/pull/2", geracao: "2" };
  f.selecionar("sessao", "p", antigo);
  assert.equal(pedidos.length, 0);
  const primeira = f.verificar();
  f.selecionar("sessao", "p", atual);
  const segunda = f.verificar();
  const terceira = f.verificar();
  const sha = "a".repeat(40);
  pedidos[1].resolve({ projeto: "p", geracao: "2", estado: "passou", sha });
  pedidos[0].resolve({ projeto: "p", geracao: "1", estado: "passou", sha });
  await Promise.all([primeira, segunda]);
  assert.equal(resultados.at(-1).estado, "consultando");
  pedidos[2].resolve({ projeto: "p", geracao: "2", estado: "pendente", sha: "b".repeat(40) });
  await terceira;
  assert.equal(resultados.at(-1).estado, "pendente");
  assert.ok(!resultados.some(r => r?.estado === "passou"));
  const ultima = f.verificar();
  f.selecionar("nova sessão", "p", atual);
  pedidos[3].resolve({ projeto: "p", geracao: "2", estado: "passou", sha });
  await ultima;
  assert.equal(resultados.at(-1), null);
});

test("exibe ação necessária além da falha sem presumir aprovação ou total de jobs", () => {
  const estado = { estado: "falhou", sinais: ["falhou", "acao_necessaria", "pendente"],
    fontes: { actions: 1, checks: 2, status: 0 } };
  const extras = Farol.evidencias(estado);
  assert.match(Farol.rotulos[estado.estado], /falharam/);
  assert.ok(extras.some(t => /Ação necessária no GitHub/.test(t)));
  assert.ok(extras.some(t => /em andamento ou em espera/.test(t)));
  const fontes = extras.find(t => t.includes("por fonte"));
  assert.match(fontes, /podem se sobrepor/);
  assert.match(fontes, /1 workflow/);
  assert.match(fontes, /2 registros de Checks/);
  assert.doesNotMatch(extras.join(" "), /aprova|jobs|3 verificações/i);
});

test("ação necessária é um estado conhecido e não é duplicada na própria mensagem", async () => {
  const resultados = [];
  const f = Farol.criar(async (projeto, geracao) => ({ projeto, geracao,
    estado: "acao_necessaria", sinais: ["acao_necessaria"], sha: "a".repeat(40) }), r => resultados.push(r));
  f.selecionar("sessao", "p", { geracao: "1" });
  await f.verificar();
  const resultado = resultados.at(-1);
  assert.equal(resultado.estado, "acao_necessaria");
  assert.equal(Farol.rotulos[resultado.estado], "Ação necessária no GitHub; confira no PR");
  assert.deepEqual(Farol.evidencias(resultado), []);
  assert.deepEqual(Farol.evidencias({ ...resultado, estado: "indisponivel" }), []);
});

test("descarta envelopes incoerentes em vez de contradizer a manchete do Farol", async () => {
  for (const campos of [
    { estado: "passou", sinais: ["falhou", "acao_necessaria"] },
    { estado: "falhou", sinais: ["falhou", "passou", "acao_necessaria"] },
    { estado: "falhou", sinais: ["falhou", "falhou"] },
    { estado: "falhou", sinais: ["falhou", "estado_futuro"] },
    { estado: "sem_checks", sinais: ["passou"] },
    { estado: "acao_necessaria" },
    { estado: "indisponivel", sinais: [] },
  ]) {
    const resultados = [];
    const f = Farol.criar(async (projeto, geracao) => ({ projeto, geracao, sha: "a".repeat(40), ...campos }),
      r => resultados.push(r));
    f.selecionar("sessao", "p", { geracao: "1" });
    await f.verificar();
    assert.deepEqual(resultados.at(-1), { estado: "indisponivel" });
  }
});
