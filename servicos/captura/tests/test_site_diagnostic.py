import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from datetime import timedelta

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from processar import avaliar_site_completo, dominio_e_proprio
import requests


def response(status, html="", url="https://empresa.com.br", content_type="text/html"):
    r = requests.Response()
    r.status_code = status
    r._content = html.encode("utf-8")
    r.url = url
    r.headers["Content-Type"] = content_type
    r.elapsed = timedelta(seconds=1)
    return r


class SiteDiagnosticTest(unittest.TestCase):
    def test_linktree_not_a_website(self):
        with patch("requests.get") as get:
            status, problems, checklist = avaliar_site_completo("linktr.ee/empresa")
            self.assertEqual(status, "sem_site")
            self.assertIsNone(checklist)
            get.assert_not_called()
        self.assertTrue(dominio_e_proprio("empresa.com.br"))

    def test_http_errors_never_generate_checklist(self):
        for code in (401, 403, 404, 406, 429, 503):
            with self.subTest(code=code), patch("requests.get", return_value=response(code, "blocked")):
                status, problems, checklist = avaliar_site_completo("https://empresa.com.br")
                self.assertEqual(status, "inconclusivo")
                self.assertIsNone(checklist)
                self.assertEqual(len(problems), 1)

    def test_challenge_and_non_html(self):
        for r in (response(200, "<html>cf-chl-test</html>"), response(200, "{}", content_type="application/json")):
            with patch("requests.get", return_value=r):
                self.assertEqual(avaliar_site_completo("https://empresa.com.br")[0], "inconclusivo")

    def test_redirect_to_third_party(self):
        with patch("requests.get", return_value=response(200, "profile", url="https://linktr.ee/empresa")):
            self.assertEqual(avaliar_site_completo("https://empresa.com.br")[0], "sem_site")

    def test_successful_html_can_be_evaluated(self):
        with patch("requests.get", return_value=response(200, "<html><title>Empresa Exemplo</title><meta name='viewport'>" + "a"*1000 + "</html>")):
            status, _, checklist = avaliar_site_completo("https://empresa.com.br")
            self.assertEqual(status, "ok")
            self.assertIsNotNone(checklist)

    def test_ssl_failure_is_inconclusive_and_never_disables_verification(self):
        with patch("requests.get", side_effect=requests.exceptions.SSLError("certificate verify failed")) as get:
            status, problems, checklist = avaliar_site_completo("https://empresa.com.br")
            self.assertEqual(status, "inconclusivo")
            self.assertIsNone(checklist)
            self.assertEqual(len(problems), 1)
            get.assert_called_once()
            self.assertTrue(get.call_args.kwargs["verify"])

    def test_copyright_does_not_indicate_site_age(self):
        html = "<html><title>Empresa Exemplo</title><meta name='viewport'>" + "a"*1000 + "© 2001</html>"
        with patch("requests.get", return_value=response(200, html)):
            status, problems, checklist = avaliar_site_completo("https://empresa.com.br")
            self.assertEqual(status, "ok")
            self.assertEqual(problems, [])
            self.assertIsNotNone(checklist)
