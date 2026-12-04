"""Funções puras para recuperação e consolidação de capturas por mapa."""
import random
import re
import subprocess
import unicodedata
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import requests


def identidade_area(indice, area):
    return f"area-{indice}"


def codigo_falha(error):
    atual = error
    while atual is not None:
        response = getattr(atual, "response", None)
        if response is not None:
            status = response.status_code
            return f"http_{status}", status == 429 or 500 <= status < 600, response.headers.get("Retry-After")
        if isinstance(atual, (requests.Timeout, requests.ConnectionError, subprocess.TimeoutExpired)):
            return "timeout" if isinstance(atual, (requests.Timeout, subprocess.TimeoutExpired)) else "conexao", True, None
        atual = atual.__cause__
    return type(error).__name__, False, None


def atraso_retry(tentativa, retry_after=None):
    espera = min(60, 2 ** tentativa + random.random())
    if retry_after:
        try:
            espera = max(espera, float(retry_after))
        except ValueError:
            try:
                espera = max(espera, (parsedate_to_datetime(retry_after) - datetime.now(timezone.utc)).total_seconds())
            except (ValueError, TypeError, OverflowError):
                pass
    return min(120, espera)


def normalizar(valor):
    return " ".join(unicodedata.normalize("NFKC", str(valor or "")).casefold().split())


def chave_fallback(nome, endereco, telefone):
    nome, endereco = normalizar(nome), normalizar(endereco)
    telefone = re.sub(r"\D", "", telefone or "")
    return ("endereco", nome, endereco) if nome and endereco else ("telefone", nome, telefone) if nome and telefone else None


def consolidar(checkpoints, areas, limite):
    resultados, vistos, falhas = [], set(), []
    metrics = dict(capturados=0, qualificados=0, descartados=0, limiteDeAnalise=0, duplicatas=0)
    for indice, area in enumerate(areas):
        cp = checkpoints.get(identidade_area(indice, area))
        if not cp or cp["estado"] != "concluida":
            falhas.append(f"{area['rotulo']}: {cp.get('erro', 'interrompida') if cp else 'não processada'}")
            continue
        for k in ("capturados", "descartados", "limiteDeAnalise"):
            metrics[k] += cp["metricas"][k]
        resultados.extend(cp["resultados"])
    resultados.sort(key=lambda l: (l.get("siteStatus") != "inconclusivo", l.get("score") or 0), reverse=True)
    unicos = []
    for lead in resultados:
        place = lead.get("placeId")
        chave = ("place", place) if place else chave_fallback(lead.get("nome"), lead.get("endereco"), lead.get("telefone"))
        if chave and chave in vistos:
            metrics["duplicatas"] += 1
            continue
        if chave:
            vistos.add(chave)
        unicos.append(lead)
    metrics["qualificados"] = sum(l.get("siteStatus") in ("sem_site", "site_ruim") for l in unicos)
    metrics["aviso"] = "Falha parcial ou áreas não processadas: " + "; ".join(falhas) if falhas else ""
    return unicos[:max(1, min(limite, 200))], metrics
