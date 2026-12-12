// Copyright (C) 2026 Dev Maniac's
// SPDX-License-Identifier: AGPL-3.0-or-later
// Mesa privada por aba e andar. Apenas uma escolha explícita abre o canal de envio.
"use strict";
window.Mesa = (() => {
  const agentes = [
    { id: "mesa:lia", nome: "Lia", papel: "Ata", atividade: "Organizando os registros" },
    { id: "mesa:bento", nome: "Bento", papel: "Plano de ação", atividade: "Acompanhando tarefas" }
  ].map(d => ({ ...d, provedor: "Firmópolis", estado: "ocupado", nativo: true }));
  const tipos = { nota: "Anotação", decisao: "Decisão", tarefa: "Tarefa", bot: "Contribuição" };
  const $ = id => document.getElementById("mesa-" + id);
  const dlg = document.getElementById("dlg-mesa"), lista = $("lista"), campo = $("texto");
  const sala = SalaMesa.montar(dlg.querySelector(".mesa-cenario canvas"));
  document.getElementById("dlg-debate").addEventListener("close", () => sala(plano ? 1 : 0));
  const registros = [];
  let ativa = false, plano = false, versao = 0, origem;
  const tarefas = () => registros.filter(r => r.tipo === "tarefa").sort((a, b) =>
    Number(a.feita) - Number(b.feita) || (a.prazo || "z").localeCompare(b.prazo || "z") || a.dono.localeCompare(b.dono, "pt-BR"));
  function cabecalho(r) {
    if (r.tipo === "bot" || r.tipo === "debate") return r.autor;
    if (r.tipo !== "tarefa") return tipos[r.tipo];
    return [r.feita ? "Concluída" : "Pendente", r.dono || "Sem responsável", r.prazo ? r.prazo.split("-").reverse().join("/") : "Sem prazo"].join(" · ");
  }
  function ata() {
    const plano = tarefas(), linhas = [$("assunto").value.trim() || "Mesa de agentes", "", "ATA"];
    for (const r of registros) linhas.push(cabecalho(r), r.texto, "");
    linhas.push("PLANO DE AÇÃO");
    for (const r of plano) linhas.push(cabecalho(r), r.texto, "");
    if (!plano.length) linhas.push("Nenhuma tarefa registrada.");
    return linhas.join("\n");
  }
  function controles() {
    const tarefa = $("tipo").value === "tarefa", vazio = !campo.value.trim();
    $("campos").hidden = !tarefa;
    $("info").hidden = vazio;
    $("prazo").disabled = !tarefa;
    $("anotar").disabled = vazio || registros.length >= 100;
    $("bots").disabled = vazio || registros.length >= 100;
    $("debater").disabled = registros.length >= 100;
    $("baixar").disabled = !registros.length;
  }
  function botao(rotulo, acao) {
    const el = document.createElement("button");
    el.type = "button"; el.className = "botao fantasma"; el.textContent = rotulo;
    el.addEventListener("click", acao);
    return el;
  }
  function editarTarefa(item, r) {
    const texto = document.createElement("textarea");
    texto.setAttribute("aria-label", "Tarefa"); texto.maxLength = 1000; texto.value = r.texto;
    const campos = document.createElement("div"); campos.className = "mesa-dupla";
    const dono = document.createElement("input"), prazo = document.createElement("input");
    dono.maxLength = 64; dono.value = r.dono;
    prazo.type = "date"; prazo.min = "1000-01-01"; prazo.max = "9999-12-31"; prazo.value = r.prazo;
    for (const [rotulo, campo] of [["Responsável", dono], ["Prazo", prazo]]) {
      const label = document.createElement("label"); label.append(rotulo, campo); campos.append(label);
    }
    const acoes = document.createElement("div"); acoes.className = "acoes";
    const salvar = botao("Salvar tarefa", () => {
      if (!texto.value.trim() || !prazo.reportValidity()) return;
      Object.assign(r, { texto: texto.value.trim(), dono: dono.value.trim(), prazo: prazo.value });
      mostrar(); lista.focus();
    });
    texto.addEventListener("input", () => { salvar.disabled = !texto.value.trim(); });
    campos.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); salvar.click(); } });
    acoes.append(salvar, botao("Cancelar", () => { mostrar(); lista.focus(); }));
    item.replaceChildren(texto, campos, acoes); texto.focus();
  }
  function mostrar() {
    const todas = tarefas(), abertas = todas.filter(t => !t.feita), decisoes = registros.filter(r => r.tipo === "decisao").length;
    if (dlg.open) sala(plano ? 1 : 0);
    $("lia").setAttribute("aria-pressed", String(!plano));
    $("bento").setAttribute("aria-pressed", String(plano));
    $("resumo").textContent = registros.length === 100 ? "Limite de 100 registros. Baixe a ata ou remova um registro." : plano
      ? todas.length ? "Por prazo · Pendentes " + abertas.length + " · Sem responsável " + abertas.filter(r => !r.dono).length + " · Sem prazo " + abertas.filter(r => !r.prazo).length
        : "Registre uma tarefa para montar o plano de ação."
      : registros.length ? "Registros " + registros.length + " · Decisões " + decisoes + " · Tarefas " + todas.length
        : "Registre uma ideia, uma decisão ou a primeira tarefa.";
    lista.replaceChildren();
    for (const r of plano ? todas : registros) {
      const item = document.createElement("article"), nome = document.createElement("strong"), p = document.createElement("p");
      item.className = r.feita ? "feita" : r.tipo;
      nome.textContent = cabecalho(r); p.textContent = r.texto;
      const acoes = document.createElement("div"); acoes.className = "acoes";
      if (r.tipo === "tarefa") acoes.append(botao(r.feita ? "Reabrir" : "Concluir", () => {
        r.feita = !r.feita; mostrar(); lista.focus();
      }));
      if (r.tipo === "tarefa") acoes.append(botao("Editar", () => editarTarefa(item, r)));
      acoes.append(botao("Remover", () => {
        registros.splice(registros.indexOf(r), 1); mostrar(); lista.focus();
      }));
      item.append(nome, p, acoes); lista.append(item);
    }
    controles();
  }
  function incluir(r) {
    registros.push(r);
    if (r.tipo !== "tarefa") plano = false;
    mostrar();
    lista.scrollTop = plano ? 0 : lista.scrollHeight;
  }
  function abrir(visao) {
    if (document.documentElement.classList.contains("apresentacao") || (window.AcessoSessao && !AcessoSessao.paginaAtiva())) return;
    if (Debate.retomar()) return;
    if (!ativa) { ativa = true; versao++; }
    if (visao) {
      plano = visao === "Bento";
      if (!campo.value) $("tipo").value = plano ? "tarefa" : "nota";
    }
    origem = document.activeElement;
    $("confirmar").hidden = true;
    mostrar(); dlg.showModal();
    if (visao) lista.scrollTop = 0;
    sala(plano ? 1 : 0);
    ($("assunto").value ? campo : $("assunto")).focus();
  }
  function encerrar() {
    if (!ativa) return;
    ativa = plano = false; versao++;
    Debate.fechar();
    window.AcoesBots?.fechar();
    dlg.close(); registros.length = 0;
    $("form").reset(); mostrar();
  }
  for (const [i, id] of ["lia", "bento"].entries()) {
    const quem = agentes[i], c = $(id).querySelector("canvas").getContext("2d");
    c.scale(2, 2); c.imageSmoothingEnabled = false;
    Sprites.terminal(c, 5, 20, 0, false, i, 900, "acenar", quem);
    $(id).addEventListener("click", () => {
      plano = id === "bento";
      if (!campo.value) $("tipo").value = plano ? "tarefa" : "nota";
      mostrar(); lista.scrollTop = 0;
    });
  }
  for (const id of ["mapa", "agenda"]) $(id).addEventListener("click", () => abrir());
  $("minimizar").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => { if (!dlg.open && !Debate.noMapa() && origem) window.focarOuMenu?.(origem); });
  $("tipo").addEventListener("change", controles);
  campo.addEventListener("input", controles);
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    if ($("anotar").disabled) return;
    const tipo = $("tipo").value;
    incluir({ tipo, texto: campo.value.trim(), feita: false, dono: $("dono").value.trim(), prazo: $("prazo").value });
    campo.value = $("dono").value = $("prazo").value = ""; controles(); campo.focus();
  });
  $("debater").addEventListener("click", () => {
    const sessao = versao;
    Debate.abrir(registros, campo.value, (autor, texto) => {
      if (!ativa || sessao !== versao || !dlg.open || registros.length >= 100) return;
      incluir({ tipo: "debate", autor, texto });
    });
  });
  $("bots").addEventListener("click", () => {
    const sessao = versao;
    AcoesBots.abrir("", { texto: campo.value.trim(), registrar(autor, texto) {
      if (!ativa || sessao !== versao || !dlg.open || registros.length >= 100) return;
      campo.value = "";
      incluir({ tipo: "bot", autor, texto });
    } });
  });
  $("baixar").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ata()], { type: "text/plain;charset=utf-8" }));
    a.download = "ata-firmopolis.txt"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
  $("fim").addEventListener("click", () => {
    if (!registros.length && !campo.value && !$("assunto").value) return encerrar();
    $("confirmar").hidden = false; $("voltar").focus();
  });
  $("voltar").addEventListener("click", () => { $("confirmar").hidden = true; $("fim").focus(); });
  $("apagar").addEventListener("click", encerrar);
  for (const evento of ["acesso:suspender", "pagehide", "apresentacao"]) window.addEventListener(evento, encerrar);
  return { abrir, encerrar, versao: () => versao, agentes: () => ativa ? agentes : [] };
})();
