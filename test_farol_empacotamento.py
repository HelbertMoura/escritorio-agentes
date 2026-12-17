"""Contrato de distribuição do módulo Farol, sem construir ou instalar serviços."""
from pathlib import Path
from unittest import TestCase

RAIZ = Path(__file__).resolve().parent


class EmpacotamentoFarol(TestCase):
    def test_imagem_e_instalador_levarao_o_farol(self):
        self.assertIn("!farol.py", (RAIZ / ".dockerignore").read_text().splitlines())
        docker = (RAIZ / "Dockerfile").read_text().splitlines()
        self.assertTrue(any(p.startswith("COPY ") and "farol.py" in p.split() for p in docker))
        instalar = (RAIZ / "instalar.sh").read_text()
        self.assertIn("farol.py temas.py", instalar)
        self.assertIn("/opt/escritorio/farol.py", instalar)
