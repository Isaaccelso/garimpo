"""Testa a orquestração sem chamadas ao Maps, Instagram ou API do Garimpo."""
import sys
import types
import unittest
from unittest.mock import patch
import requests

# A captura por mapa não precisa do SDK do Instagram.
instagram = types.ModuleType("instagram")
instagram.enriquecer_perfis = lambda *args, **kwargs: None
instagram.raspar_comentarios = lambda *args, **kwargs: None
sys.modules.setdefault("instagram", instagram)
import worker


class TestWorkerAreas(unittest.TestCase):
    def job(self, fonte):
        return {"id": "captura123", "tentativa": 1, "entrada": {"modo": "mapa", "fonte": fonte, "nichos": ["dentista"], "areas": [{"lat": i, "lng": 0, "raio_m": 1000, "rotulo": f"Área {i}"} for i in range(3)], "limite": 30}, "checkpoints": {}}

    def lote(self, job, config, teto, limite_saida):
        index = int(job["entrada"]["areas"][0]["lat"])
        if index == 1:
            raise requests.Timeout()
        return [{"nome": str(index), "placeId": str(index), "siteStatus": "sem_site", "score": 80}], {"capturados": 1, "qualificados": 1, "descartados": 0, "limiteDeAnalise": 1}

    def test_falha_isolada_e_reinicio_ambas_fontes(self):
        for fonte in ("scraper", "places"):
            with self.subTest(fonte=fonte):
                job = self.job(fonte)
                estado = {}
                def salvar(job, cp):
                    estado[cp["areaId"]] = cp
                with patch.object(worker, "salvar_checkpoint", side_effect=salvar), patch.object(worker, "capturar_maps_lote", side_effect=self.lote) as lote, patch.object(worker, "scraper_bin", return_value="mock"), patch.object(worker, "progresso"), patch.object(worker.time, "sleep"):
                    leads, metrics = worker.capturar_maps(job, {"placesApiKey": "mock"})
                    self.assertEqual(len(leads), 2)
                    self.assertEqual(lote.call_count, 5)
                    self.assertEqual(estado["area-1"]["tentativas"], 3)
                    self.assertEqual(estado["area-1"]["estado"], "falhou")
                    self.assertIn("Área 1", metrics["aviso"])
                    job["checkpoints"] = estado
                    job["tentativa"] = 2
                    lote.reset_mock()
                    leads, _ = worker.capturar_maps(job, {"placesApiKey": "mock"})
                    self.assertEqual(len(leads), 2)
                    lote.assert_not_called()

    def test_finalizacao_depois_ultima_tentativa_global(self):
        job = self.job("places")
        job["tentativa"] = 4
        job["checkpoints"] = {"area-0": {"estado": "concluida", "tentativas": 1, "resultados": [{"nome": "A", "siteStatus": "sem_site"}], "metricas": {"capturados": 1, "descartados": 0, "limiteDeAnalise": 1}}}
        with patch.object(worker, "salvar_checkpoint"), patch.object(worker, "capturar_maps_lote") as lote, patch.object(worker, "progresso"):
            leads, metrics = worker.capturar_maps(job, {})
            self.assertEqual(len(leads), 1)
            self.assertTrue(metrics["aviso"])
            lote.assert_not_called()


if __name__ == "__main__":
    unittest.main()
