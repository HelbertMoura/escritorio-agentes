// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
"use strict";
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const pasta = "site/demo";
const ler = nome => readFileSync(nome, "utf8");

test("a capa oferece o tour e o caminho resolve em um servidor estático", () => {
  const capa = ler("site/index.html");
  const convite = capa.match(/<a\b[^>]*href="([^"]+)"[^>]*>\s*Experimentar sem instalar/);
  assert.ok(convite, "a capa precisa oferecer a demonstração");
  const alvo = new URL(convite[1], "https://firma.invalid/");
  assert.equal(alvo.origin, "https://firma.invalid");
  assert.ok(existsSync(join("site", alvo.pathname, "index.html")), "o tour precisa existir sem o servidor da firma");
  assert.match(capa, /href="#instalar"[^>]*>Instalar grátis/);
});

test("a demonstração só carrega arquivos locais e veta conexões e formulários", () => {
  assert.ok(existsSync(join(pasta, "index.html")), "a página estática ainda não existe");
  const pagina = ler(join(pasta, "index.html"));
  assert.match(pagina, /http-equiv="Content-Security-Policy"[^>]+connect-src 'none'[^>]+form-action 'none'/);
  const recursos = Array.from(pagina.matchAll(/(?:src|href)="([^"]+)"/g), m => m[1]);
  assert.ok(recursos.length > 0, "o tour precisa de recursos locais");
  for (const caminho of recursos) {
    const url = new URL(caminho, "https://firma.invalid/demo/");
    assert.equal(url.origin, "https://firma.invalid");
    assert.ok(existsSync(join("site", url.pathname)), caminho);
  }
});

test("a fila começa com Flora, a revisão exige contexto e só a simulação confirma a retomada", () => {
  const arquivo = join(pasta, "demo.js");
  assert.ok(existsSync(arquivo), "a lógica local do tour ainda não existe");
  let foco;
  const paineis = new Map(["fila", "pedido", "retomada"].map(id => {
    const titulo = { focus: () => { foco = id; } };
    return [id, { hidden: id !== "fila", dataset: { etapa: id }, querySelector: () => titulo }];
  }));
  const botoes = ["revisar", "aprovar", "voltar", "recomecar"].map(acao => {
    const elemento = new EventTarget();
    elemento.dataset = { acao };
    return elemento;
  });
  const visivel = () => [...paineis].filter(([, p]) => !p.hidden).map(([id]) => id);
  const clicar = nome => botoes.find(b => b.dataset.acao === nome).dispatchEvent(new Event("click"));
  const document = {
    querySelectorAll(seletor) {
      if (seletor === "[data-etapa]") return paineis.values();
      if (seletor === "[data-acao]") return botoes;
      assert.fail(`controle desconhecido: ${seletor}`);
    },
  };
  vm.runInNewContext(ler(arquivo), { document }, { filename: arquivo });

  assert.deepEqual(visivel(), ["fila"]);
  clicar("aprovar");
  assert.deepEqual(visivel(), ["fila"]);
  clicar("revisar");
  assert.deepEqual(visivel(), ["pedido"]);
  assert.equal(foco, "pedido");
  clicar("voltar");
  assert.deepEqual(visivel(), ["fila"]);
  assert.equal(foco, "fila");
  clicar("revisar");
  clicar("aprovar");
  assert.deepEqual(visivel(), ["retomada"]);
  assert.equal(foco, "retomada");
  clicar("recomecar");
  assert.deepEqual(visivel(), ["fila"]);
  assert.equal(foco, "fila");

  const pagina = ler(join(dirname(arquivo), "index.html"));
  assert.match(pagina, /Flora/i);
});
