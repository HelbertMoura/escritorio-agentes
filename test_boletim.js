"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Boletim = require("./static/boletim.js");

const snap = {
  empresa: "Dev Maniacs",
  andar: "Térreo",
  escuro: 0.9,
  periodo: "noite",
  contagens: { esp: 2, trab: 4, livres: 1, fora: 0 },
  cidade: { ativas: 3, bloqueadas: 1, entregues: 5 },
  fontes: [{ nome: "agentes.chat", estado: "pronto", rotulo: "Ao vivo" }, { nome: "Ponte", estado: "parcial", rotulo: "Parcial" }],
  cobertura: { completa: false, aviso: "Leitura parcial." },
  pendencias: [{ tipo: "Aprovação", titulo: "Duda · Paleta secreta", detalhe: "agentes.chat" }],
  bloqueiosCidade: [{ titulo: "[Portão] Conferir entrega", dependeTitulo: "Implementar" }],
  salas: [{ nome: "Dev", ocupados: 3, esperando: 1 }],
};

test("gera passagem de turno com cobertura honesta e resumo público sem texto privado", () => {
  const handover = Boletim.gerarPassagemMarkdown(snap, Date.parse("2026-12-26T12:00:00Z"));
  assert.match(handover, /Passagem de Turno · Dev Maniacs/);
  assert.match(handover, /Leitura parcial/);
  assert.match(handover, /Duda · Paleta secreta/);
  assert.match(handover, /\[Portão\] Conferir entrega/);

  const pub = Boletim.gerarResumoPublicoMarkdown(snap, Date.parse("2026-12-26T12:00:00Z"));
  assert.match(pub, /Entregas na Cidade: \*\*5\*\*/);
  assert.doesNotMatch(pub, /Paleta secreta/);
});

test("desenha cartão pixel-art determinístico sem texto privado de tarefas", () => {
  const textos = [];
  const rects = [];
  const ctx = {
    fillRect(x, y, w, h) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && w > 0 && h > 0);
      rects.push([x, y, w, h, this.fillStyle]);
    },
    fillText(t) { textos.push(String(t)); },
  };
  Boletim.desenharCartaoPixel(ctx, 640, 360, snap, Date.parse("2026-12-26T12:00:00Z"));
  assert.ok(rects.length > 30);
  assert.ok(textos.some(t => t.includes("Dev Maniacs")));
  assert.ok(textos.every(t => !t.includes("Paleta secreta")));
});
