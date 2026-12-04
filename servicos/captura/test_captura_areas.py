import unittest
from unittest.mock import Mock
import requests
from captura_areas import consolidar, identidade_area, codigo_falha, atraso_retry


class TestAreas(unittest.TestCase):
    def test_consolidacao_parcial_e_deduplicacao(self):
        areas = [{"lat": i, "lng": 0, "raio_m": 1000, "rotulo": str(i)} for i in range(3)]
        def cp(score):
            return {"estado": "concluida", "resultados": [{"nome": "A", "placeId": "p", "siteStatus": "sem_site", "score": score}], "metricas": {"capturados": 1, "descartados": 0, "limiteDeAnalise": 1}}
        checkpoints = {identidade_area(0, areas[0]): cp(10), identidade_area(2, areas[2]): cp(90)}
        leads, metrics = consolidar(checkpoints, areas, 30)
        self.assertEqual(leads[0]["score"], 90)
        self.assertEqual(len(leads), 1)
        self.assertEqual(metrics["duplicatas"], 1)
        self.assertEqual(metrics["qualificados"], 1)
        self.assertIn("1: não processada", metrics["aviso"])

    def test_retry(self):
        response = Mock(status_code=429, headers={"Retry-After": "15"})
        error = requests.HTTPError(response=response)
        self.assertEqual(codigo_falha(error), ("http_429", True, "15"))
        self.assertGreaterEqual(atraso_retry(1, "15"), 15)
        self.assertEqual(codigo_falha(requests.Timeout())[1], True)
        self.assertEqual(codigo_falha(ValueError())[1], False)

    def test_vazio(self):
        area = {"lat": 0, "lng": 0, "raio_m": 1000, "rotulo": "A"}
        cp = {"estado": "concluida", "resultados": [], "metricas": {"capturados": 0, "descartados": 0, "limiteDeAnalise": 0}}
        leads, metrics = consolidar({identidade_area(0, area): cp}, [area], 30)
        self.assertEqual(leads, [])
        self.assertEqual(metrics["aviso"], "")


if __name__ == "__main__":
    unittest.main()
