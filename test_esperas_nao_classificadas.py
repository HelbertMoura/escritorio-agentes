# Copyright (C) 2026 Dev Maniac's
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Espera de tipo não suportado não cria ação nem vira zero confirmado."""
import unittest

import escritorio as e


def tarefa(rid, estado, **outros):
    return {"run_id": rid, "status": estado, "agente_id": "a", **outros}


class EsperasNaoClassificadas(unittest.TestCase):
    def test_espera_oculta_por_outro_run_do_agente_ainda_torna_evidencia_parcial(self):
        quando = 1760000000
        conhecida = tarefa("aprovacao", "waiting_approval", desde=e._iso(quando - 20))
        longa = tarefa("sem_tipos", "waiting_external", desde=e._iso(quando - 60))
        foto = {"conexao": "conectado", "atualizado": e._iso(quando), "leitura_completa": True,
                "trabalhos": [conhecida], "tarefas": [conhecida, longa]}
        r = e.resumo_pendencias("principal", foto, None, quando)
        self.assertEqual(r["fontes"]["agentes"], "parcial")
        self.assertEqual(r["total"], 1)
        self.assertEqual(r["naoClassificadas"], 1)
        self.assertEqual(r["maisAntiga"]["id"], "run:aprovacao")
        r = e.resumo_pendencias("principal", {**foto, "trabalhos": [longa], "tarefas": [longa]}, None, quando + 100)
        self.assertEqual(r["fontes"]["agentes"], "desatualizado")
        self.assertEqual(r["total"], 0)
        self.assertEqual(r["naoClassificadas"], 1)
        self.assertIsNone(r["maisAntiga"])

    def test_transicao_para_espera_desconhecida_nao_confirma_o_fim_do_pedido(self):
        d = e.Diario()
        quando = 1760000000
        d.registrar([tarefa("a", "waiting_approval")], {"a": "agente"}, quando)
        eventos = d.registrar([tarefa("a", "waiting_external")], {"a": "agente"}, quando + 10)
        self.assertFalse(d.resolvidos)
        self.assertFalse(any(v["tipo"] == "voltou_a_trabalhar" for v in eventos))
        eventos = d.registrar([tarefa("a", "waiting_input")], {"a": "agente"}, quando + 20)
        self.assertTrue(any(v["tipo"] == "pediu_resposta" for v in eventos))
        self.assertFalse(d.resolvidos)

    def test_mesmo_run_com_classificacao_conflitante_nao_e_acao_no_resumo(self):
        quando = 1760000000
        aparente = tarefa("run", "waiting_approval")
        contraditoria = tarefa("run", "waiting_external")
        outra = tarefa("outro", "waiting_input", desde=e._iso(quando - 20))
        foto = {"conexao": "conectado", "atualizado": e._iso(quando), "leitura_completa": True,
                "trabalhos": [aparente, outra], "tarefas": [contraditoria, outra]}
        r = e.resumo_pendencias("principal", foto, None, quando)
        self.assertEqual((r["total"], r["naoClassificadas"]), (1, 1))
        self.assertEqual(r["maisAntiga"]["id"], "run:outro")
