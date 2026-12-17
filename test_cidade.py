# Copyright (C) 2026 Dev Maniac's
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Servidor real, duas sessões e um plano privado. Nenhum acesso a provedores."""
import concurrent.futures
import json
import os
import unittest
from unittest import mock

import cidade
import test_membros as tm

ROTA = "/api/cidade"
P = {"nome": "Projeto", "id": "sede", "cor": "#eb7957", "estilo": "torre"}
CRIAR = {"acao": "criar", "id": "a", "titulo": "Revisar", "projeto": P, "equipe": [], "depende": ""}
PROGRAMAR = {"acao": "programar", "id": "a", "nome": "Pesquisa", "provedor": "MausBot", "vinculo": "a" * 64}
RESERVAR = {"acao": "reservar", "id": "a", "vinculo": "a" * 64}
CONFERIR = {"acao": "conferir_entrega", "id": "a"}


class Cidade(unittest.TestCase):
    setUpClass = classmethod(tm.Membros.setUpClass.__func__)
    tearDownClass = classmethod(tm.Membros.tearDownClass.__func__)
    req = classmethod(tm.Membros.req.__func__)
    cookie = staticmethod(tm.Membros.cookie)
    membro, get, post = tm.Membros.membro, tm.Membros.get, tm.Membros.post

    def setUp(self):
        tm.Membros.setUp(self)
        cidade.esquecer(self.srv.acesso.pasta, "dono", "principal")

    def salvar(self, rev, op, status=200, cab=None, **extras):
        pedido = {"rev": rev, "usuario": "dono", "andar": "principal", "op": op, **extras}
        st, corpo, _ = self.post(ROTA, pedido, cab or self.dono)
        self.assertEqual(st, status, corpo)
        return corpo

    def test_duas_sessoes_uma_reserva(self):
        outra = self.cookie(self.srv.acesso.entrar("dono", tm.SENHA_DONO))
        self.salvar(0, CRIAR)
        self.salvar(0, {**CRIAR, "id": "b"}, 409, outra)
        self.assertEqual(self.get(ROTA, outra)[1]["plano"]["tarefas"][0]["titulo"], "Revisar")
        agendada = self.salvar(1, PROGRAMAR, cab=outra)
        resumo = agendada["fila"]["a"]["vinculo"]
        self.assertNotIn(PROGRAMAR["vinculo"], str(self.get(ROTA, self.dono)))
        self.salvar(2, {**RESERVAR, "vinculo": resumo}, 409)
        pedido = {"rev": 2, "usuario": "dono", "andar": "principal", "op": RESERVAR}
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            respostas = sorted(pool.map(lambda cab: self.post(ROTA, pedido, cab)[:2], [self.dono, outra]), key=lambda r: r[0])
        self.assertEqual([r[0] for r in respostas], [200, 409])
        ticket = respostas[0][1]["ticket"]
        self.assertNotIn("ticket", str(self.get(ROTA, outra)))
        self.salvar(3, {"acao": "entregar", "id": "a"}, 409)
        self.salvar(3, {**CRIAR, "id": "b"})
        fim = {"acao": "resultado", "id": "a", "ticket": ticket, "estado": "resposta", "resposta": "Ok!"}
        self.salvar(3, {**fim, "ticket": "outro"}, 409)
        self.salvar(3, fim)
        self.salvar(3, fim, 409)
        self.salvar(5, PROGRAMAR, 409)
        self.assertEqual(self.get(ROTA, outra)[1]["fila"]["a"]["resposta"], "Ok!")
        self.salvar(5, {"acao": "entregar", "id": "a"}, 409)
        self.assertEqual(self.salvar(5, CONFERIR)["rev"], 6)

    def test_recebimento_nao_conta_como_entrega_nem_libera_dependencia(self):
        self.salvar(0, CRIAR)
        self.salvar(1, {**CRIAR, "id": "b", "depende": "a"})
        self.salvar(2, {**PROGRAMAR, "provedor": "OpenBot"})
        ticket = self.salvar(3, RESERVAR)["ticket"]
        recibo = self.salvar(4, {"acao": "resultado", "id": "a", "ticket": ticket,
                                "estado": "recebido", "resposta": ""})
        self.assertEqual(recibo["plano"]["tarefas"][0]["eventos"][-1]["acao"], "criar")
        self.assertNotIn("conferida_em", recibo["fila"]["a"])
        self.salvar(5, {"acao": "entregar", "id": "b"}, 409)
        self.salvar(5, {"acao": "entregar", "id": "a"}, 409)
        self.salvar(4, CONFERIR, 409)
        # Conferir o plano não executa nada e não exige que o computador com ponte esteja conectado.
        with mock.patch.object(tm.e.Pagina, "_decide_pela_ponte", return_value=False):
            entrega = self.salvar(5, CONFERIR)
        self.assertFalse(entrega["executar"])
        evento = entrega["plano"]["tarefas"][0]["eventos"][-1]
        self.assertEqual(evento["acao"], "entregar")
        self.assertEqual(entrega["fila"]["a"], {**recibo["fila"]["a"], "conferida_em": evento["em"]})
        self.assertEqual(self.get(ROTA, self.dono)[1]["fila"]["a"], entrega["fila"]["a"])
        self.salvar(6, CONFERIR, 409)
        self.salvar(6, {**PROGRAMAR, "nome": "Outro destino", "vinculo": "b" * 64}, 409)
        self.salvar(6, RESERVAR, 409)
        self.salvar(6, {"acao": "entregar", "id": "b"})

    def test_entrega_legada_continua_valida_sem_conferencia_retroativa(self):
        self.salvar(0, CRIAR)
        self.salvar(1, {**PROGRAMAR, "provedor": "OpenBot"})
        ticket = self.salvar(2, RESERVAR)["ticket"]
        self.salvar(3, {"acao": "resultado", "id": "a", "ticket": ticket, "estado": "recebido", "resposta": ""})
        arq = cidade.caminho(self.srv.acesso.pasta, "dono", "principal")
        with open(arq, encoding="utf-8") as f:
            dados = json.load(f)
        eventos = dados["plano"]["tarefas"][0]["eventos"]
        eventos.append({**eventos[-1], "acao": "entregar", "em": eventos[-1]["em"] + 1})
        cidade.gravar(arq, json.dumps(dados).encode())
        self.salvar(4, CONFERIR, 409)
        self.salvar(4, {**CRIAR, "id": "b", "depende": "a"})
        entrega = self.salvar(5, {"acao": "entregar", "id": "b"})
        self.assertEqual(entrega["plano"]["tarefas"][0]["eventos"], eventos)
        self.assertEqual(entrega["fila"]["a"]["estado"], "recebido")
        self.assertNotIn("conferida_em", entrega["fila"]["a"])

    def test_agendada_precisa_ser_cancelada_antes_de_entregar_manualmente(self):
        self.salvar(0, CRIAR)
        self.salvar(1, CONFERIR, 409)
        self.salvar(1, PROGRAMAR)
        self.salvar(2, CONFERIR, 409)
        self.salvar(2, {"acao": "entregar", "id": "a"}, 409)
        self.salvar(2, {"acao": "cancelar", "id": "a"})
        entregue = self.salvar(3, {"acao": "entregar", "id": "a"})
        self.assertFalse(entregue["fila"])

    def test_envio_incerto_so_permite_conferencia_explicita_sem_reenvio(self):
        self.salvar(0, CRIAR)
        self.salvar(1, PROGRAMAR)
        ticket = self.salvar(2, RESERVAR)["ticket"]
        self.salvar(3, CONFERIR, 409)
        self.salvar(3, {"acao": "resultado", "id": "a", "ticket": ticket, "estado": "incerto", "resposta": ""})
        self.salvar(4, RESERVAR, 409)
        self.salvar(4, PROGRAMAR, 409)
        self.salvar(4, {"acao": "entregar", "id": "a"}, 409)
        self.salvar(4, {"acao": "bloquear", "id": "a"})
        self.salvar(5, CONFERIR, 409)
        self.salvar(5, {"acao": "liberar", "id": "a"})
        entrega = self.salvar(6, CONFERIR)
        self.assertEqual(entrega["fila"]["a"]["estado"], "incerto")
        self.assertIn("conferida_em", entrega["fila"]["a"])

    def test_isolamento(self):
        ana = self.membro("cidana")
        self.salvar(0, CRIAR)
        self.assertEqual(self.get(ROTA, ana)[1]["rev"], 0)
        self.assertEqual(self.get(ROTA + "?andar=" + self.extra, self.dono)[1]["rev"], 0)
        self.assertNotEqual(self.get(ROTA + "?andar=" + self.extra, ana)[0], 200)
        self.assertNotEqual(self.get(ROTA, {})[0], 200)
        self.salvar(0, CRIAR, 409, ana)
        self.salvar(0, CRIAR, cab=ana, usuario="cidana")
        self.salvar(1, PROGRAMAR, 403, ana, usuario="cidana")
        self.salvar(1, PROGRAMAR, 409, andar=self.extra)
        self.assertEqual(self.post(ROTA, {}, self.dono, origem="https://outra.invalid")[0], 403)
        self.assertEqual(self.get(ROTA, self.membro("cidana"))[1]["rev"], 0)
        with mock.patch.object(tm.e.Pagina, "_previa", return_value=True):
            self.assertNotEqual(self.get(ROTA, self.dono)[0], 200)

    def test_farol_so_consulta_vinculo_privado_atual_apos_acao_explicita(self):
        url = "https://github.com/dev/projeto/pull/25"
        ligar = {"acao": "vincular_pr", "id": "sede", "url": url}
        self.salvar(0, CRIAR)
        with mock.patch.object(tm.e.farol, "verificar", return_value={"estado": "sem_checks", "sha": "c" * 40}) as verificar:
            d = self.salvar(1, ligar)
            self.assertEqual(self.get(ROTA, self.dono)[1]["farol"], d["farol"])
            verificar.assert_not_called()
            ana = self.membro("cidfarol")
            self.assertFalse(self.get(ROTA, ana)[1]["farol"])
            self.assertFalse(self.get(ROTA + "?andar=" + self.extra, self.dono)[1]["farol"])
            checar = {"acao": "verificar_pr", "id": "sede", "geracao": d["farol"]["sede"]["geracao"]}
            self.salvar(0, checar, 409, ana, usuario="cidfarol")
            verificar.assert_not_called()
            resultado = self.salvar(2, checar)
            self.assertEqual(resultado["estado"], "sem_checks")
            self.assertEqual(resultado["geracao"], checar["geracao"])
            self.assertEqual(resultado["projeto"], "sede")
            verificar.assert_called_once_with(url)
            self.assertEqual(self.get(ROTA, self.dono)[1]["rev"], 2)
            self.salvar(2, {**ligar, "url": ""})
            self.salvar(3, ligar)
            self.salvar(4, checar, 409)
            verificar.assert_called_once_with(url)

    def test_farol_descarta_resposta_se_referencia_mudou_durante_leitura(self):
        self.salvar(0, CRIAR)
        ligar = {"acao": "vincular_pr", "id": "sede", "url": "https://github.com/dev/projeto/pull/25"}
        d = self.salvar(1, ligar)
        checar = {"acao": "verificar_pr", "id": "sede", "geracao": d["farol"]["sede"]["geracao"]}

        def trocar(_):
            self.salvar(2, {**ligar, "url": "https://github.com/dev/projeto/pull/26"})
            return {"estado": "passou", "sha": "c" * 40}

        # A operação chamada dentro da leitura precisa concluir, pois a rede nunca segura as travas.
        with mock.patch.object(tm.e.farol, "verificar", side_effect=trocar):
            self.salvar(2, checar, 409)

    def test_farol_nao_entrega_resultado_para_uma_sessao_revogada_na_consulta(self):
        self.salvar(0, CRIAR)
        d = self.salvar(1, {"acao": "vincular_pr", "id": "sede", "url": "https://github.com/dev/projeto/pull/25"})
        checar = {"acao": "verificar_pr", "id": "sede", "geracao": d["farol"]["sede"]["geracao"]}

        def sair(_):
            self.srv.acesso.sair(self.dono["Cookie"].partition("=")[2])
            return {"estado": "passou", "sha": "c" * 40}

        with mock.patch.object(tm.e.farol, "verificar", side_effect=sair):
            self.assertEqual(self.salvar(2, checar, 401), {"erro": "entre de novo"})

    def test_espera_cancelamento_e_timeout(self):
        self.salvar(0, {**CRIAR, "id": "b"})
        self.salvar(1, {**CRIAR, "depende": "b"})
        self.salvar(2, PROGRAMAR)
        self.salvar(3, RESERVAR, 409)
        self.salvar(3, {"acao": "bloquear", "id": "a"})
        self.salvar(4, {"acao": "entregar", "id": "b"})
        self.salvar(5, RESERVAR, 409)
        self.salvar(5, {"acao": "liberar", "id": "a"})
        self.salvar(6, {**RESERVAR, "vinculo": "b" * 64}, 409)
        self.assertFalse(self.salvar(6, {"acao": "cancelar", "id": "a"})["fila"])
        self.salvar(7, PROGRAMAR)
        self.assertFalse(self.salvar(8, {"acao": "equipe", "id": "a", "equipe": ["um"]})["fila"])
        self.salvar(9, PROGRAMAR)
        reserva = self.salvar(10, RESERVAR)
        pasta = self.srv.acesso.pasta
        arq = cidade.caminho(pasta, "dono", "principal")
        with open(arq) as f:
            dono = json.load(f)["dono"]
        tempo = reserva["fila"]["a"]["em"] + cidade.JANELA
        self.assertEqual(cidade.consultar(pasta, "dono", "principal", dono, agora=tempo)["fila"]["a"]["estado"], "incerto")
        self.salvar(11, RESERVAR, 409)
        self.assertEqual(os.stat(arq).st_mode & 0o077, 0)
        cidade.esquecer(pasta, "dono", "principal")
        self.assertEqual(self.get(ROTA, self.dono)[1]["rev"], 0)

    def test_exclusao_limpa_inclusive_andares_retirados(self):
        cab = self.membro("cidexcluir", [self.extra])
        self.salvar(0, CRIAR, cab=cab, usuario="cidexcluir")
        pasta = self.srv.acesso.pasta
        cidade.consultar(pasta, "cidexcluir", "feecaabb", "teste",
                         {"rev": 0, "usuario": "cidexcluir", "andar": "feecaabb", "op": CRIAR})
        arquivos = [cidade.caminho(pasta, "cidexcluir", andar) for andar in ["principal", "feecaabb"]]
        self.assertTrue(all(os.path.exists(a) for a in arquivos))
        self.salvar(0, CRIAR)
        self.assertEqual(self.post("/api/conta/excluir", {"senha": tm.SENHA, "confirmar": "EXCLUIR"}, cab)[0], 200)
        self.assertFalse(any(os.path.exists(a) for a in arquivos))
        self.assertEqual(self.get(ROTA, self.dono)[1]["rev"], 1)

    def test_importar_plano_acima_de_128_kib(self):
        projetos = [{**P, "id": str(i) + "x" * 500, "nome": "y" * 225} for i in range(190)]
        plano = {"tarefas": [], "projetos": projetos}
        self.assertGreater(len(json.dumps(plano)), tm.e.CORPO_ANTES)
        self.assertEqual(self.salvar(0, {"acao": "importar", "plano": plano})["plano"], plano)

    def test_importar_e_recusar_campos_indevidos(self):
        self.salvar(0, {**CRIAR, "depende": "a"}, 400)
        self.salvar(0, {**CRIAR, "projeto": {**P, "sala": {}}}, 400)
        self.salvar(0, {**CRIAR, "equipe": ["a"] * 2}, 400)
        self.salvar(0, {"acao": "importar", "plano": {"tarefas": [], "projetos": [P], "fila": {}}}, 400)
        importar = {"acao": "importar", "plano": {"tarefas": [], "projetos": [P]}}
        self.salvar(0, importar)
        self.salvar(1, importar, 400)
        self.salvar(1, CRIAR)
        self.salvar(2, {**PROGRAMAR, "url": "destino"}, 400)
        self.salvar(2, {**PROGRAMAR, "provedor": "OpenBot"})
        ticket = self.salvar(3, RESERVAR)["ticket"]
        fim = {"acao": "resultado", "id": "a", "ticket": ticket, "estado": "recebido", "resposta": ""}
        self.salvar(4, {**fim, "estado": "resposta"}, 400)
        self.salvar(4, fim)
        self.salvar(5, PROGRAMAR, 409)
