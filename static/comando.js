// Distrito privado do andar. Abre sobre o mapa e usa as mesmas fichas e fontes do escritório.
"use strict";

window.Comando = (() => {
  const M = Missoes, $c = id => document.getElementById("cid-" + id);
  const dlg = document.getElementById("cidade"), abrirBotao = document.getElementById("abrir-cidade");
  const vista = $c("vista"), ctxCidade = vista.getContext("2d"), corpo = dlg.querySelector(".cid-corpo");
  const prefixo = "firmopolis:cidade:1:";
  const CHAVE_VISTA = "firmopolis:cidade:vista";
  const CHAVE_TEMA = "firmopolis:cidade:tema";
  const VISTAS_OK = ["iso", "classica"];
  const TEMAS_OK = ["dm", "savassi", "rio", "shibuya", "ny", "paris"];
  function lerPref(k, validos, padrao) {
    try {
      const v = typeof localStorage !== "undefined" && localStorage.getItem ? localStorage.getItem(k) : null;
      return validos.includes(v) ? v : padrao;
    } catch { return padrao; }
  }
  function gravarPref(k, v) {
    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) localStorage.setItem(k, v);
    } catch { /* navegador sem armazenamento */ }
  }
  const mqReduzido = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const prefereMenosMovimento = () => Boolean((typeof menosMovimento !== "undefined" && menosMovimento?.matches) || mqReduzido?.matches);
  let modoMapa = lerPref(CHAVE_VISTA, VISTAS_OK, "iso");
  let temaIso = lerPref(CHAVE_TEMA, TEMAS_OK, "dm");
  let camIso = typeof window !== "undefined" && window.DistritoIso ? window.DistritoIso.criarCamera() : null;
  let isoLarg = 0, isoAlt = 0, isoDpr = 1, ultimoUsoIso = null, precisaQuadro = true, ultimoReduzido = -2000;
  let suprimirClique = false;
  let followIso = { ativo: false, alvoId: null, tipo: null, nome: "", zoomAlvo: 1.55 };
  let interacaoIso = null, semaforoOverrideIso = null, toastTimer = null, tipAlvoId = null, tipFechadoManual = false;
  let ultimoClimaIso = "limpo", ultimoTempoIso = 0;
  const ponteirosAtivos = new Map();
  let arraste = null, pinchInicial = null;
  const avisar = msg => { $c("aviso").textContent = msg; };
  const botao = (texto, executar, classe = "botao fantasma") => {
    const b = elem("button", classe, texto);
    b.type = "button"; b.addEventListener("click", executar); return b;
  };
  const verbos = { criar: "Criada", bloquear: "Bloqueada", liberar: "Liberada", equipe: "Equipe atualizada",
    reunir: "Reunião", transferir: "Transferida", entregar: "Entregue", conferir_entrega: "Entrega conferida" };
  const quantidade = (n, nome, plural = nome + "s") => n + " " + (n === 1 ? nome : plural);
  let chave, contaDaVisita, projetoDoFormulario, identidade, plano, bruto, ilegivel, predios = [], agentes = new Map();
  let atual, selecionada, modo, interior, reunidos, viagem, replay, arrastada, areas = [], quadroId, assinaturaFonte;
  let equipe = new Set(), porPagina = 4, festaEntrega = null;
  let visao = "lista", filtroMissao = "todas", roteiroEscolhido = "entrega", conexoesAtuais = [];
  const projeto = () => predios.find(p => p.id === atual);
  const missao = () => plano.tarefas.find(m => m.id === selecionada);
  const nomes = ids => ids.map(id => agentes.get(id)?.nome || "Indisponível").join(", ") || "Sem equipe";
  const permitida = () => !!mundo && !!estado && !!config && !trocando && estadoAndar === Andar.atual &&
    !Andar.perfil(config).noSaguao && podeExibirRecepcao() && !$("v-escritorio").hidden;
  function contexto() {
    const conta = chaveContaFavoritos();
    const base = conta && !config.previa ? prefixo + JSON.stringify(conta) + ":" : "";
    return { base, conta: base ? base + Andar.atual : "",
      visita: JSON.stringify([conta, estado.usuario, Andar.atual, Andar.geracao]) };
  }
  let sync, remoto, legado, erroSync, autorizacao, enviando;
  const VIGENCIA_GARGALOS = 30000;   // o escritório atualiza a leitura a cada 10 s; não guarda foto indefinidamente
  const escopoGargalos = () => JSON.stringify([estado?.usuario, Andar.atual, Andar.geracao]);
  let dadosGargalos = null, assinaturaGargalos = "";
  function desenharGargalos() {
    const painel = $c("gargalos"), lista = $c("gargalos-lista"), G = window.Gargalos;
    if (!G || !dlg.open || !painel?.open || painel.hidden) return;
    const atual = dadosGargalos && Date.now() <= dadosGargalos.ate && dadosGargalos.escopo === escopoGargalos()
      && !trocando && estadoAndar === Andar.atual;
    const dados = atual ? dadosGargalos.linhas : G.resumir(null, []);
    const nova = JSON.stringify(dados);
    if (nova === assinaturaGargalos) return;
    assinaturaGargalos = nova;
    lista.replaceChildren(...dados.map(linha => {
      const { titulo, estado, resumo, horario, evidencia } = G.descrever(linha);
      const item = elem("li"), cabeca = elem("div", "cid-linha cid-gargalos-cabeca");
      cabeca.append(elem("strong", null, titulo), elem("small", null, estado));
      item.append(cabeca, elem("p", null, resumo));
      if (horario) item.append(elem("small", null, horario));
      if (evidencia) item.append(elem("small", null, evidencia));
      return item;
    }));
  }
  function atualizarGargalos(foto) {
    const agora = Date.now();
    dadosGargalos = foto && window.Gargalos && estado && config && !trocando && estadoAndar === Andar.atual
      ? { linhas: window.Gargalos.resumir(foto.fontes, foto.fila, agora, foto.coberturaPonte), escopo: escopoGargalos(), ate: agora + VIGENCIA_GARGALOS }
      : null;
    desenharGargalos();
  }
  $c("gargalos")?.addEventListener("toggle", desenharGargalos);
  let chaveFarol, refFarol, estadoFarol, farolDesligado = true;
  const farol = Farol.criar((id, geracao) => sync.verificarPR(id, geracao), mostrarFarol);
  function mostrarFarol(res) {
    estadoFarol = res;
    const texto = $c("farol-resultado");
    const motivo = { head_mudou: "O commit mudou durante a consulta. Verifique novamente.",
      github: "O GitHub não forneceu uma leitura completa. Confira no PR.",
      ocupado: "Há outras consultas em andamento. Tente novamente em instantes.",
      limite: "O GitHub limitou ou recusou a consulta. Abra o PR ou tente mais tarde." };
    const mensagem = res ? [Farol.rotulos[res.estado], ...Farol.evidencias(res), res.sha && "Commit " + res.sha.slice(0, 12),
      res.em && "Consulta em " + new Date(res.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
      motivo[res.motivo]].filter(Boolean).join(" • ") :
      refFarol ? "Verifique quando precisar. Nenhuma consulta aberta." : "";
    if (texto.textContent !== mensagem) texto.textContent = mensagem;
    texto.dataset.estado = res?.estado || "";
    $c("farol-verificar").disabled = farolDesligado || res?.estado === "consultando";
  }
  function atualizarFarol(p) {
    const painel = $c("farol"), existe = !!p && !!remoto?.farol && plano.projetos.some(a => a.id === p.id);
    const ref = existe && Object.hasOwn(remoto.farol, p.id) ? remoto.farol[p.id] : null;
    const chave = existe ? JSON.stringify([identidade, p.id, ref?.geracao]) : "";
    painel.hidden = !p || !remoto?.farol;
    $c("farol-orientacao").textContent = existe ?
      "Guarde um PR público no seu plano e consulte o commit quando precisar. Isso não verifica regras para mesclar o PR." :
      "Salve a fachada ou uma missão neste projeto para vincular um PR público.";
    $c("farol-form").hidden = !existe;
    $c("farol-acoes").hidden = !ref;
    $c("farol-salvar").disabled = $c("farol-remover").disabled = !!erroSync || !!enviando;
    const link = $c("farol-link");
    if (ref) link.href = ref.url; else link.removeAttribute("href");
    if (chave !== chaveFarol) {
      painel.open = Boolean(chaveFarol && chave && painel.open && ref);
      $c("farol-url").value = ref?.url || "";
      chaveFarol = chave;
    }
    refFarol = ref;
    farolDesligado = !ref || !!erroSync || !!enviando;
    farol.selecionar(identidade, p?.id, erroSync ? null : ref);
    mostrarFarol(estadoFarol);
  }
  async function vincularFarol(url) {
    const p = projeto();
    if (!p || !sync || erroSync || enviando || !plano.projetos.some(a => a.id === p.id)) return;
    farol.selecionar(null, null, null);
    await salvar({ acao: "vincular_pr", id: p.id, url });
    if (dlg.open) atualizarFarol(projeto());
  }
  $c("farol-form").addEventListener("submit", ev => {
    ev.preventDefault();
    const url = $c("farol-url").value.trim();
    if (url) vincularFarol(url);
  });
  $c("farol-remover").addEventListener("click", () => vincularFarol(""));
  $c("farol-verificar").addEventListener("click", () => farol.verificar());
  function receber(d) {
    const anterior = missao();
    if (modo === "editar" && !enviando) {
      const fachada = plano => plano.projetos.find(p => p.id === projetoDoFormulario);
      if (JSON.stringify(fachada(plano)) !== JSON.stringify(fachada(d.plano))) {
        cancelar(); avisar("A fachada mudou em outro dispositivo. Abra novamente para editar.");
      }
    }
    if (erroSync && $c("aviso").textContent === erroSync) avisar("Conexão restabelecida.");
    plano = d.plano; remoto = d; erroSync = "";
    if (!dlg.open) return;
    const m = missao();
    if (anterior && (!m || M.ultimo(m).projeto !== atual || m.eventos.length !== anterior.eventos.length)) {
      if (modo === "transferir" || autorizacao) cancelar();
      if (!m || M.ultimo(m).projeto !== atual) selecionada = null;
      if (!modo) equipe = new Set(selecionada ? M.ultimo(m).equipe : []);
      replay = null; viagem = null; reunidos = null;
    }
    if (autorizacao && (d.rev !== autorizacao.rev || (autorizacao.envio && !sync.pode()))) cancelar();
    fontes(); renderizar();
  }
  function falhaSync(msg, offline) {
    if (offline) erroSync = msg;
    if (!dlg.open) return;
    if (offline) {
      if (autorizacao) cancelar();
      statusPlano(); painelMissoes(); painelEquipe();
      atualizarFarol(projeto());
    }
    avisar(msg);
  }
  function statusPlano() {
    const local = $c("local");
    local.textContent = !sync ? "Plano temporário nesta aba. A demonstração não envia missões." :
      erroSync || (!remoto ? "Sincronizando plano…" : "Sincronizado · Só você neste andar. O envio exige autorização por missão.");
    if (erroSync) local.append(" ", botao("Reconectar", () => sync.atualizar()));
    if (legado && remoto?.rev === 0 && !erroSync) {
      local.append(" ", botao("Importar deste navegador", () => salvar({ acao: "importar", plano: legado })));
    }
    for (const id of ["novo", "criar", "editar", "salvar", "bt-roteiro"]) {
      const el = $c(id);
      if (el) el.disabled = !!sync && (!remoto || !!erroSync || !!enviando);
    }
  }
  function carregar() {
    const c = contexto();
    if (identidade === c.visita) return;
    if (identidade) suspender();
    identidade = c.visita; chave = c.conta; bruto = null;
    if (chave) try { bruto = localStorage.getItem(chave); } catch { chave = ""; }
    legado = M.ler(bruto); ilegivel = !legado;
    plano = M.vazio(); atual = null; selecionada = null;
    if (c.conta) {
      if (!legado?.projetos.length) legado = null;
      sync = CidadeSync.criar({ usuario: estado.usuario, andar: Andar.atual, aberto: () => dlg.open,
        vigente: () => permitida() && c.visita === contexto().visita, receber, falha: falhaSync });
      sync.atualizar();
    }
  }
  function fontes() {
    const lista = new Map(), pessoas = new Map();
    const incluir = (id, nome, sala) => {
      if (lista.has(id)) return lista.get(id);
      const i = lista.size, p = { id, nome, sala, estilo: M.estilos[i % 3], cor: M.cores[i % 6], membros: [], esperas: 0, trabalhos: 0 };
      lista.set(id, p); return p;
    };
    // Antes de montar os times, a planta agrupa toda a empresa em Novos. O distrito já conhece os setores da fonte.
    const setores = new Map((estado.agentes || []).map(a => [a.id, a.setor?.nome]));
    const porSetor = !config.times.length && [...setores.values()].some(Boolean);
    for (const s of predio.salas) if (s.handles && (!porSetor || s.projeto)) incluir(s.chave, s.nome, s);
    const sede = () => incluir("sede", config.empresa || "Sede");
    const contagens = new Map();
    for (const t of estado.tarefas || []) {
      const n = contagens.get(t.agente_id) || { total: 0, esperas: 0 };
      n.total++;
      if (estadoDe(t.status).filtro === "esp") n.esperas++;
      contagens.set(t.agente_id, n);
    }
    function pessoa(p, a, contagem) {
      pessoas.set(a.id, a); p.membros.push(a.id);
      p.esperas += contagem?.esperas ?? Number(a.situacao === "esp");
      p.trabalhos += contagem?.total ?? Number(["esp", "trab"].includes(a.situacao));
      if (contagem?.total > 1) a.estado += " · " + quantidade(contagem.total, "tarefa");
    }
    for (const b of mundo.bonecos.values()) {
      const sala = b.mesa?.sala, setor = setores.get(b.id);
      const p = porSetor && setor && predio.salas.includes(sala) ? incluir("setor:" + setor, setor, sala) :
        lista.get(sala?.chave) || (sala && predio.salas.includes(sala) ? incluir(sala.chave, sala.nome, sala) : sede());
      pessoa(p, { id: "a:" + b.id, nome: b.nome, ap: b.ap, situacao: situacao(b), estado: textoEstado(b),
        tarefa: b.trabalho?.rotulo, abrir: () => focarAgente(b, { foco: true }) }, contagens.get(b.id));
    }
    for (const d of terminaisDaPonte()) {
      const p = d.projeto ? incluir("ponte:" + d.projeto, d.projeto) : sede();
      pessoa(p, { id: "t:" + d.id, nome: d.nome, terminal: d, situacao: situacaoTerminal(d),
        estado: esperaDe(d) || (d.estado === "ocupado" ? "Trabalhando" : "Livre"), tarefa: d.atividade, abrir: () => focarTerminal(d) });
    }
    if (!lista.size) sede();
    agentes = pessoas;
    predios = M.cidade(plano, [...lista.values()]);
    if (!projeto()) {
      if (modo) {
        cancelar();
        avisar("O projeto saiu do mapa. O formulário foi fechado sem salvar.");
      }
      atual = predios.find(p => p.bloqueios)?.id || predios[0].id;
      selecionada = null; equipe.clear(); reunidos = null; replay = null; viagem = null; interior = false;
    }
  }
  function atualizar() {
    // Uma página carregada direto em outra tela também precisa descartar o plano ao sair.
    // A primeira conta confirmada é a dona desta sessão, até o respectivo evento de descarte.
    if (!contaDaVisita && estado && config && !trocando && estadoAndar === Andar.atual) contaDaVisita = contexto().base;
    if (!permitida()) { abrirBotao.hidden = true; if (identidade) suspender(); return; }
    if (identidade && identidade !== contexto().visita) suspender();
    if (!identidade && contexto().conta && CidadeSync.direta()) carregar();
    abrirBotao.hidden = false;
    if (!dlg.open) return;
    if (autorizacao?.envio && !sync.pode()) {
      cancelar(); avisar("A ponte foi desconectada. Confira o destino antes de autorizar.");
    }
    fontes();
    const nova = JSON.stringify([predios.map(p => [p.id, p.nome, p.membros, p.esperas]), !!sync?.pode(),
      [...agentes.values()].map(a => [a.id, a.nome, a.ap, a.situacao, a.estado, a.tarefa]), falhou, estado.conexao]);
    if (nova !== assinaturaFonte) {
      assinaturaFonte = nova;
      if (modo === "criar") $c("form-titulo").textContent = titulos.criar + " · " + nomes([...equipe]);
      renderizar();
    }
  }
  function abrir(id, missaoId) {
    if (!permitida() || dlg.open) return;
    carregar(); fontes();
    if (id) atual = (predios.find(p => p.id === id) || predios.find(p => p.sala?.chave === id))?.id || atual;
    interior = false; equipe.clear(); selecionada = null; assinaturaFonte = null; visao = "lista"; filtroMissao = "todas";
    if (missaoId) {
      const m = plano.tarefas.find(t => t.id === missaoId);
      if (m) {
        atual = M.ultimo(m).projeto;
        selecionada = m.id;
        equipe = new Set(M.ultimo(m).equipe);
      }
    }
    avisar(ilegivel ? "O plano antigo deste navegador não pôde ser importado." : "");
    dlg.showModal(); sync?.atualizar(); dimensionar(); atualizar(); corpo.scrollTop = 0; animar(0);
  }
  function abrirComRascunho({ titulo = "", agenteId = "", projetoId = "" } = {}) {
    if (!permitida()) return;
    if (!dlg.open) abrir(projetoId);
    else if (projetoId && predios.some(p => p.id === projetoId)) escolher(projetoId);
    if (agenteId && agentes.has(agenteId)) equipe = new Set([agenteId]);
    selecionada = null; visao = "lista";
    renderizar(); formulario("criar");
    if (titulo) $c("texto").value = String(titulo).trim().slice(0, 120);
    avisar("Revise o título e a equipe antes de criar a missão.");
  }
  function resumo() {
    if (!permitida()) return null;
    const atualVisita = contexto().visita;
    if (identidade && identidade !== atualVisita) {
      suspender();
      return null;
    }
    if (!identidade || !plano) return null;
    let ativas = 0, bloqueadas = 0, entregues = 0;
    for (const m of plano.tarefas) {
      if (M.entregue(m)) entregues++;
      else if (M.bloqueada(plano, m)) bloqueadas++;
      else ativas++;
    }
    return {
      predios: predios.map(p => ({ id: p.id, nome: p.nome, ativas: p.ativas, bloqueios: p.bloqueios, entregas: p.entregas })),
      tarefas: plano.tarefas.map(m => ({ id: m.id, titulo: m.titulo, projeto: M.ultimo(m).projeto, entregue: M.entregue(m), bloqueada: M.bloqueada(plano, m) })),
      ativas, bloqueadas, entregues,
    };
  }
  function cancelar() {
    autorizacao = null; $c("automacao").hidden = true; $c("automacao").replaceChildren();
    if ($c("roteiro")) { $c("roteiro").hidden = true; $c("roteiro").replaceChildren(); }
    modo = ""; projetoDoFormulario = null; $c("form").hidden = true; $c("form").reset();
    $c("depende").replaceChildren(); $c("para").replaceChildren();
  }
  function silenciarAudio() {
    if (typeof window !== "undefined" && window.DistritoAudio?.desativar) {
      window.DistritoAudio.desativar();
    }
    const bt = $c("iso-audio");
    if (bt) bt.setAttribute("aria-pressed", "false");
  }
  function atualizarBotaoSeguir() {
    const bt = $c("iso-seguir");
    if (bt) bt.setAttribute("aria-pressed", String(Boolean(followIso.ativo)));
  }
  function mostrarToast(msg, ms = 3600) {
    const el = $c("evento-toast");
    if (!el) return;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (!msg) { el.hidden = true; el.textContent = ""; return; }
    el.textContent = String(msg);
    el.hidden = false;
    if (ms > 0) {
      toastTimer = setTimeout(() => { el.hidden = true; toastTimer = null; }, ms);
    }
  }
  function cancelarFollowIso(avisarCancelamento = false) {
    const estava = followIso.ativo;
    if (typeof window !== "undefined" && window.DistritoIso?.cancelarFollow) {
      window.DistritoIso.cancelarFollow(followIso);
    } else {
      followIso.ativo = false; followIso.alvoId = null; followIso.tipo = null; followIso.nome = "";
    }
    atualizarBotaoSeguir();
    if (estava && avisarCancelamento) {
      mostrarToast("Câmera livre.");
      pedirQuadro();
    }
    return estava;
  }
  function iniciarFollowAlvo(alvo) {
    if (!alvo || !window.DistritoIso?.iniciarFollow) return false;
    followIso = window.DistritoIso.iniciarFollow(alvo);
    atualizarBotaoSeguir();
    if (followIso.ativo) {
      mostrarToast("Seguindo · " + followIso.nome);
      pedirQuadro();
    }
    return followIso.ativo;
  }
  function alternarFollowIso() {
    if (!usarIso()) return false;
    if (followIso.ativo) {
      cancelarFollowIso(true);
      return false;
    }
    const atores = areas?.atores || [];
    const preferido = atores.find(a => a.tipo === "van") || atores.find(a => a.tipo === "pedestre") || atores[0];
    if (!preferido) {
      mostrarToast("Nenhum cidadão ou van em movimento agora.");
      return false;
    }
    return iniciarFollowAlvo(preferido);
  }
  function alternarAudioIso() {
    if (typeof window === "undefined" || !window.DistritoAudio) return false;
    const ligado = window.DistritoAudio.alternar({ tema: temaIso, clima: ultimoClimaIso, proximidadeLago: calcularProximidadeLago() });
    const bt = $c("iso-audio");
    if (bt) bt.setAttribute("aria-pressed", String(ligado));
    mostrarToast(ligado ? "Áudio ligado · " + (window.DistritoAudio.TRILHAS?.[temaIso]?.nome || temaIso) : "Áudio silenciado.");
    return ligado;
  }
  function ehCampoEditavel(el) {
    if (!el) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (el.isContentEditable === true) return true;
    const ce = el.getAttribute?.("contenteditable");
    return ce === "" || ce === "true";
  }
  function baixarPostalIso() {
    if (!usarIso() || !window.DistritoIso?.gerarCartaoPostal) return null;
    const ceu = typeof Ceu !== "undefined" && Ceu?.agora ? Ceu.agora() : { hora: "", periodo: "", h: 13, escuro: 0 };
    const clima = typeof Clima !== "undefined" && Clima?.tipo ? Clima.tipo() : ultimoClimaIso;
    const climaTxt = typeof Clima !== "undefined" && Clima?.texto ? (Clima.texto(true) || ceu.periodo || "") : (ultimoClimaIso || "");
    const p = predios.find(x => x.id === replay?.evento.projeto) || projeto();
    const r = replay?.rota || viagem?.rota;
    const empresa = config?.empresa || document.getElementById?.("empresa")?.textContent?.trim() || "Firmópolis";
    const postal = window.DistritoIso.gerarCartaoPostal({
      dados: { predios: prediosIso(p?.id), ceu, clima, atual: p?.id, rotas: r ? [r] : [], conexoes: conexoesAtuais },
      tema: temaIso,
      tempo: ultimoTempoIso,
      reducedMotion: prefereMenosMovimento(),
      empresa,
      horarioTexto: ceu.hora || "",
      climaTexto: climaTxt,
      criarCanvas: (w, h) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        return c;
      },
    });
    const dispararLink = (href, revogar) => {
      const a = document.createElement?.("a");
      if (a) {
        a.href = href;
        a.download = postal.arquivo;
        a.click?.();
      }
      if (revogar && typeof URL !== "undefined" && URL.revokeObjectURL) {
        setTimeout(() => URL.revokeObjectURL(href), 120);
      }
    };
    const cv = postal?.canvas;
    if (cv) {
      if (typeof cv.toBlob === "function" && typeof URL !== "undefined" && URL.createObjectURL) {
        cv.toBlob(blob => {
          if (blob) dispararLink(URL.createObjectURL(blob), true);
          else if (typeof cv.toDataURL === "function") dispararLink(cv.toDataURL("image/png"), false);
        }, "image/png");
      } else if (typeof cv.toDataURL === "function") {
        dispararLink(cv.toDataURL("image/png"), false);
      }
    }
    window.DistritoIso.dispararCelebracao?.(p?.id || "geral", ultimoTempoIso);
    window.DistritoAudio?.tocarEfeito?.("chime");
    mostrarToast("Cartão postal salvo · " + postal.arquivo);
    pedirQuadro();
    return postal;
  }
  function calcularProximidadeLago() {
    const lm = areas?.lagoMundo;
    if (!lm || !camIso) return 0;
    const dist = Math.hypot((camIso.x || 0) - lm.wx, (camIso.y || 0) - lm.wy);
    return Math.max(0, Math.min(1, 1 - dist / 280));
  }
  const NOMES_ESTILO = { oficina: "Oficina", torre: "Torre", jardim: "Jardim" };
  function esconderTooltip() {
    const tip = $c("tooltip");
    if (tip) tip.hidden = true;
    tipAlvoId = null;
  }
  function mostrarTooltip(id) {
    const tip = $c("tooltip");
    if (!tip || !usarIso()) { esconderTooltip(); return; }
    const p = predios.find(x => x.id === id);
    if (!p) { esconderTooltip(); return; }
    tipAlvoId = p.id;
    const nomeEl = $c("tip-nome"), estEl = $c("tip-estilo"), statsEl = $c("tip-stats");
    if (nomeEl) nomeEl.textContent = p.nome;
    if (estEl) estEl.textContent = NOMES_ESTILO[p.estilo] || "Oficina";
    if (statsEl) {
      const partes = [
        quantidade(p.membros?.length || 0, "agente"),
        quantidade(p.entregas || 0, "entrega"),
      ];
      if (p.bloqueios) partes.push(p.bloqueios + " (!)");
      if (p.esperas) partes.push(p.esperas + " (?)");
      statsEl.textContent = partes.join(" · ");
    }
    tip.hidden = false;
  }
  function limpar() {
    cancelar(); cancelAnimationFrame(quadroId); festaEntrega = null;
    silenciarAudio(); cancelarFollowIso(false); esconderTooltip(); mostrarToast("", 0);
    interacaoIso = null; semaforoOverrideIso = null; tipFechadoManual = false;
    atualizarFarol(null);
    const gargalos = $c("gargalos");
    if (gargalos) { gargalos.hidden = true; gargalos.open = false; }
    $c("gargalos-lista")?.replaceChildren(); assinaturaGargalos = "";
    replay = null; reunidos = null; viagem = null; arrastada = null; conexoesAtuais = [];
    ponteirosAtivos.clear(); arraste = null; pinchInicial = null; suprimirClique = false;
    if ($c("fluxo")) { $c("fluxo").hidden = true; $c("fluxo").replaceChildren(); }
    equipe.clear(); agentes.clear(); predios = []; areas = []; assinaturaFonte = null;
    for (const id of ["agentes", "missoes", "predios", "nome", "aviso", "contagem", "fonte", "form-titulo", "filme", "local"]) $c(id).replaceChildren();
    ctxCidade.clearRect(0, 0, vista.width, vista.height);
  }
  function fechar() { if (dlg.open) dlg.close(); limpar(); }
  function suspender() {
    dadosGargalos = null;
    sync?.encerrar(); sync = remoto = legado = erroSync = enviando = null;
    fechar(); abrirBotao.hidden = true; plano = null; chave = null; identidade = null; bruto = null;
  }
  function escolher(id) {
    if (id === atual) { alternarSala(); return; }
    cancelar(); selecionada = null; equipe.clear(); atual = id; interior = false;
    reunidos = null; viagem = null; replay = null; avisar(""); renderizar();
  }
  function alternarSala() {
    if (replay) { replay = null; interior = false; avisar(""); renderizar(); $c("ver").focus(); return; }
    interior = !interior; reunidos = null; viagem = null; replay = null; renderizar();
  }
  function usarIso() {
    return modoMapa === "iso" && !interior && !!window.DistritoIso;
  }
  function prediosIso(atualId) {
    if (predios.length <= 16) return predios;
    const fatia = predios.slice(0, 16);
    if (atualId && !fatia.some(x => x.id === atualId)) {
      const alvo = predios.find(x => x.id === atualId);
      if (alvo) fatia[fatia.length - 1] = alvo;
    }
    return fatia;
  }
  function atualizarBarraMapa() {
    const barra = $c("mapa-barra"), temasEl = $c("temas"), camEl = $c("cam");
    const emIso = modoMapa === "iso" && !interior;
    if (barra) {
      barra.hidden = !!interior;
      for (const b of barra.querySelectorAll?.("[data-cid-mapa]") || []) {
        b.setAttribute("aria-pressed", String(b.dataset.cidMapa === modoMapa));
      }
      for (const b of barra.querySelectorAll?.("[data-cid-tema]") || []) {
        b.setAttribute("aria-pressed", String(b.dataset.cidTema === temaIso));
      }
    }
    const selTema = $c("tema-sel");
    if (selTema && "value" in selTema) selTema.value = temaIso;
    if (temasEl) temasEl.hidden = !emIso;
    if (camEl) camEl.hidden = !emIso;
    if (vista.classList?.toggle) vista.classList.toggle("cid-vista-iso", emIso && !!window.DistritoIso);
    if (emIso && window.DistritoIso) {
      vista.setAttribute("role", "application");
      vista.setAttribute("tabindex", "0");
      vista.setAttribute("aria-label", "Mapa interativo do distrito em vista isométrica. Arraste ou use setas para mover, mais e menos para zoom, zero para ver tudo.");
    } else if (interior) {
      vista.setAttribute("role", "img");
      vista.removeAttribute("tabindex");
      vista.setAttribute("aria-label", "Interior da sala do projeto");
      silenciarAudio(); cancelarFollowIso(false); esconderTooltip();
    } else {
      vista.setAttribute("role", "img");
      vista.removeAttribute("tabindex");
      vista.setAttribute("aria-label", "Avenida clássica do distrito");
      silenciarAudio(); cancelarFollowIso(false); esconderTooltip();
    }
    atualizarBotaoSeguir();
  }
  function pedirQuadro() {
    precisaQuadro = true;
    anterior = -100;
  }
  function definirVista(nova) {
    if (!VISTAS_OK.includes(nova)) return;
    modoMapa = nova;
    gravarPref(CHAVE_VISTA, nova);
    cancelarFollowIso(false);
    if (nova !== "iso") {
      silenciarAudio();
      esconderTooltip();
    }
    if (nova === "iso" && window.DistritoIso) {
      camIso = window.DistritoIso.criarCamera();
    }
    dimensionar();
    atualizarBarraMapa();
    pedirQuadro();
  }
  function definirTema(novo) {
    if (!TEMAS_OK.includes(novo)) return;
    temaIso = novo;
    gravarPref(CHAVE_TEMA, novo);
    cancelarFollowIso(false);
    interacaoIso = null;
    semaforoOverrideIso = null;
    if (window.DistritoIso?.modoHDAtivo?.() && camIso) {
      camIso.fitted = false;
    }
    if (typeof window !== "undefined" && window.DistritoAudio?.definirTema) {
      window.DistritoAudio.definirTema(novo);
    }
    atualizarBarraMapa();
    pedirQuadro();
  }
  function nivelRuaCamIso() {
    if (!window.DistritoIso || !camIso || !isoLarg || !isoAlt) return;
    cancelarFollowIso(false);
    if (window.DistritoIso.enquadrarNivelRua) {
      window.DistritoIso.enquadrarNivelRua(camIso, temaIso, isoLarg, isoAlt);
    }
    pedirQuadro();
  }
  function resetarCamIso() {
    if (!window.DistritoIso || !camIso || !isoLarg || !isoAlt) return;
    cancelarFollowIso(false);
    if (window.DistritoIso.modoHDAtivo?.() && window.DistritoIso.obterBoundsHD) {
      window.DistritoIso.resetarCamera(camIso, window.DistritoIso.obterBoundsHD(), isoLarg, isoAlt);
    } else {
      const p = predios.find(x => x.id === replay?.evento.projeto) || projeto();
      const layout = window.DistritoIso.calcularLayout(prediosIso(p?.id), { atual: p?.id, tema: temaIso });
      window.DistritoIso.resetarCamera(camIso, layout.bounds, isoLarg, isoAlt);
    }
    pedirQuadro();
  }
  function zoomCamIso(fator, cx, cy) {
    if (!window.DistritoIso || !camIso) return;
    cancelarFollowIso(false);
    window.DistritoIso.aplicarZoom(camIso, fator, cx, cy, isoLarg, isoAlt);
    pedirQuadro();
  }
  function dimensionar() {
    if (!dlg.open) return;
    const w = vista.clientWidth;
    const emIso = usarIso();
    ultimoUsoIso = emIso;
    porPagina = w < 560 ? 2 : w < 780 ? 3 : 4;
    if (emIso) {
      const hCss = vista.clientHeight || (w < 560 ? 296 : 380);
      isoDpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
      isoLarg = Math.max(280, Math.round(w));
      isoAlt = Math.max(220, Math.round(hCss));
      vista.width = Math.round(isoLarg * isoDpr);
      vista.height = Math.round(isoAlt * isoDpr);
      if (camIso) camIso.fitted = false;
    } else {
      isoLarg = Math.max(144, Math.round(w / 2));
      isoAlt = w < 560 ? 144 : 158;
      isoDpr = 1;
      vista.width = isoLarg;
      vista.height = isoAlt;
    }
    atualizarBarraMapa();
    rua();
    pedirQuadro();
  }
  function pagina() {
    // Uma transferência coloca origem e destino na mesma rua, inclusive entre páginas.
    const r = replay?.rota || viagem?.rota;
    if (r) return predios.filter(p => [r.de, r.para].includes(p.id));
    const i = predios.findIndex(p => p.id === (replay?.evento.projeto || atual));
    const inicio = Math.floor(i / porPagina) * porPagina;
    return predios.slice(inicio, inicio + porPagina);
  }
  function rua() {
    const lista = pagina();
    $c("predios").replaceChildren(...lista.map(p => {
      const b = botao(p.nome, () => escolher(p.id), "cid-predio");
      b.title = p.nome;
      if (p.bloqueios) b.prepend(elem("span", "", "! " + p.bloqueios + " "));
      if (p.id === (replay?.evento.projeto || atual)) b.setAttribute("aria-current", "true");
      return b;
    }));
    for (const id of ["antes", "depois"]) $c(id).disabled = predios.length <= porPagina || !!replay || !!viagem;
  }
  function paginar(passo) {
    const total = Math.ceil(predios.length / porPagina), i = Math.floor(predios.indexOf(projeto()) / porPagina);
    escolher(predios[((i + passo + total) % total) * porPagina].id);
  }
  async function salvar(op) {
    if (!dlg.open || !permitida() || identidade !== contexto().visita || enviando) return false;
    const origem = sync, visita = identidade;
    try {
      if (sync) {
        enviando = op; statusPlano();
        await sync.salvar(op);
        if (!dlg.open || origem !== sync || visita !== identidade) return false;
      } else plano = M.mudar(plano, op);
    } catch (erro) {
      if (dlg.open && visita === identidade) {
        avisar(erroSync || erro.message);
        $c("aviso").scrollIntoView({ block: "nearest" });
      }
      return false;
    } finally {
      if (enviando === op) { enviando = null; if (dlg.open) statusPlano(); }
    }
    if (["programar", "cancelar", "importar", "vincular_pr"].includes(op.acao)) {
      cancelar();
      avisar(({ programar: "Envio autorizado. Acompanhe a missão abaixo.", cancelar: "Envio cancelado.", importar: "Plano importado.",
        vincular_pr: op.url ? "PR vinculado. Use Verificar no GitHub para consultar." : "PR desvinculado." })[op.acao]);
      renderizar(); return true;
    }
    if (op.projeto) atual = op.projeto.id;
    selecionada = op.acao === "fachada" ? null : op.id;
    const m = missao();
    cancelar(); fontes(); replay = null; viagem = null; reunidos = null;
    equipe = new Set(m ? M.ultimo(m).presentes || M.ultimo(m).equipe : []);
    if (op.acao === "transferir") {
      viagem = { rota: M.rota(m, m.eventos.length - 1), fim: performance.now() + 8500 }; interior = false;
    }
    if (op.acao === "reunir" || op.acao === "bloquear" || (op.acao === "criar" && M.bloqueada(plano, m))) {
      interior = true; reunidos = [...equipe];
    }
    if (op.acao === "fachada") interior = false;
    if (op.acao === "entregar" || op.acao === "conferir_entrega") {
      interior = false;
      festaEntrega = { projeto: atual, inicio: performance.now() };
      window.DistritoIso?.dispararCelebracao?.(atual, ultimoTempoIso);
      corpo.scrollTop = 0;
    }
    avisar(m ? verbos[op.acao] + " · " + m.titulo : "Projeto salvo · " + projeto().nome);
    renderizar();
    if (interior || op.projeto) corpo.scrollTop = 0;
    return true;
  }
  const novoId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
  const titulos = { criar: "Nova missão", novo: "Novo projeto", editar: "Personalizar fachada", transferir: "Transferir missão" };
  function formulario(tipo) {
    cancelar(); modo = tipo; projetoDoFormulario = atual; replay = null;
    avisar("");
    const p = projeto(), nova = tipo === "criar", mover = tipo === "transferir", editar = tipo === "editar";
    $c("form").hidden = false;
    $c("form-titulo").textContent = titulos[tipo] + (nova ? " · " + nomes([...equipe]) : "");
    $c("nome-label").hidden = mover || editar;
    $c("nome-label").firstChild.textContent = nova ? "O que precisa ser entregue?" : "Nome do projeto";
    $c("texto").disabled = mover || editar; $c("texto").maxLength = nova ? 120 : 36;
    $c("personalizar").hidden = nova || mover; $c("vinculo").hidden = !nova; $c("destino").hidden = !mover;
    $c("estilo").value = editar ? p.estilo : M.estilos[predios.length % 3];
    for (const radio of $c("cores").querySelectorAll("input")) radio.checked = radio.value === (editar ? p.cor : M.cores[predios.length % 6]);
    $c("depende").append(new Option("Sem dependência", ""));
    for (const m of plano.tarefas) if (!M.entregue(m)) $c("depende").append(new Option(m.titulo, m.id));
    for (const outro of predios) if (outro.id !== atual) $c("para").append(new Option(outro.nome, outro.id));
    $c("salvar").textContent = nova ? "Criar missão" : mover ? "Transferir" : editar ? "Salvar fachada" : "Criar projeto";
    $c(mover ? "para" : editar ? "estilo" : "texto").focus();
    $c("form").scrollIntoView({ block: "nearest" });
  }
  $c("form").addEventListener("submit", ev => {
    ev.preventDefault();
    if (projetoDoFormulario !== atual || !projeto()) { cancelar(); avisar("Selecione novamente o projeto."); return; }
    const texto = $c("texto").value.trim();
    if (modo === "criar") salvar({ acao: "criar", id: novoId(), titulo: texto, equipe: [...equipe], depende: $c("depende").value, projeto: projeto() });
    else if (modo === "transferir") {
      const destino = predios.find(p => p.id === $c("para").value);
      if (destino && destino.id !== atual && missao()) salvar({ acao: "transferir", id: selecionada, projeto: destino });
      else { cancelar(); avisar("Destino indisponível. Escolha outro prédio."); }
    } else if (modo === "editar" || modo === "novo") {
      const editar = modo === "editar";
      if (!editar && predios.some(p => normalizar(p.nome) === normalizar(texto))) { avisar("Já existe um prédio com esse nome."); return; }
      salvar({ acao: "fachada", projeto: { id: editar ? atual : "local:" + novoId(), nome: editar ? projeto().nome : texto,
        estilo: $c("estilo").value, cor: $c("cores").querySelector(":checked").value } });
    }
  });
  function selecionar(m) {
    cancelar(); replay = null; reunidos = null; viagem = null;
    selecionada = selecionada === m.id ? null : m.id;
    equipe = new Set(selecionada ? M.ultimo(m).equipe : []);
    renderizar();
  }
  function linhaTempo(m) {
    const lista = elem("ol", "cid-historia");
    for (const [i, e] of m.eventos.entries()) {
      const li = elem("li");
      const hora = new Date(e.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      const destino = predios.find(p => p.id === e.projeto);
      const b = botao(verbos[e.acao] + " · " + destino.nome, () => reproduzir(m, i, false), "cid-evento");
      b.append(elem("small", "", hora + " · " + nomes(e.presentes || e.equipe)));
      if (replay?.indice === i) b.setAttribute("aria-current", "step");
      li.append(b); lista.append(li);
    }
    return lista;
  }
  function reproduzir(m, i, auto) {
    cancelar();
    const evento = m.eventos[i], rota = M.rota(m, i);
    replay = { evento, rota, indice: i, inicio: performance.now(), auto };
    viagem = null; interior = !rota;
    avisar("Replay " + (i + 1) + "/" + m.eventos.length + " · " + verbos[evento.acao] + " · " +
      predios.find(p => p.id === evento.projeto).nome + " · " + nomes(evento.presentes || evento.equipe));
    renderizar(); corpo.scrollTop = 0;
    $c("ver").focus({ preventScroll: true });
  }
  function conferirEntrega(m, situacao) {
    cancelar(); avisar("");
    const pedido = autorizacao = { rev: remoto.rev }, painel = $c("automacao");
    const voltar = botao("Cancelar", cancelar);
    const confirmar = botao("Confirmo a conclusão", () => {
      if (autorizacao === pedido && remoto.rev === pedido.rev && missao()?.id === m.id) {
        salvar({ acao: "conferir_entrega", id: m.id });
      }
    }, "botao");
    const acoes = elem("div", "cid-linha");
    acoes.append(voltar, confirmar);
    painel.replaceChildren(elem("h3", "", "Conferir entrega"), elem("strong", "", m.titulo),
      elem("p", "", situacao.orientacao),
      elem("p", "", "Esta missão não será reenviada. Uma dependente já autorizada poderá ser enviada quando for liberada."), acoes);
    painel.hidden = false;
    voltar.focus(); painel.scrollIntoView({ block: "nearest" });
  }
  async function automatizar(m) {
    cancelar(); avisar("");
    const pedido = autorizacao = { rev: remoto.rev, envio: true }, painel = $c("automacao");
    painel.hidden = false;
    const voltar = botao("Cancelar", cancelar);
    painel.replaceChildren(elem("h3", "", "Envio automático"), elem("strong", "", m.titulo),
      elem("p", "", "Consultando a ponte local…"), voltar);
    painel.scrollIntoView({ block: "nearest" });
    try {
      const alvos = await sync.listar();
      if (autorizacao !== pedido) return;
      const escolha = elem("select"), label = elem("label", "", "Agente de destino");
      label.append(escolha);
      escolha.append(new Option("Escolha o agente", ""));
      for (const [i, d] of alvos.entries()) escolha.append(new Option(d.nome + " · " + d.provedor, String(i)));
      const autorizar = botao("Autorizar envio automático", () => {
        if (autorizacao !== pedido || !sync.pode() || escolha.value === "") return;
        const { nome, provedor, vinculo } = alvos[Number(escolha.value)];
        salvar({ acao: "programar", id: m.id, nome, provedor, vinculo });
      }, "botao");
      autorizar.disabled = true;
      escolha.onchange = () => { autorizar.disabled = escolha.value === ""; };
      const acoes = elem("div", "cid-linha");
      acoes.append(autorizar, voltar);
      painel.replaceChildren(elem("h3", "", "Envio automático"), elem("strong", "", m.titulo), label,
        elem("p", "", "Assim que a missão estiver livre, a ponte enviará o título acima uma vez. Mantenha o escritório visível neste computador. O provedor pode cobrar pelo uso. A resposta ficará salva na sua conta."), acoes);
      escolha.focus(); painel.scrollIntoView({ block: "nearest" });
    } catch (erro) {
      if (autorizacao === pedido) painel.replaceChildren(elem("p", "", erro.message), voltar);
    }
  }
  function painelMissoes() {
    const lista = $c("missoes"); lista.replaceChildren();
    const todasAqui = plano.tarefas.filter(m => M.ultimo(m).projeto === atual).reverse();
    const aqui = window.FluxoCidade ? window.FluxoCidade.filtrarMissoes(todasAqui, plano, filtroMissao, M) : todasAqui;
    if (sync && !remoto) return;
    if (!aqui.length) {
      lista.append(elem("p", "cid-vazio", todasAqui.length
        ? "Nenhuma missão deste prédio corresponde ao filtro escolhido."
        : "Selecione a equipe e crie a primeira missão ou aplique um roteiro pronto."));
    }
    for (const m of aqui) {
      const e = M.ultimo(m), aberta = selecionada === m.id, fim = M.entregue(m), depende = M.pendencia(plano, m);
      const item = elem("article", "cid-missao");
      const ir = botao(m.titulo, () => selecionar(m), "cid-tarefa");
      ir.setAttribute("aria-expanded", String(aberta)); ir.dataset.foco = m.id;
      const x = remoto && Object.hasOwn(remoto.fila, m.id) ? remoto.fila[m.id] : null;
      const situacao = M.andamento(plano, m, x);
      ir.append(elem("small", fim ? "cid-ok" : situacao.alerta ? "cid-alerta" : "",
        situacao.rotulo + (x && !e.equipe.length ? "" : " · " + nomes(e.equipe))));
      if (x) ir.append(elem("small", "", x.provedor + " · " + x.nome));
      if (!fim && !erroSync && x?.estado !== "enviando") {
        ir.draggable = true; ir.title = "Arraste até um agente para incluí-lo nesta missão";
        ir.ondragstart = ev => { arrastada = m.id; ev.dataTransfer.setData("application/x-firmopolis", m.id); };
        ir.ondragend = () => { arrastada = null; };
      }
      item.append(ir); lista.append(item);
      if (depende) {
        const ver = botao("Aguarda → " + depende.titulo, () => {
          const p = M.ultimo(depende).projeto;
          if (p !== atual) escolher(p);
          selecionar(depende);
        }, "cid-link");
        item.append(ver);
      }
      if (!aberta) continue;
      const acoes = elem("div", "cid-linha");
      if (x?.resposta) item.append(elem("p", "cid-resposta", x.resposta));
      if (situacao.orientacao) item.append(elem("p", "cid-nota", situacao.orientacao));
      if (!fim && !erroSync && x?.estado !== "enviando") {
        if (x?.estado === "agendada") {
          item.append(elem("p", "cid-nota", M.bloqueada(plano, m) ? "Aguardando liberação da missão." :
            "Aguardando o escritório visível no computador autorizado. Se a ponte reiniciou, cancele e autorize de novo."));
          acoes.append(botao("Cancelar envio", () => salvar({ acao: "cancelar", id: m.id })));
        } else if (remoto?.executar && (!x || CidadeSync.falhas.includes(x.estado))) {
          if (sync.pode()) acoes.append(botao("Automatizar", () => automatizar(m), "botao"));
          else item.append(elem("p", "cid-nota", "Para automatizar, conecte a ponte local no computador."));
        }
        const pessoas = botao("Salvar equipe", () => salvar({ acao: "equipe", id: m.id, equipe: [...equipe] }), "botao");
        pessoas.disabled = JSON.stringify([...equipe]) === JSON.stringify(e.equipe);
        const bloquear = botao(e.bloqueada ? "Desbloquear" : "Bloquear", () => salvar({ acao: e.bloqueada ? "liberar" : "bloquear", id: m.id }));
        const transferir = botao("Transferir", () => formulario("transferir"));
        transferir.disabled = predios.length < 2;
        acoes.append(pessoas, bloquear, transferir);
        if (!x) {
          const entregar = botao("Entregar", () => salvar({ acao: "entregar", id: m.id }));
          entregar.disabled = M.bloqueada(plano, m);
          acoes.append(entregar);
        } else if (situacao.podeConferir) acoes.append(botao("Conferir entrega", () => conferirEntrega(m, situacao)));
      }
      acoes.append(botao("Replay", () => reproduzir(m, 0, !menosMovimento.matches)));
      item.append(acoes, linhaTempo(m));
    }
  }
  function soltar(ev, id) {
    ev.preventDefault(); ev.currentTarget.classList.remove("cid-alvo");
    const m = plano.tarefas.find(t => t.id === arrastada);
    arrastada = null;
    if (!m || ev.dataTransfer.getData("application/x-firmopolis") !== m.id || M.ultimo(m).projeto !== atual) return;
    const ids = M.ultimo(m).equipe;
    if (!ids.includes(id)) salvar({ acao: "equipe", id: m.id, equipe: [...ids, id] });
  }
  function painelEquipe() {
    const lista = $c("agentes"), p = projeto();
    lista.replaceChildren();
    const ordem = a => (p.equipe.has(a.id) ? 0 : 2) + (a.situacao === "esp" ? 0 : 1);
    for (const a of [...agentes.values()].sort((a, b) => ordem(a) - ordem(b))) {
      const linha = elem("div", "cid-agente"), label = elem("label"), marcar = elem("input");
      marcar.type = "checkbox"; marcar.checked = equipe.has(a.id); marcar.dataset.foco = "equipe:" + a.id;
      marcar.setAttribute("aria-label", "Selecionar " + a.nome);
      marcar.onchange = () => {
        if (marcar.checked) equipe.add(a.id); else equipe.delete(a.id);
        if (modo === "criar") $c("form-titulo").textContent = titulos.criar + " · " + nomes([...equipe]);
        painelMissoes(); atualizarEquipe();
      };
      label.append(marcar, a.terminal ? miniTerminal(a.terminal, a.situacao === "esp") : mini(a.ap));
      const ir = botao(a.nome, () => { fechar(); a.abrir(); }, "cid-ficha");
      ir.dataset.foco = "ficha:" + a.id; ir.title = "Abrir ficha no escritório";
      const detalhe = [a.estado, a.tarefa].filter(Boolean).join(" · ");
      ir.append(elem("small", a.situacao === "esp" ? "cid-alerta" : "", detalhe));
      linha.append(label, ir);
      if (a.tarefa && ["esp", "trab"].includes(a.situacao)) {
        const planejar = botao("Planejar", () => {
          equipe = new Set([a.id]); selecionada = null;
          renderizar(); formulario("criar");
          $c("texto").value = a.tarefa.slice(0, 120);
          avisar("Revise o título antes de salvar uma cópia no seu plano.");
        });
        planejar.disabled = !!erroSync || (!!sync && !remoto);
        planejar.setAttribute("aria-label", "Planejar tarefa de " + a.nome);
        linha.append(planejar);
      }
      linha.ondragover = ev => { if (arrastada) { ev.preventDefault(); linha.classList.add("cid-alvo"); } };
      linha.ondragleave = () => linha.classList.remove("cid-alvo");
      linha.ondrop = ev => soltar(ev, a.id);
      lista.append(linha);
    }
    if (!agentes.size) lista.append(elem("p", "cid-vazio", "Nenhum agente disponível neste andar."));
    atualizarEquipe();
  }
  function atualizarEquipe() {
    $c("limpar").hidden = !equipe.size;
    $c("reunir").disabled = !equipe.size || !!erroSync || (!!sync && !remoto);
    $c("reunir").textContent = equipe.size ? "Reunir na sala (" + equipe.size + ")" : "Reunir na sala";
    const semLeitura = falhou || !Brincar.demo && (estadoDaLeitura() !== "pronto" || ["pausa", "falha"].includes(estado.conexao));
    $c("fonte").textContent = semLeitura ? "Última leitura disponível. Confira a conexão." :
      "Selecione pelos retratos ou arraste uma missão. Toque no nome para abrir a ficha.";
  }
  function abrirRoteiro() {
    if (!window.FluxoCidade || (sync && (!remoto || erroSync || enviando))) return;
    cancelar(); modo = "roteiro"; projetoDoFormulario = atual; replay = null; avisar("");
    const painel = $c("roteiro");
    if (!painel) return;
    const assunto = elem("input");
    assunto.type = "text"; assunto.maxLength = 60; assunto.placeholder = "Ex.: Checkout, App v4, API de pagamentos (opcional)";
    assunto.setAttribute("aria-label", "Tema ou prefixo do roteiro");
    const lblAssunto = elem("label", "", "Tema das missões (opcional)");
    lblAssunto.append(assunto);
    const opcoes = elem("div", "cid-roteiro-opcoes");
    const passos = elem("ol", "cid-roteiro-passos");
    let portoes = [];
    function resetarPortoes() {
      const r = window.FluxoCidade.ROTEIROS.find(x => x.id === roteiroEscolhido);
      portoes = (r?.etapas || []).map((_, i) => Boolean(r?.detalhes?.[i]?.portao));
    }
    resetarPortoes();
    function desenharPassos() {
      const lista = window.FluxoCidade.expandirRoteiroDetalhado(roteiroEscolhido, assunto.value, portoes);
      passos.replaceChildren(...lista.map((etapa, idx) => {
        const li = elem("li", "cid-roteiro-etapa");
        const txt = elem("span", "", `${etapa.titulo} · ${etapa.papel}` + (idx ? ` (depende da ${idx}ª)` : ""));
        const lbl = elem("label", "cid-portao-toggle");
        const chk = elem("input");
        chk.type = "checkbox"; chk.checked = etapa.portao;
        chk.addEventListener("change", () => { portoes[idx] = chk.checked; desenharPassos(); });
        lbl.append(chk, "Portão humano");
        li.append(txt, lbl);
        return li;
      }));
    }
    for (const r of window.FluxoCidade.ROTEIROS) {
      const card = elem("button", "cid-roteiro-card");
      card.type = "button";
      card.setAttribute("aria-pressed", String(r.id === roteiroEscolhido));
      card.append(elem("strong", "", r.nome), elem("small", "", r.descricao));
      card.addEventListener("click", () => {
        roteiroEscolhido = r.id;
        resetarPortoes();
        for (const c of opcoes.querySelectorAll(".cid-roteiro-card")) c.setAttribute("aria-pressed", "false");
        card.setAttribute("aria-pressed", "true");
        desenharPassos();
      });
      opcoes.append(card);
    }
    assunto.addEventListener("input", desenharPassos);
    desenharPassos();
    const criarBt = botao("Criar cadeia de missões", async () => {
      const p = projeto(), visita = identidade;
      if (!p || !visita) return;
      criarBt.disabled = true;
      const etapas = window.FluxoCidade.expandirRoteiroDetalhado(roteiroEscolhido, assunto.value, portoes);
      const eq = [...equipe];
      let anteriorId = "";
      let criadas = 0;
      try {
        for (const etapa of etapas) {
          if (!dlg.open || visita !== identidade || !plano || !projeto()) break;
          const id = novoId();
          const ok = await salvar({ acao: "criar", id, titulo: etapa.titulo, equipe: eq, depende: anteriorId, projeto: p });
          if (!ok) break;
          if (etapa.portao && dlg.open && visita === identidade && plano && projeto()) {
            await salvar({ acao: "bloquear", id });
          }
          anteriorId = id;
          criadas++;
        }
        if (criadas && dlg.open && visita === identidade && plano && projeto()) {
          visao = "fluxo";
          avisar(`Esteira criada · ${criadas} missões encadeadas em ${p.nome}.`);
          renderizar();
        }
      } finally {
        criarBt.disabled = false;
      }
    }, "botao");
    const voltar = botao("Cancelar", cancelar);
    const acoes = elem("div", "cid-linha");
    acoes.append(criarBt, voltar);
    painel.replaceChildren(
      elem("h3", "", "Esteira de missões com portões humanos"),
      elem("p", "", "Cria uma sequência com dependências automáticas. Etapas com Portão humano nascem bloqueadas para revisão explícita antes de liberar o restante."),
      opcoes, lblAssunto, passos, acoes
    );
    painel.hidden = false;
    assunto.focus();
    painel.scrollIntoView({ block: "nearest" });
  }
  function painelFluxo() {
    const area = $c("fluxo");
    if (!area || !window.FluxoCidade) return;
    area.hidden = visao !== "fluxo" || !!replay;
    if (area.hidden) return;
    const p = projeto();
    const dados = window.FluxoCidade.analisarFluxo(plano, remoto?.fila, p?.id, M);
    const cadeia = selecionada ? dados.cadeiaDe(selecionada) : new Set();
    const resumoTopo = elem("div", "cid-fluxo-resumo");
    const metricas = elem("div", "cid-fluxo-metricas");
    const stat = (rot, val) => {
      const s = elem("span", "cid-fluxo-stat");
      s.append(rot + ": ", elem("strong", "", String(val)));
      return s;
    };
    metricas.append(
      stat("Total", dados.totais.total),
      stat("Bloqueadas", dados.totais.bloqueadas),
      stat("Prontas", dados.totais.prontas),
      stat("Entregues", dados.totais.entregues),
      stat("Caminho crítico", dados.totais.cadeiaCritica >= 2 ? dados.totais.cadeiaCritica + " etapas" : "sem cadeia")
    );
    const btRoteiro = botao("+ Roteiro encadeado", abrirRoteiro, "botao");
    resumoTopo.append(metricas, btRoteiro);
    const grade = elem("div", "cid-fluxo-grade");
    const defs = [
      ["bloqueadas", "Bloqueadas"],
      ["prontas", "Em andamento"],
      ["conferir", "Para conferir"],
      ["entregues", "Entregues"],
    ];
    for (const [chaveCol, tituloCol] of defs) {
      const itens = dados.colunas[chaveCol];
      const col = elem("section", "cid-fluxo-col");
      const h = elem("h4", "", tituloCol);
      h.append(elem("span", "", String(itens.length)));
      col.append(h);
      if (!itens.length) {
        col.append(elem("p", "", "Nenhuma missão."));
      } else {
        for (const no of itens) {
          const bt = elem("button", "cid-no");
          bt.type = "button";
          bt.dataset.estado = no.estado;
          if (no.critico) bt.dataset.critico = "true";
          if (cadeia.has(no.id)) bt.dataset.cadeia = "true";
          bt.setAttribute("aria-pressed", String(selecionada === no.id));
          bt.append(elem("strong", "", no.titulo));
          if (no.portaoHumano) bt.append(elem("span", "cid-no-portao", "Portão humano"));
          bt.append(elem("small", "", [no.situacao.rotulo, nomes(no.equipe)].filter(Boolean).join(" · ")));
          if (no.dependeTitulo) bt.append(elem("span", "cid-no-elo", "↳ Depende de: " + no.dependeTitulo));
          if (no.desbloqueia) bt.append(elem("span", "cid-no-elo", `⇢ Desbloqueia ${no.desbloqueia} ${no.desbloqueia === 1 ? "missão" : "missões"}`));
          bt.addEventListener("click", () => {
            selecionada = no.id;
            equipe = new Set(no.equipe);
            visao = "lista";
            renderizar();
          });
          col.append(bt);
        }
      }
      grade.append(col);
    }
    area.replaceChildren(resumoTopo, grade);
  }
  function atualizarControlesVisao() {
    const barra = $c("controles");
    if (!barra) return;
    barra.hidden = !!replay;
    for (const b of barra.querySelectorAll("[data-cid-visao]")) {
      b.setAttribute("aria-pressed", String(b.dataset.cidVisao === visao));
    }
    for (const b of barra.querySelectorAll("[data-cid-filtro]")) {
      b.setAttribute("aria-pressed", String(b.dataset.cidFiltro === filtroMissao));
      b.hidden = visao !== "lista";
    }
  }
  function renderizar() {
    const p = projeto(), foco = document.activeElement?.dataset.foco;
    if (dlg.open && usarIso() !== ultimoUsoIso) dimensionar();
    rua();
    atualizarBarraMapa();
    pedirQuadro();
    $c("mapa").hidden = !p.sala || !!replay;
    const paineis = dlg.querySelector(".cid-paineis");
    $c("editar").hidden = $c("novo").hidden = !!replay;
    if (paineis) paineis.hidden = !!replay || visao === "fluxo";
    $c("filme").hidden = !replay;
    $c("filme").replaceChildren();
    atualizarControlesVisao();
    atualizarFarol(replay ? null : p);
    const gargalos = $c("gargalos");
    if (gargalos) {
      gargalos.hidden = !!replay || Boolean(Brincar.demo || config.demo);
      desenharGargalos();
    }
    if (replay) {
      const m = missao();
      $c("ver").textContent = "Sair do replay";
      $c("nome").textContent = predios.find(q => q.id === replay.evento.projeto).nome;
      $c("contagem").textContent = m.titulo;
      $c("filme").append(linhaTempo(m));
      if ($c("fluxo")) $c("fluxo").hidden = true;
      return;
    }
    $c("ver").textContent = interior ? "Voltar à rua" : "Entrar na sala";
    $c("nome").textContent = p.nome;
    $c("contagem").textContent = [quantidade(p.trabalhos || 0, "tarefa"), quantidade(p.ativas, "missão", "missões"), quantidade(p.entregas, "entrega"),
      quantidade(p.bloqueios, "pendência")].join(" · ");
    statusPlano();
    conexoesAtuais = window.FluxoCidade && plano ? window.FluxoCidade.analisarFluxo(plano, remoto?.fila, null, M).conexoes : [];
    painelMissoes(); painelEquipe(); painelFluxo();
    if (foco) [...dlg.querySelectorAll("[data-foco]")].find(el => el.dataset.foco === foco)?.focus({ preventScroll: true });
  }
  function reunir() {
    const m = missao();
    if (m && !M.entregue(m)) salvar({ acao: "reunir", id: m.id, equipe: [...equipe] });
    else {
      reunidos = [...equipe]; interior = true; replay = null; viagem = null;
      avisar("Reunião local · " + nomes(reunidos)); renderizar(); corpo.scrollTop = 0;
    }
  }
  // Dois jatos de papel picado saem da cobertura, em coordenadas do próprio distrito.
  function celebrar(t, id) {
    if (!festaEntrega) return;
    const f = Math.floor((t - festaEntrega.inicio) / 80);
    if (menosMovimento.matches || id !== festaEntrega.projeto || f > 23) { festaEntrega = null; return; }
    const a = areas.find(area => area.id === id);
    if (!a || f < 0) return;
    const cores = ["#ffdf82", "#96f7dd", "#ff9585", "#c0adff"];
    ctxCidade.save();
    for (let i = 0; i < 32; i++) {
      const k = f - (i % 4);
      if (k < 0) continue;
      const lado = i % 2 ? -1 : 1;
      const x = a.x + a.w / 2 + lado * (a.w * 0.28 + k * ((i % 7) - 2) * 0.5);
      const y = a.y + 10 - k * (2 + (i % 5) * 0.7) + 0.24 * k * k;
      if (y > a.y + a.h) continue;
      ctxCidade.fillStyle = cores[(i + Math.floor(k / 4)) % cores.length];
      ctxCidade.fillRect(Math.round(x), Math.round(y), k % 3 ? 2 : 1, 2);
    }
    ctxCidade.restore();
  }
  let anterior = -100;
  function animar(t) {
    if (!dlg.open) return;
    if (!permitida()) { fechar(); return; }
    quadroId = requestAnimationFrame(animar);
    const emIso = usarIso();
    const reduz = prefereMenosMovimento();
    if (emIso) {
      if (reduz && !precisaQuadro && t - ultimoReduzido < 1000) return;
      ultimoReduzido = t;
      precisaQuadro = false;
    } else {
      if (t && t - anterior < 80) return;
      anterior = t;
    }
    if (dadosGargalos && Date.now() > dadosGargalos.ate) atualizarGargalos(null);
    if (viagem && t >= viagem.fim) { viagem = null; rua(); }
    if (replay?.auto && t - replay.inicio > (replay.rota ? 5700 : 2200)) {
      const m = missao();
      if (replay.indice + 1 < m.eventos.length) reproduzir(m, replay.indice + 1, true);
      else replay.auto = false;
    }
    const ceu = Ceu.agora(), clima = Clima.tipo(), r = replay?.rota || viagem?.rota;
    ultimoClimaIso = clima || "limpo";
    const tempo = reduz ? 0 : r ? Math.max(0, Math.min(5680, t - (replay?.inicio ?? (viagem.fim - 8500)))) : t;
    ultimoTempoIso = tempo;
    textoSe($c("tempo"), ceu.hora + " · " + (Clima.texto(true) || ceu.periodo));
    const p = predios.find(p => p.id === replay?.evento.projeto) || projeto();
    if (interior) {
      if (typeof ctxCidade.setTransform === "function") ctxCidade.setTransform(1, 0, 0, 1, 0, 0);
      const ids = replay?.evento.presentes || replay?.evento.equipe || reunidos || [...p.equipe];
      const pessoas = ids.map(id => agentes.get(id)).filter(Boolean);
      areas = SalaProjeto.desenhar(ctxCidade, vista.width, vista.height, p, pessoas, ceu, tempo, replay?.evento, !!reunidos);
    } else if (emIso) {
      if (!camIso) camIso = window.DistritoIso.criarCamera();
      if (followIso.ativo && areas?.atores) {
        const achou = window.DistritoIso.atualizarFollow(camIso, followIso, areas.atores, reduz ? 1 : 0.14);
        if (!achou) cancelarFollowIso(false);
      }
      if (interacaoIso && tempo >= interacaoIso.fim) interacaoIso = null;
      if (semaforoOverrideIso && tempo >= semaforoOverrideIso.ate) semaforoOverrideIso = null;
      const lw = isoLarg || vista.width, lh = isoAlt || vista.height;
      if (typeof ctxCidade.setTransform === "function") ctxCidade.setTransform(isoDpr, 0, 0, isoDpr, 0, 0);
      areas = window.DistritoIso.desenhar(
        ctxCidade, lw, lh,
        { predios: prediosIso(p.id), ceu, clima, atual: p.id, rotas: r ? [r] : [], conexoes: conexoesAtuais },
        tempo,
        { tema: temaIso, camera: camIso, reducedMotion: reduz, interacaoAtiva: interacaoIso, semaforoOverride: semaforoOverrideIso }
      );
      if (typeof window !== "undefined" && window.DistritoAudio?.atualizarAmbiente) {
        window.DistritoAudio.atualizarAmbiente({ clima: ultimoClimaIso, proximidadeLago: calcularProximidadeLago() });
      }
      celebrar(t, p.id);
    } else {
      if (typeof ctxCidade.setTransform === "function") ctxCidade.setTransform(1, 0, 0, 1, 0, 0);
      areas = Distrito.desenhar(ctxCidade, vista.width, vista.height,
        { predios: pagina(), ceu, clima, atual: p.id, rotas: r ? [r] : [], conexoes: conexoesAtuais }, tempo);
      celebrar(t, p.id);
    }
  }
  function coordsCanvas(ev) {
    const ret = vista.getBoundingClientRect();
    const lw = usarIso() ? (isoLarg || ret.width) : vista.width;
    const lh = usarIso() ? (isoAlt || ret.height) : vista.height;
    return {
      x: (ev.clientX - ret.left) * lw / (ret.width || 1),
      y: (ev.clientY - ret.top) * lh / (ret.height || 1),
    };
  }
  vista.addEventListener("pointerdown", ev => {
    if (!usarIso()) return;
    ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try { vista.setPointerCapture?.(ev.pointerId); } catch { /* noop */ }
    if (ponteirosAtivos.size === 1) {
      suprimirClique = false;
      arraste = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, lx: ev.clientX, ly: ev.clientY, moveu: false };
      pinchInicial = null;
    } else if (ponteirosAtivos.size === 2) {
      const [a, b] = [...ponteirosAtivos.values()];
      pinchInicial = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1 };
      arraste = null;
      suprimirClique = true;
    }
  });
  vista.addEventListener("pointermove", ev => {
    if (!usarIso()) return;
    if (!ponteirosAtivos.has(ev.pointerId)) {
      if (ev.pointerType === "mouse" || !ev.pointerType) {
        const { x, y } = coordsCanvas(ev);
        const hit = window.DistritoIso.hitTest(areas, x, y);
        if (hit) {
          if (tipAlvoId !== hit.id) { tipFechadoManual = false; mostrarTooltip(hit.id); }
        } else if (!tipFechadoManual && tipAlvoId && tipAlvoId !== atual) {
          esconderTooltip();
        }
      }
      return;
    }
    ponteirosAtivos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (ponteirosAtivos.size === 2 && pinchInicial && camIso) {
      const [a, b] = [...ponteirosAtivos.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const fator = dist / pinchInicial.dist;
      pinchInicial.dist = dist;
      const ret = vista.getBoundingClientRect();
      const cx = (((a.x + b.x) * 0.5) - ret.left) * (isoLarg || ret.width) / (ret.width || 1);
      const cy = (((a.y + b.y) * 0.5) - ret.top) * (isoAlt || ret.height) / (ret.height || 1);
      zoomCamIso(fator, cx, cy);
      return;
    }
    if (arraste && arraste.id === ev.pointerId && camIso) {
      const dx = ev.clientX - arraste.lx, dy = ev.clientY - arraste.ly;
      if (!arraste.moveu && Math.hypot(ev.clientX - arraste.sx, ev.clientY - arraste.sy) > 6) {
        arraste.moveu = true;
        suprimirClique = true;
        cancelarFollowIso(false);
        vista.classList?.add("cid-arrastando");
      }
      if (arraste.moveu) {
        arraste.lx = ev.clientX; arraste.ly = ev.clientY;
        window.DistritoIso.moverCamera(camIso, dx, dy);
        pedirQuadro();
      }
    }
  });
  function soltarPonteiro(ev) {
    ponteirosAtivos.delete(ev.pointerId);
    if (arraste?.id === ev.pointerId) arraste = null;
    if (ponteirosAtivos.size < 2) pinchInicial = null;
    if (ponteirosAtivos.size === 0) vista.classList?.remove("cid-arrastando");
  }
  vista.addEventListener("pointerup", soltarPonteiro);
  vista.addEventListener("pointercancel", soltarPonteiro);
  vista.addEventListener("wheel", ev => {
    if (!usarIso() || !camIso) return;
    ev.preventDefault();
    const { x, y } = coordsCanvas(ev);
    const fator = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomCamIso(fator, x, y);
  }, { passive: false });
  vista.addEventListener("keydown", ev => {
    if (!usarIso() || !camIso) return;
    const passo = 36;
    if (ev.key === "Escape" && followIso.ativo) { ev.preventDefault(); ev.stopPropagation(); cancelarFollowIso(true); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); cancelarFollowIso(false); window.DistritoIso.moverCamera(camIso, passo, 0); pedirQuadro(); }
    else if (ev.key === "ArrowRight") { ev.preventDefault(); cancelarFollowIso(false); window.DistritoIso.moverCamera(camIso, -passo, 0); pedirQuadro(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); cancelarFollowIso(false); window.DistritoIso.moverCamera(camIso, 0, passo); pedirQuadro(); }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); cancelarFollowIso(false); window.DistritoIso.moverCamera(camIso, 0, -passo); pedirQuadro(); }
    else if (ev.key === "+" || ev.key === "=") { ev.preventDefault(); zoomCamIso(1.18); }
    else if (ev.key === "-" || ev.key === "_") { ev.preventDefault(); zoomCamIso(1 / 1.18); }
    else if (ev.key === "0" || ev.key === "Home") { ev.preventDefault(); resetarCamIso(); }
  });
  vista.addEventListener("click", ev => {
    if (suprimirClique) { suprimirClique = false; return; }
    const { x, y } = coordsCanvas(ev);
    if (usarIso()) {
      // Prioridade 1: prédio de projeto (polígono exato — evita bbox diagonal engolir cruzamentos/landmarks)
      const alvo = window.DistritoIso.hitTest(areas, x, y, true);
      if (alvo) {
        tipFechadoManual = false;
        escolher(alvo.id);
        mostrarTooltip(alvo.id);
        return;
      }
      // Prioridade 2: landmark clicável
      const lm = window.DistritoIso.hitTestInteracao?.(areas?.landmarks, x, y);
      if (lm) {
        const res = window.DistritoIso.dispararInteracao?.(lm, ultimoTempoIso);
        if (res) {
          interacaoIso = res;
          if (res.id === "shibuya-scramble") {
            semaforoOverrideIso = { fase: "pedestres", inicio: res.inicio, ate: res.fim, duracao: res.duracao };
          }
          window.DistritoAudio?.tocarEfeito?.(res.som);
          mostrarToast(res.texto);
          pedirQuadro();
        }
        return;
      }
      // Prioridade 3: cidadão/agente ou van -> ativa Follow Camera
      const ator = window.DistritoIso.hitTestInteracao?.(areas?.atores, x, y);
      if (ator) {
        iniciarFollowAlvo(ator);
        return;
      }
      // Prioridade 4: fallback por bounding box de prédio caso nada mais tenha sido atingido
      const alvoFallback = window.DistritoIso.hitTest(areas, x, y);
      if (alvoFallback) {
        tipFechadoManual = false;
        escolher(alvoFallback.id);
        mostrarTooltip(alvoFallback.id);
      }
      return;
    }
    const alvo = areas.find(a => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h);
    if (!alvo) return;
    if (!interior) escolher(alvo.id);
    else if (!replay && agentes.has(alvo.id)) {
      const id = alvo.id;
      if (equipe.has(id)) equipe.delete(id); else equipe.add(id);
      renderizar(); avisar("Seleção · " + nomes([...equipe]));
    }
  });
  for (const [i, cor] of M.cores.entries()) {
    const label = document.createElement("label"), radio = document.createElement("input");
    radio.type = "radio"; radio.name = "fachada"; radio.value = cor;
    radio.setAttribute("aria-label", ["Coral", "Azul", "Verde", "Ouro", "Violeta", "Rosa"][i]);
    radio.style.backgroundColor = cor; label.append(radio); $c("cores").append(label);
  }
  abrirBotao.onclick = () => abrir();
  $c("fechar").onclick = fechar;
  $c("antes").onclick = () => paginar(-1); $c("depois").onclick = () => paginar(1);
  $c("mapa").onclick = () => { const s = projeto().sala; fechar(); if (s) visitarSala(s); };
  $c("ver").onclick = alternarSala;
  $c("limpar").onclick = () => {
    equipe.clear(); renderizar();
    if (modo === "criar") $c("form-titulo").textContent = titulos.criar + " · Sem equipe";
  };
  $c("novo").onclick = () => formulario("novo"); $c("editar").onclick = () => formulario("editar");
  $c("criar").onclick = () => formulario("criar"); $c("reunir").onclick = reunir; $c("cancelar").onclick = cancelar;
  if ($c("mapa-barra")) {
    for (const b of $c("mapa-barra").querySelectorAll?.("[data-cid-mapa]") || []) {
      b.addEventListener("click", () => definirVista(b.dataset.cidMapa));
    }
    for (const b of $c("mapa-barra").querySelectorAll?.("[data-cid-tema]") || []) {
      b.addEventListener("click", () => definirTema(b.dataset.cidTema));
    }
  }
  const selTemaEl = $c("tema-sel");
  if (selTemaEl) selTemaEl.addEventListener("change", () => definirTema(selTemaEl.value));
  if ($c("iso-mais")) $c("iso-mais").addEventListener("click", () => zoomCamIso(1.2));
  if ($c("iso-menos")) $c("iso-menos").addEventListener("click", () => zoomCamIso(1 / 1.2));
  if ($c("iso-rua")) $c("iso-rua").addEventListener("click", nivelRuaCamIso);
  if ($c("iso-reset")) $c("iso-reset").addEventListener("click", resetarCamIso);
  if ($c("iso-seguir")) $c("iso-seguir").addEventListener("click", alternarFollowIso);
  if ($c("iso-audio")) $c("iso-audio").addEventListener("click", alternarAudioIso);
  if ($c("iso-postal")) $c("iso-postal").addEventListener("click", baixarPostalIso);
  if ($c("tip-entrar")) $c("tip-entrar").addEventListener("click", () => {
    if (tipAlvoId && tipAlvoId !== atual) escolher(tipAlvoId);
    alternarSala();
  });
  if ($c("tip-fechar")) $c("tip-fechar").addEventListener("click", () => { tipFechadoManual = true; esconderTooltip(); });
  if ($c("bt-roteiro")) $c("bt-roteiro").onclick = abrirRoteiro;
  if ($c("controles")) {
    for (const b of $c("controles").querySelectorAll?.("[data-cid-visao]") || []) {
      b.addEventListener("click", () => { visao = b.dataset.cidVisao; renderizar(); });
    }
    for (const b of $c("controles").querySelectorAll?.("[data-cid-filtro]") || []) {
      b.addEventListener("click", () => { filtroMissao = b.dataset.cidFiltro; renderizar(); });
    }
  }
  dlg.addEventListener("keydown", ev => {
    if (ev.altKey && ev.shiftKey && ev.code === "KeyP" && !ev.ctrlKey && !ev.metaKey) return;
    ev.stopPropagation();
    if (!dlg.open || !usarIso() || interior) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ehCampoEditavel(ev.target) || ehCampoEditavel(document.activeElement)) return;
    const k = String(ev.key || "").toLowerCase();
    const idxTema = ["1", "2", "3", "4", "5", "6"].indexOf(k);
    if (idxTema >= 0) { ev.preventDefault(); definirTema(TEMAS_OK[idxTema]); }
    else if (k === "f") { ev.preventDefault(); alternarFollowIso(); }
    else if (k === "m") { ev.preventDefault(); alternarAudioIso(); }
    else if (k === "n") { ev.preventDefault(); nivelRuaCamIso(); }
    else if (k === "r") { ev.preventDefault(); resetarCamIso(); }
    else if (k === "p") { ev.preventDefault(); baixarPostalIso(); }
    else if (ev.key === "Escape") {
      const tip = $c("tooltip");
      if (followIso.ativo) { ev.preventDefault(); cancelarFollowIso(true); }
      else if (tip && !tip.hidden) { ev.preventDefault(); tipFechadoManual = true; esconderTooltip(); }
    }
  });
  dlg.addEventListener("cancel", ev => {
    ev.preventDefault();
    const tip = $c("tooltip");
    if (followIso.ativo) { cancelarFollowIso(true); return; }
    if (tip && !tip.hidden) { tipFechadoManual = true; esconderTooltip(); return; }
    if (modo || autorizacao) cancelar();
    else fechar();
  });
  new ResizeObserver(dimensionar).observe(vista);
  document.addEventListener?.("visibilitychange", () => {
    if (!document.hidden) { atualizar(); sync?.atualizar(); }
    else { silenciarAudio(); if (autorizacao) cancelar(); }
  });
  for (const evento of ["ponte-situacao", "ponte", "apresentacao", "hashchange", "pageshow", "acesso:retomar"]) addEventListener(evento, atualizar);
  for (const evento of ["acesso:suspender", "pagehide"]) addEventListener(evento, suspender);
  addEventListener("acesso:descartar", () => {
    // Uma aba encerrada pode chegar depois do login de outra conta. Só toca nos andares da sua própria visita.
    const base = contaDaVisita; contaDaVisita = "";
    suspender();
    if (!base) return;
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(base)) localStorage.removeItem(k);
    } catch { /* navegador sem armazenamento */ }
  });
  addEventListener("storage", ev => { if (chave && (!ev.key || ev.key === chave)) { suspender(); atualizar(); } });
  return { abrir, abrirComRascunho, resumo, atualizar, suspender, atualizarGargalos, definirVista, definirTema, nivelRuaCamIso, alternarFollowIso, cancelarFollowIso, alternarAudioIso, baixarPostalIso, estaSeguindo: () => Boolean(followIso.ativo) };
})();
