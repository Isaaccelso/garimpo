import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from localizacao import preparar_busca_textual, endereco_corresponde, telefone_estrangeiro


class LocalizacaoTest(unittest.TestCase):
    def test_cidade_separada(self):
        self.assertEqual(preparar_busca_textual("petshot", "São Paulo"),
                         ("petshot em São Paulo, SP, Brasil", "São Paulo", "SP"))

    def test_cidade_explicita(self):
        self.assertEqual(preparar_busca_textual("pet shop em Campinas, SP", "São Paulo"),
                         ("pet shop em Campinas, SP, Brasil", "Campinas", "SP"))
        self.assertEqual(preparar_busca_textual("pet shop, São Paulo"),
                         ("pet shop em São Paulo, SP, Brasil", "São Paulo", "SP"))

    def test_sem_local(self):
        with self.assertRaises(ValueError):
            preparar_busca_textual("pet shop")

    def test_endereco(self):
        for address in ("Rua A, 100 - Centro, São Paulo - SP, 01000-000, Brasil",
                        "Rua A, São Paulo - SP", "Rua A, São Paulo, SP, Brasil"):
            self.assertTrue(endereco_corresponde(address, "São Paulo", "SP"))
        for address in ("123 Main St, Miami, FL 33101, USA",
                        "Rua A, Campinas - SP, Brasil",
                        "Rua São Paulo, 100, Guarulhos - SP",
                        "Rua A, São Paulo - SP, USA", ""):
            self.assertFalse(endereco_corresponde(address, "São Paulo", "SP"))

    def test_ddi(self):
        self.assertTrue(telefone_estrangeiro("+1 305 555 1234"))
        self.assertFalse(telefone_estrangeiro("+55 11 99999-9999"))
        self.assertFalse(telefone_estrangeiro("(11) 99999-9999"))


if __name__ == "__main__":
    unittest.main()
