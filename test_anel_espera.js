"use strict";
// O anel no chão de quem espera você (static/app.js, desenharEtiqueta) em pixel: elipse em degraus na grade do mundo
// pelo Sprites.anel (fillRect inteiro), contorno escuro de 1 px por fora e a cor âmbar ou azul por dentro, pulso de 2
// quadros (400 ms), parado com movimento reduzido. Vale para todo boneco com etiqueta (agentes, tucaninhos, visitas).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const contexto = { window: {}, document: { createElement: () => ({ getContext: () => ({}) }) } };
vm.runInNewContext(fs.readFileSync("static/sprites.js", "utf8"), contexto);
const { anel } = contexto.window.Sprites;

// pinta numa grade e devolve {"x,y": cor} (cada pixel uma vez só)
function pintar(rx, ry, e) {
  const px = new Map(), ctx = { fillStyle: "", fillRect(x, y, w, h) {
    for (const v of [x, y, w, h]) assert.ok(Number.isInteger(v), `coordenada fora da grade: ${[x, y, w, h]}`);
    assert.ok(w === 1 && h === 1, `pixel do mundo, um a um: ${[x, y, w, h]}`);
    for (let i = 0; i < w; i++) { assert.ok(!px.has(`${x + i},${y}`), `pixel pintado duas vezes: ${x + i},${y}`); px.set(`${x + i},${y}`, this.fillStyle); }
  } };
  anel(ctx, 0, 0, rx, ry, "#escuro", "#cor", e);
  return px;
}
const vizinhos4 = (x, y) => [[0, -1], [-1, 0], [1, 0], [0, 1]].map(([a, b]) => `${x + a},${y + b}`);
// os tamanhos que o app.js usa: TAM 22 (10 x 4), 3 faixas a mais por pixel de largura, e o pulso de +1
const casos = [];
for (const e of [1, 2, 3, 4]) for (const abre of [0, 1]) casos.push([10 + 3 * (e - 1) + abre, 4 + 3 * (e - 1) + abre, e]);
for (const [rx, ry, e] of casos) {
  const px = pintar(rx, ry, e), nome = `${rx}x${ry} e=${e}`;
  // simétrico nos dois eixos
  for (const [k, cor] of px) { const [x, y] = k.split(",").map(Number); assert.equal(px.get(`${-x},${y}`), cor, nome); assert.equal(px.get(`${x},${-y}`), cor, nome); }
  // o contorno escuro abraça a cor: nenhum pixel colorido encosta (de lado) no chão de fora nem no buraco do meio
  const fora = new Set();   // o chão de fora: preenchido a partir da borda da caixa
  const pilha = [`${-rx - 1},0`];
  while (pilha.length) {
    const k = pilha.pop(); const [x, y] = k.split(",").map(Number);
    if (fora.has(k) || px.has(k) || Math.abs(x) > rx + 1 || Math.abs(y) > ry + 1) continue;
    fora.add(k);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pilha.push(`${x + a},${y + b}`);
  }
  for (const [k, cor] of px) if (cor === "#cor") assert.ok(vizinhos4(...k.split(",").map(Number)).every(v => px.has(v)), `${nome}: a cor encosta no chão em ${k}`);
  // anel fechado: o centro não se liga ao chão de fora, e tem buraco (é anel, não disco)
  assert.ok(!px.has("0,0") && !fora.has("0,0"), `${nome}: sem buraco no meio ou anel aberto`);
  assert.ok([...px.values()].includes("#escuro") && [...px.values()].includes("#cor"), nome);
  // nos lados (dy = 0), de fora para dentro: e pixels escuros, e da cor e pelo menos e escuros (o buraco vem depois);
  // nada passa de rx x ry
  const linha = [...Array(3 * e)].map((_, i) => px.get(`${rx - i},0`) || ".").join("|");
  assert.equal(linha, [...Array(e).fill("#escuro"), ...Array(e).fill("#cor"), ...Array(e).fill("#escuro")].join("|"), nome);
  for (const k of px.keys()) { const [x, y] = k.split(",").map(Number); assert.ok(Math.abs(x) <= rx && Math.abs(y) <= ry, `${nome}: ${k} fora da caixa`); }
}

// o app.js usa o anel em pixel no lugar da elipse lisa, com o pulso de 2 quadros e parado com movimento reduzido
const app = fs.readFileSync("static/app.js", "utf8");
const bloco = app.slice(app.indexOf("if (espera) { // o anel no chão"), app.indexOf("desenharSelo(b, est, bx, by, r, t);"));
assert.ok(bloco.length > 0, "o bloco do anel de espera");
assert.doesNotMatch(bloco, /ellipse|stroke\(/, "nada de elipse lisa no anel de espera");
assert.match(bloco, /Sprites\.anel\(ctx, Math\.round\(b\.x\), Math\.round\(b\.y\)/, "o anel em pixel, no pé do boneco");
assert.match(bloco, /\+ 3 \* \(e - 1\) \+ abre, ry = Math\.round\(Avatar\.TAM \* 0\.16\) \+ 3 \* \(e - 1\) \+ abre/, "os raios dos casos testados acima");
assert.match(bloco, /abre = menosMovimento\.matches \? 0 : Math\.floor\(t \/ 400\) % 2/, "pulso de 2 quadros de 400 ms, parado com movimento reduzido");
assert.match(bloco, /"#14121c", Mapa\.cor\(est\.classe === "aprovacao" \? "ambar" : "azul"\), e\)/, "contorno escuro e a cor do estado");
// todo boneco com etiqueta passa pelo mesmo desenharEtiqueta (agentes, tucaninhos e terminais, visitas)
assert.match(app, /visiveis\.sort\([^)]*\)[^;]*\.forEach\(b => desenharEtiqueta\(b, t, ocupadas\)\)/);
assert.match(app, /for \(const k of terminais\) desenharEtiqueta\(k, t, ocupadas\)/);
console.log("test_anel_espera: ok");
