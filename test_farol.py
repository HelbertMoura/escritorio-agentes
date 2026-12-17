# Copyright (C) 2026 Dev Maniac's
# SPDX-License-Identifier: AGPL-3.0-or-later
"""O Farol usa respostas sintéticas. Não consulta o GitHub na suíte."""
import http.client
import unittest
import urllib.error

import farol

URL = "https://github.com/desenvolvedor/projeto/pull/25"
SHA = "a" * 40
OUTRO_SHA = "b" * 40


def check(conclusao="success", sha=SHA):
    return {"head_sha": sha, "status": "completed", "conclusion": conclusao}


def workflow(conclusao="success", numero=1, sha=SHA):
    return {**check(conclusao, sha), "workflow_id": 42, "event": "pull_request", "run_number": numero,
            "run_attempt": 1, "id": numero}


class Farol(unittest.TestCase):
    def ler(self, *, checks=(), statuses=(), actions=(), head_final=SHA, total=None, falha=None, erro=None):
        chamadas = []

        def get(rota, prazo):
            chamadas.append(rota)
            if falha and falha in rota:
                raise erro or OSError("sem conexão")
            if rota == "/repos/desenvolvedor/projeto/pulls/25":
                head = SHA if len(chamadas) == 1 else head_final
                return {"number": 25, "head": {"sha": head}, "base": {"repo": {"private": False}}}
            if rota == f"/repos/desenvolvedor/projeto/commits/{SHA}/check-runs?filter=latest&per_page=100":
                return {"total_count": len(checks) if total is None else total, "check_runs": list(checks)}
            if rota == f"/repos/desenvolvedor/projeto/commits/{SHA}/status?per_page=100":
                return {"sha": SHA, "total_count": len(statuses), "statuses": [{"state": s} for s in statuses]}
            if rota == f"/repos/desenvolvedor/projeto/actions/runs?event=pull_request&head_sha={SHA}&per_page=100":
                return {"total_count": len(actions), "workflow_runs": list(actions)}
            self.fail(f"Rota de leitura imprevista: {rota}")

        return farol.verificar(URL, get=get), chamadas

    def test_url_canonica_e_sem_outros_destinos(self):
        self.assertEqual(farol.canonica(" https://github.com/DESENVOLVEDOR/Projeto/pull/25/ "), URL)
        for url in ("https://git.example/projeto/teste/pull/25", "http://github.com/ow/r/pull/1",
                    "https://github.com/ow/r/issues/1", "https://github.com/ow/../pull/1",
                    "https://github.com/ow/r/pull/1?view=all", "https://github.com/ow/r/pull/1#issuecomment"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                farol.canonica(url)

    def test_sem_checks_pendente_falha_e_passou_sao_distintos(self):
        for checks, statuses, actions, esperado in (
            ((), (), (), "sem_checks"),
            ((check(),), (), (workflow("action_required"),), "acao_necessaria"),
            ((check(),), ("failure",), (), "falhou"),
            ((check("skipped"),), (), (), "sem_checks"),
            ((check(),), ("success",), (workflow(),), "passou"),
        ):
            with self.subTest(esperado=esperado):
                r, chamadas = self.ler(checks=checks, statuses=statuses, actions=actions)
                self.assertEqual(r["estado"], esperado)
                self.assertEqual(r["sha"], SHA)
                self.assertEqual(len(chamadas), 5)
                self.assertEqual(chamadas[0], chamadas[-1])

    def test_acao_mais_nova_do_mesmo_workflow_e_evento_prevalece(self):
        r, _ = self.ler(actions=(workflow("failure", 1), workflow("success", 2)))
        self.assertEqual(r["estado"], "passou")
        self.assertEqual(r["fontes"]["actions"], 1)

    def test_workflow_de_push_nao_cobre_a_execucao_do_pr(self):
        r, _ = self.ler(actions=({**workflow(), "event": "push"}, workflow("action_required")))
        self.assertEqual(r["estado"], "acao_necessaria")
        self.assertEqual(r["fontes"]["actions"], 1)

    def test_espera_sem_motivo_e_acao_necessaria_sao_distintas(self):
        for status in ("waiting", "pending", "queued", "in_progress", "requested"):
            with self.subTest(status=status):
                lendo = {**workflow(), "status": status, "conclusion": None}
                r, _ = self.ler(checks=(check(),), actions=(lendo,))
                self.assertEqual(r["estado"], "pendente")
                self.assertEqual(r["sinais"], ["pendente", "passou"])
        r, _ = self.ler(checks=(check("action_required"),))
        self.assertEqual((r["estado"], r["sinais"]), ("acao_necessaria", ["acao_necessaria"]))

    def test_falha_e_acao_do_mesmo_commit_ficam_visiveis_juntas(self):
        r, _ = self.ler(checks=(check("failure"),), statuses=("pending",),
                        actions=(workflow("action_required"),))
        self.assertEqual(r["estado"], "falhou")
        self.assertEqual(r["sinais"], ["falhou", "acao_necessaria", "pendente"])
        self.assertEqual(r["sha"], SHA)

    def test_registros_iguais_nao_dobram_e_fontes_nao_fingem_numero_de_jobs(self):
        falha = {**check("failure"), "id": 9, "name": "CI"}
        independente = {**falha, "id": 10}
        acao = {**workflow("failure"), "name": "CI"}
        r, _ = self.ler(checks=(falha, falha, independente), actions=(acao, acao))
        self.assertEqual(r["estado"], "falhou")
        self.assertEqual(r["sinais"], ["falhou"])
        self.assertEqual(r["fontes"], {"checks": 2, "status": 0, "actions": 1})

    def test_id_invalido_e_conclusoes_contraditorias_nao_viram_prova(self):
        repetido = {**check(), "id": 9}
        for checks in (
            ({**check(), "id": "9"},),
            (repetido, {**repetido, "conclusion": "action_required"}),
            ({**check("action_required"), "status": "status_futuro"},),
            ({**check("failure"), "status": "waiting"},),
        ):
            with self.subTest(checks=checks):
                r, _ = self.ler(checks=checks)
                self.assertEqual(r, {"estado": "indisponivel", "motivo": "github"})

    def test_tentativa_actions_invalida_ou_contraditoria_nao_vira_verde(self):
        corrida = workflow()
        for actions in (
            ({**corrida, "run_attempt": None},),
            ({**corrida, "workflow_id": True},),
            (corrida, {**corrida, "conclusion": "action_required"}),
        ):
            with self.subTest(actions=actions):
                r, _ = self.ler(actions=actions)
                self.assertEqual(r, {"estado": "indisponivel", "motivo": "github"})

    def test_sinal_anterior_ou_foto_trocada_nao_vazam_na_consulta_atual(self):
        errado, _ = self.ler(checks=(check("failure", OUTRO_SHA),), actions=(workflow("action_required"),))
        trocado, _ = self.ler(checks=(check("failure"),), actions=(workflow("action_required"),),
                              head_final=OUTRO_SHA)
        for r in (errado, trocado):
            self.assertEqual(r["estado"], "indisponivel")
            self.assertNotIn("sinais", r)
            self.assertNotIn("fontes", r)

    def test_head_mudou_durante_consulta_nao_reaproveita_verde(self):
        r, _ = self.ler(checks=(check(),), head_final=OUTRO_SHA)
        self.assertEqual(r["estado"], "indisponivel")
        self.assertEqual(r["motivo"], "head_mudou")
        self.assertEqual(r["sha"], OUTRO_SHA)
        self.assertNotIn("fontes", r)

    def test_lista_incompleta_commit_errado_e_erro_de_rede_nao_viram_verde(self):
        for params in (
            {"checks": (check(),), "total": 2},
            {"checks": (check(sha=OUTRO_SHA),)},
            {"actions": (workflow(sha=OUTRO_SHA),)},
            {"checks": (check(),), "falha": "/actions/"},
            {"checks": (check(),), "falha": "/actions/", "erro": http.client.IncompleteRead(b"parcial", 10)},
        ):
            with self.subTest(params=params):
                r, _ = self.ler(**params)
                self.assertEqual(r["estado"], "indisponivel")

    def test_limite_nao_se_confunde_com_recusa(self):
        for code, headers, esperado in ((403, {}, "github"), (403, {"X-RateLimit-Remaining": "0"}, "limite"),
                                         (429, {}, "limite")):
            with self.subTest(code=code, headers=headers):
                erro = urllib.error.HTTPError("https://api.github.com", code, "fixture", headers, None)
                r, _ = self.ler(falha="/actions/", erro=erro)
                self.assertEqual(r, {"estado": "indisponivel", "motivo": esperado})


if __name__ == "__main__":
    unittest.main()
