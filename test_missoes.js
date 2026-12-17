"use strict";
const assert = require("node:assert/strict");
const M = require("./static/missoes.js");

{
  const p = { id: "sede", nome: "Sede", cor: M.cores[0], estilo: "torre" };
  const plano = M.mudar(M.vazio(), { acao: "criar", id: "a", titulo: "Revisar", projeto: p, equipe: [] }, 1);
  const m = plano.tarefas[0];
  const caso = (estado, provedor, em = 2) => ({ estado, provedor, em, nome: "Revisão" });
  for (const [estado, provedor, fase, confere] of [
    ["agendada", "OpenBot", "agendada", false],
    ["enviando", "OpenBot", "enviando", false],
    ["recebido", "OpenBot", "recebida", true],
    ["duplicado", "OpenBot", "recebida", true],
    ["resposta", "MausBot", "a_conferir", true],
    ["working", "MausBot", "em_andamento", true],
    ["needs_approval", "MausBot", "aguarda_aprovacao", true],
    ["incerto", "OpenBot", "sem_confirmacao", true],
    ["recusado", "OpenBot", "nao_enviada", true],
  ]) {
    const visao = M.andamento(plano, m, caso(estado, provedor));
    assert.equal(visao.fase, fase);
    assert.equal(visao.podeConferir, confere);
    assert.equal(M.entregue(m), false);
  }
  assert.equal(M.andamento(plano, m, null).fase, "planejada");
  assert.equal(M.andamento(plano, m, caso("novo_estado", "OpenBot")).fase, "desconhecida");
  const entregue = M.mudar(plano, { acao: "entregar", id: "a" }, 3);
  const anterior = M.andamento(entregue, entregue.tarefas[0], caso("recebido", "OpenBot"));
  assert.equal(anterior.fase, "entregue");
  assert.equal(anterior.podeConferir, false);
  assert.equal(M.andamento(entregue, entregue.tarefas[0], {
    ...caso("recebido", "OpenBot"), conferida_em: 3
  }).fase, "conferida");
}

const a = { id: "a", nome: "Arte", cor: M.cores[0], estilo: "jardim", sala: { privada: 1 }, membros: ["a:lia"] };
const b = { id: "b", nome: "Dados", cor: M.cores[1], estilo: "torre", esperas: 1 };
const inicial = M.ler(null);
let plano = M.mudar(inicial, { acao: "criar", id: "1", titulo: "Pesquisa", equipe: ["a:lia"], projeto: a }, 1);
assert.deepEqual(inicial, M.vazio());
assert.equal(plano.projetos[0].sala, undefined);
assert.equal(plano.projetos[0].membros, undefined);
function mudar(op) { plano = M.mudar(plano, op, 10); }
assert.throws(() => mudar({ acao: "criar", id: "2", titulo: "Entrega", depende: "2", projeto: b }));
mudar({ acao: "criar", id: "2", titulo: "Entrega", depende: "1", projeto: b });
assert.throws(() => mudar({ acao: "entregar", id: "2" }));
assert.equal(M.cidade(plano, [a, b])[1].bloqueios, 2);
mudar({ acao: "bloquear", id: "1" });
assert.throws(() => mudar({ acao: "entregar", id: "1" }));
mudar({ acao: "reunir", id: "1", equipe: ["a:lia", "t:123"] });
assert.deepEqual(M.ultimo(plano.tarefas[0]).presentes, ["a:lia", "t:123"]);
assert.deepEqual(M.ultimo(plano.tarefas[0]).equipe, ["a:lia"]);
mudar({ acao: "transferir", id: "1", projeto: b });
assert.equal(M.bloqueada(plano, plano.tarefas[0]), true);
assert.deepEqual(M.rota(plano.tarefas[0], 3), { de: "a", para: "b" });
assert.equal(M.rota(plano.tarefas[0], 2), null);
assert.deepEqual(plano.tarefas[0].eventos[0].equipe, ["a:lia"]);
assert.deepEqual([...M.cidade(plano, [a, b])[1].equipe], ["a:lia"]);
mudar({ acao: "equipe", id: "1", equipe: ["a:lia", "t:123"] });
assert.deepEqual([...M.cidade(plano, [a, b])[1].equipe], ["a:lia", "t:123"]);
mudar({ acao: "liberar", id: "1" });
mudar({ acao: "entregar", id: "1" });
assert.throws(() => mudar({ acao: "transferir", id: "1", projeto: a }));
assert.equal(M.bloqueada(plano, plano.tarefas[1]), false);
mudar({ acao: "entregar", id: "2" });
mudar({ acao: "fachada", projeto: { ...b, estilo: "oficina" } });
const salvo = M.ler(JSON.stringify(plano));
assert.deepEqual(salvo, plano);
const cidade = M.cidade(salvo, [a, b]);
assert.equal(cidade[1].estilo, "oficina");
assert.equal(cidade[1].entregas, 2);
assert.equal(cidade[1].bloqueios, 1);
assert.equal(cidade[1].ativas, 0);
for (const bruto of ["{", "null", "[]", '{"projetos":[null],"tarefas":[]}', JSON.stringify(plano).replace("oficina", "invalido")])
  assert.equal(M.ler(bruto), null);
const adulterado = structuredClone(plano);
adulterado.projetos[0].sala = { px: -10 };
assert.equal(M.ler(JSON.stringify(adulterado)), null);
console.log("Missões OK — dependências, bloqueios, equipes, rotas, persistência e fachadas.");
