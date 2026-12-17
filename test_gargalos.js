// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
"use strict";

const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { test } = require("node:test");

const agora = Date.parse("2026-12-17T14:00:00Z");
const antigo = "2026-12-17T13:32:00Z", recente = "2026-12-17T13:55:00Z";
const entrada = (origem, id, tipo, desde, extras = {}) => ({
  origem, id, tipos: [tipo, "aprovacao"], desde: Date.parse(antigo),
  dado: { desde, status: tipo === "pergunta" ? "waiting_input" : "waiting_approval", rotulo: "título que não sai do modelo", projeto: "rótulo compartilhado", ...extras },
});
function modelo() {
  assert.ok(existsSync("static/gargalos.js"), "o modelo de gargalos ainda não existe");
  return require("./static/gargalos.js");
}

test("conta só pedidos humanos, uma vez por execução ou terminal e sem misturar origens", () => {
  const { resumir } = modelo();
  const fila = [
    entrada("agentes", "run:1", "pergunta", antigo),
    entrada("agentes", "run:1", "pergunta", antigo),
    entrada("ponte", "term:1", "erro", antigo),
    entrada("ponte", "term:2", "aprovacao", recente),
    entrada("outra", "run:4", "pergunta", antigo),
  ];
  const [agentes, ponte] = resumir({ agentes: "pronto", ponte: "pronto" }, fila, agora);
  assert.deepEqual(agentes, { origem: "agentes", cobertura: "pronto", aprovacao: 0, pergunta: 1, semHorario: 0, maisAntiga: Date.parse(antigo) });
  assert.deepEqual(ponte, { origem: "ponte", cobertura: "pronto", aprovacao: 1, pergunta: 0, semHorario: 1, maisAntiga: null });
});

test("não trata metadado da ponte como início de espera", () => {
  const { resumir, descrever } = modelo();
  const [, ponte] = resumir({ ponte: "pronto" }, [entrada("ponte", "term:1", "aprovacao", antigo)], agora);
  assert.equal(ponte.maisAntiga, null);
  assert.match(descrever(ponte).horario, /sem horário confirmado/i);
});

test("não usa início da tarefa, horário inválido ou futuro como início da espera", () => {
  const { resumir } = modelo();
  const fila = [
    entrada("agentes", "run:1", "aprovacao", undefined, { started_at: antigo }),
    entrada("agentes", "run:2", "pergunta", "2026-12-17T18:00:00Z"),
    entrada("agentes", "run:3", "aprovacao", "16"),
  ];
  const [agentes] = resumir({ agentes: "pronto" }, fila, agora);
  assert.equal(agentes.aprovacao, 2);
  assert.equal(agentes.pergunta, 1);
  assert.equal(agentes.maisAntiga, null);
  assert.equal(agentes.semHorario, 3);
});

test("última leitura ou fonte indisponível nunca vira espera atual nem zero", () => {
  const { resumir, descrever } = modelo();
  const fila = [entrada("agentes", "run:1", "aprovacao", antigo), entrada("ponte", "term:1", "pergunta", antigo)];
  for (const situacao of ["desatualizado", "indisponivel", "carregando", "desligada", undefined]) {
    const r = resumir({ agentes: situacao, ponte: situacao }, fila, agora);
    for (const linha of r) {
      assert.equal(linha.aprovacao, null);
      assert.equal(linha.pergunta, null);
      assert.equal(linha.maisAntiga, null);
      assert.doesNotMatch(descrever(linha).resumo, /0|Nenhuma espera/);
    }
  }
});

test("amostra parcial muda a interpretação da contagem, inclusive quando vazia", () => {
  const { resumir, descrever } = modelo();
  const [amostra, completa] = resumir({ agentes: "parcial", ponte: "pronto" }, [], agora);
  assert.match(descrever(amostra).resumo, /total desconhecido/i);
  assert.match(descrever(completa).resumo, /nenhuma espera observada/i);

  const [lida] = resumir({ agentes: "parcial" }, [entrada("agentes", "run:1", "pergunta", antigo)], agora);
  assert.match(descrever(lida).resumo, /1 pergunta/);
  assert.match(descrever(lida).resumo, /total desconhecido/i);
});

test("um pedido sem ID confirmado deixa a cobertura parcial em vez de virar zero confirmado", () => {
  const { resumir } = modelo();
  const [agentes] = resumir({ agentes: "pronto" }, [entrada("agentes", "ag:fallback", "pergunta", antigo)], agora);
  assert.equal(agentes.cobertura, "parcial");
  assert.equal(agentes.pergunta, 0);
});

test("um waiting_* desconhecido não vira aprovação pelo fallback da fila", () => {
  const { resumir } = modelo();
  const fila = [entrada("agentes", "run:1", "aprovacao", antigo, { status: "waiting_review" })];
  const [agentes] = resumir({ agentes: "pronto" }, fila, agora);
  assert.equal(agentes.cobertura, "parcial");
  assert.equal(agentes.aprovacao, 0);
});

test("não conta linhas passadas de uma fonte indisponível nem inventa quantas ficaram de fora", () => {
  const { resumir, descrever } = modelo();
  const fila = [
    entrada("ponte", "term:1", "aprovacao", antigo, { provedor: "Tucano" }),
    entrada("ponte", "term:2", "pergunta", recente, { provedor: "Claude Code" }),
  ];
  const prova = { tucano: { estado: "indisponivel", observados: 1, visiveis: 1, motivo: "leitura_incompleta" } };
  const [, ponte] = resumir({ ponte: "parcial" }, fila, agora, prova);
  assert.equal(ponte.aprovacao, 0);
  assert.equal(ponte.pergunta, 1);
  assert.match(descrever(ponte).evidencia, /Tucano.*indisponível/);
  assert.doesNotMatch(descrever(ponte).evidencia, /[0-9]|faltaram/);
});
