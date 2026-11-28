"use strict";
// Capricho F5.3: o cartão-postal do modo foto (static/brincar.js). A foto entra 1:1, sem suavizar, e todo o desenho
// do cartão cai em pixel inteiro, numa unidade par que acompanha o tamanho da foto.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function canvasFalso() {
  const registro = { rects: [], textos: [], imagens: [], suavizar: [] };
  const ctx = new Proxy({}, {
    get: (o, k) => {
      if (k === "fillRect") return (x, y, w, h) => registro.rects.push([x, y, w, h]);
      if (k === "fillText") return (t, x, y) => registro.textos.push([t, x, y, o.font]);
      if (k === "drawImage") return (...a) => registro.imagens.push(a);
      return k in o ? o[k] : () => {};
    },
    set: (o, k, v) => { if (k === "imageSmoothingEnabled") registro.suavizar.push(v); o[k] = v; return true; },
  });
  return { width: 0, height: 0, getContext: () => ctx, registro };
}
const c = {
  console, URLSearchParams, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { search: "" }, performance: { now: () => 0 },
  document: { createElement: () => canvasFalso(), getElementById: () => null, querySelector: () => null, addEventListener() {} },
  addEventListener() {},
};
c.window = c;
vm.runInNewContext(fs.readFileSync("static/brincar.js", "utf8"), c);
const postal = c.Brincar.cartaoPostal;
assert.equal(typeof postal, "function");

const data = new Date(2026, 10, 28);
for (const [fw, fh, dpr, u] of [[1072, 515, 1, 4], [716, 1126, 2, 4], [300, 200, 1, 2], [1600, 900, 3, 6]]) {
  const foto = { width: fw, height: fh };
  for (const regiao of ["litoral", "sertao", "serra", null, "outra"]) {
    const out = postal(foto, { empresa: "Minha Empresa", cidade: "Recife", regiao, data, dpr });
    const m = 10 * u, r = out.registro;
    assert.equal(out.width, fw + 2 * m, "largura: a foto e as duas margens");
    assert.equal(out.height, fh + m + 30 * u, "altura: a margem de cima e o rodapé");
    assert.deepEqual(r.suavizar, [false], "sem suavizar");
    assert.deepEqual(r.imagens, [[foto, m, m]], "a foto entra 1:1, na margem");
    for (const q of r.rects) assert.ok(q.every(Number.isInteger), `retângulo em pixel inteiro: ${q}`);
    for (const [t, x, y, fonte] of r.textos) {
      const px = Number(/^(\d+)px Silkscreen/.exec(fonte)[1]);
      assert.equal(px % (u * 2), 0, `${t}: Silkscreen em múltiplo de 8 px por u/2`);
    }
    const textos = r.textos.map(t => t[0]);
    assert.ok(textos.includes("SAUDAÇÕES DE") && textos.includes("RECIFE") && textos.includes("MINHA EMPRESA · 28/11/2026"), textos.join("|"));
    assert.ok(textos.includes("28 NOV") && textos.includes("2026"), "o carimbo com o dia");
  }
}
const sem = postal({ width: 400, height: 300 }, { empresa: "Firma", data }).registro.textos.map(t => t[0]);
assert.ok(sem.includes("LEMBRANÇA DE") && sem.includes("FIRMA") && sem.includes("28/11/2026"), "sem cidade: lembrança da empresa");

// o botão do modo foto chama o cartão
const fonte = fs.readFileSync("static/brincar.js", "utf8");
assert.match(fonte, /el\("button", null, "Cartão-postal"\)/);
assert.match(fonte, /saida = cartaoPostal\(tela, \{/);
console.log("test_cartao_postal: ok");
