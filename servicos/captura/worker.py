"""Worker de captura integrado ao banco do Garimpo.

O serviço não mantém um segundo CRM: recebe trabalhos persistidos no Garimpo,
executa o pipeline LeadTrack e devolve resultados e progresso pela API interna.
"""

from __future__ import annotations

import csv
import hashlib
import json
import logging
import uuid
import re
from datetime import datetime, timezone
import math
import os
import shutil
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlparse
from captura_areas import consolidar, codigo_falha, atraso_retry, identidade_area, chave_fallback

import requests

ROOT = Path(__file__).parent
for env_file in (ROOT.parent.parent / ".env", ROOT / ".env"):
    try:
        for line in env_file.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() and not key.lstrip().startswith("#"):
                os.environ.setdefault(key.strip(), value.strip().strip('\"').strip("'"))
    except OSError:
        pass
DATA_DIR = Path(os.environ.get("PROSPECCAO_DATA_DIR", "/data"))
os.environ["PROSPECCAO_DATA_DIR"] = str(DATA_DIR)
sys_path = str(ROOT / "engine")
import sys
sys.path.insert(0, sys_path)

import fontes_maps  # noqa: E402
from localizacao import preparar_busca_textual, endereco_corresponde, telefone_estrangeiro  # noqa: E402
import processar  # noqa: E402
from instagram import enriquecer_perfis, raspar_comentarios  # noqa: E402

HOST = os.environ.get("CAPTURA_HOST", "0.0.0.0")
PORT = int(os.environ.get("CAPTURA_PORT", "4310"))
APP_URL = os.environ.get("GARIMPO_URL", "http://127.0.0.1:3000").rstrip("/")
TOKEN = os.environ.get("CAPTURA_TOKEN") or os.environ.get("RASTRO_TOKEN", "")
MAX_CANDIDATOS = 750
WORK_ATTEMPT = 0
AREA_PROGRESS = None
LOCK = threading.Lock()
logging.basicConfig(level=os.environ.get("CAPTURA_LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
LOG = logging.getLogger("captura")


def event(name, failed=False, **fields):
    if os.environ.get("LOG_LEVEL") == "silent" or (os.environ.get("LOG_LEVEL") == "error" and not failed):
        return
    print(json.dumps({"timestamp": datetime.now(timezone.utc).isoformat(), "service": "garimpo.captura", "version": os.environ.get("SERVICE_VERSION", "0.2.0"), "environment": os.environ.get("NODE_ENV", "production"), "commit_hash": os.environ.get("COMMIT_SHA"), "instance_id": os.environ.get("HOSTNAME"), "deployment_id": os.environ.get("DEPLOYMENT_ID"), "level": "error" if failed else "info", "event": name, "outcome": "error" if failed else "success", **fields}, ensure_ascii=False), flush=True)


def safe_id(value):
    return value if isinstance(value, str) and re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{7,79}", value) else None


def error_info(error):
    response = getattr(error, "response", None)
    status = getattr(response, "status_code", None)
    return {"code": f"upstream_http_{status}" if status else "timeout" if isinstance(error, (requests.Timeout, subprocess.TimeoutExpired)) else type(error).__name__, "upstream_status": status}


def api(path: str, body: dict | None = None, timeout: int = 20):
    response = requests.post(
        f"{APP_URL}{path}",
        json=body or {},
        headers={"Authorization": f"Bearer {TOKEN}"},
        timeout=timeout,
    )
    if response.status_code == 204:
        return None
    response.raise_for_status()
    return response.json() if response.content else None


def progresso(job_id: str, etapa: str, mensagem: str, atual: int = 0, total: int = 0, **contagens):
    if AREA_PROGRESS is not None:
        atual, total = AREA_PROGRESS
        contagens = {}
    try:
        api(f"/api/interno/captura/trabalhos/{job_id}/progresso", {
            "tentativa": WORK_ATTEMPT,
            "etapa": etapa,
            "mensagem": mensagem[:500],
            "progressoAtual": atual,
            "progressoTotal": total,
            **contagens,
        })
    except Exception as error:
        event("capture.progress.failed", True, capture_id=safe_id(job_id), error=error_info(error))


def iniciar_heartbeat(job_id: str, tentativa: int, stop: threading.Event):
    def run():
        while not stop.wait(25):
            try:
                api(f"/api/interno/captura/trabalhos/{job_id}/progresso", {"tentativa": tentativa})
            except Exception as error:
                event("capture.heartbeat.failed", True, capture_id=safe_id(job_id), error=error_info(error))

    thread = threading.Thread(target=run, name=f"heartbeat-{job_id}", daemon=True)
    thread.start()
    return thread


def normalizar_queries(params: dict) -> tuple[list[str], list[dict | None], str | None]:
    modo = params.get("modo")
    limite = max(1, min(int(params.get("limite", 30)), 200))
    if modo == "mapa":
        nichos = [str(x).strip()[:100] for x in params.get("nichos", []) if str(x).strip()]
        areas = params.get("areas", [])
        if not nichos or not areas:
            raise ValueError("Escolha ao menos um nicho e uma área no mapa.")
        if len(nichos) > 15 or len(areas) > 5:
            raise ValueError("Cada busca aceita até 15 nichos e 5 áreas.")
        limpas = []
        for area in areas:
            lat, lng, raio = float(area["lat"]), float(area["lng"]), int(area["raio_m"])
            if not (-90 <= lat <= 90 and -180 <= lng <= 180 and 500 <= raio <= 50_000):
                raise ValueError("Confira as coordenadas e o raio (de 500 m a 50 km) de cada área.")
            limpas.append({"lat": lat, "lng": lng, "raio_m": raio, "rotulo": str(area.get("rotulo") or f"{lat:.4f}, {lng:.4f}")[:120]})
        return nichos, limpas, None

    queries = [str(x).strip()[:200] for x in params.get("queries", []) if str(x).strip()]
    if not queries or len(queries) > 50:
        raise ValueError("Informe de 1 a 50 buscas, uma por nicho e cidade.")
    # Valide antes de chamar qualquer fonte; o campo cidade não é só metadado.
    for query in queries:
        preparar_busca_textual(query, params.get("cidade"))
    return queries, [None], None


def scraper_bin() -> str:
    configured = os.environ.get("GOOGLE_MAPS_SCRAPER_BIN")
    found = configured or shutil.which("google-maps-scraper")
    if not found or not Path(found).exists():
        raise RuntimeError("O scraper gosom não está instalado. Use Google Places ou rode o serviço pelo Docker.")
    return found


def run_scraper(queries: list[str], area: dict | None, proxies: str | None, work: Path, index: int, total: int) -> list[dict]:
    query_file = work / f"queries-{index}.txt"
    output_file = work / f"scraper-{index}.csv"
    query_file.write_text("\n".join(queries) + "\n", encoding="utf-8")
    command = [scraper_bin(), "-input", str(query_file), "-results", str(output_file), "-lang", "pt", "-depth", "5", "-exit-on-inactivity", "3m"]
    if area:
        zoom = max(8, min(17, round(15 - math.log2(max(area["raio_m"], 500) / 1000))))
        command += ["-geo", f"{area['lat']},{area['lng']}", "-radius", str(area["raio_m"]), "-zoom", str(zoom)]
    if proxies:
        command += ["-proxies", proxies]
    progresso(WORK_ID, "captura", f"Buscando no Maps: área {index} de {total}.", index - 1, total)
    result = subprocess.run(command, cwd=work, capture_output=True, text=True, timeout=900, check=False)
    if result.returncode:
        event("capture.scraper.failed", True, capture_id=safe_id(WORK_ID), exit_code=result.returncode, query_count=len(queries), group_index=index, group_count=total)
        detail = (result.stderr or result.stdout or "").strip()[-800:]
        raise RuntimeError(f"O scraper gosom encerrou com erro. {detail}")
    if not output_file.exists():
        raise RuntimeError("scraper_missing_output")
    return read_csv(output_file)


def read_csv(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = csv.DictReader(file)
        return [dict(row) for row in rows]


def canonical_row(row: dict) -> dict:
    return {
        "input_id": row.get("input_id") or "",
        "place_id": row.get("place_id") or row.get("placeId") or "",
        "title": row.get("title") or row.get("nome") or "",
        "category": row.get("category") or row.get("categoria") or "",
        "address": row.get("address") or row.get("endereco") or "",
        "review_rating": row.get("review_rating") or row.get("nota") or "",
        "review_count": row.get("review_count") or row.get("num_avaliacoes") or "",
        "phone": row.get("phone") or row.get("telefone") or "",
        "website": row.get("website") or row.get("site") or "",
    }


def link_google_maps(nome: str | None, endereco: str | None, cidade: str | None, place_id: str | None) -> str | None:
    query = ", ".join(value.strip() for value in (nome, endereco or cidade) if value and value.strip())
    if not query:
        return None
    params = {"api": "1", "query": query}
    if place_id and place_id.strip():
        params["query_place_id"] = place_id.strip()
    return "https://www.google.com/maps/search/?" + urlencode(params)


def capturar_maps_lote(job: dict, config: dict, teto: int = MAX_CANDIDATOS, limite_saida: int | None = None) -> tuple[list[dict], dict]:
    global WORK_ID
    WORK_ID = job["id"]
    params = job["entrada"]
    queries, areas, _ = normalizar_queries(params)
    fonte = params.get("fonte") or config.get("fonte") or "scraper"
    if fonte not in ("scraper", "places"):
        raise ValueError("A fonte deve ser Scraper ou Google Places.")
    if fonte == "places" and not config.get("placesApiKey"):
        raise ValueError("Escolha Google Places e salve a chave da Places API em Conexões → Captura.")

    with tempfile.TemporaryDirectory(prefix="garimpo-captura-") as temp:
        work = Path(temp)
        queries_file = work / "queries.txt"
        raw_file = work / "bruto.csv"
        all_queries: list[str] = []
        rows: list[dict] = []
        descartados_localizacao = 0
        brutos = 0
        # Uma execução por consulta textual evita associar a cidade errada quando
        # o scraper reordena IDs ou uma consulta não retorna nenhum resultado.
        if params.get("modo") == "mapa":
            grupos = [(queries, area, None) for area in areas]
        else:
            grupos = []
            for query in queries:
                completa, cidade, uf = preparar_busca_textual(query, params.get("cidade"))
                grupos.append(([completa], None, (cidade, uf)))
        for index, (area_queries, area, destino) in enumerate(grupos, start=1):
            if fonte == "places":
                csv_part = work / f"places-{index}.csv"
                area_label = area.get("rotulo") if area else None
                def report(qi, qt, query):
                    progresso(job["id"], "captura", f"Consultando Places {qi} de {qt}: {query}.", qi, qt)
                fontes_maps.buscar_com_places_api(area_queries, csv_part, config["placesApiKey"], area=area, callback_query=report)
                found = read_csv(csv_part)
            else:
                found = run_scraper(area_queries, area, config.get("proxies"), work, index, len(grupos))
            brutos += len(found)
            if destino:
                aceitos = []
                for row in found:
                    row = canonical_row(row)
                    if not endereco_corresponde(row["address"], *destino) or telefone_estrangeiro(row["phone"]):
                        descartados_localizacao += 1
                        continue
                    # Cada execução textual tem exatamente uma query conhecida.
                    row["input_id"] = f"garimpo-texto-{index}"
                    aceitos.append(row)
                rows.extend(aceitos)
                if aceitos:
                    all_queries.extend(area_queries)
            else:
                rows.extend(canonical_row(row) for row in found)
                all_queries.extend(area_queries)
            if len(rows) >= teto:
                rows = rows[:teto]
                break

        # O pipeline SQLite usa place_id como chave primária e, na ausência,
        # usava input_id (compartilhado por uma query inteira). Gere uma chave
        # local para não fundir empresas nem publicar um Place ID inventado.
        originais = {}
        if params.get("modo") == "mapa":
            for row in rows:
                if not row["place_id"]:
                    chave = chave_fallback(row["title"], row["address"], row["phone"])
                    interno = "garimpo-local-" + (hashlib.sha256(repr(chave).encode()).hexdigest() if chave else uuid.uuid4().hex)
                    row["place_id"] = interno
                    originais[interno] = None

        fieldnames = ["input_id", "place_id", "title", "category", "address", "review_rating", "review_count", "phone", "website"]
        with raw_file.open("w", encoding="utf-8", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)
        queries_file.write_text("\n".join(all_queries) + "\n", encoding="utf-8")

        db_file = work / "leads.db"
        output_dir = work / "saidas"
        output_dir.mkdir()
        processar.CAMINHO_BANCO = db_file
        processar.PASTA_SAIDAS = output_dir
        processar.CAMINHO_QUERIES_PADRAO = queries_file
        connection = __import__("sqlite3").connect(db_file)
        processar.preparar_banco(connection)
        connection.close()

        city = params.get("cidade")
        def site_progress(current, count, name):
            progresso(job["id"], "qualificacao", f"Verificando site {current} de {count}: {name}.", current, count, capturados=len(rows))
        counts = processar.processar(raw_file, queries_file, callback_progresso=site_progress, cidade_padrao=city)
        if params.get("modo") == "mapa" and counts.get("erros_de_linha", 0):
            raise RuntimeError("qualification_row_failed")
        connection = __import__("sqlite3").connect(db_file)
        connection.row_factory = __import__("sqlite3").Row
        leads = connection.execute("SELECT * FROM leads WHERE site_status IN ('sem_site', 'site_ruim', 'inconclusivo')").fetchall()
        connection.close()

        score = lambda lead: round(max(0, min((lead["nota"] or 0) - 4, 1)) * 40 + min(lead["num_avaliacoes"] or 0, 100) * .3 + (30 if lead["site_status"] == "sem_site" else 22 if lead["site_status"] == "site_ruim" else 0))
        leads = sorted(leads, key=lambda lead: (lead["site_status"] != "inconclusivo", score(lead)), reverse=True)[:limite_saida if limite_saida is not None else max(1, min(int(params.get("limite", 30)), 200))]
        maps_source = {str(row.get("place_id") or ""): row for row in rows}
        output = []
        for lead in leads:
            source = maps_source.get(str(lead["place_id"]), {})
            try:
                checklist = json.loads(lead["site_checklist"]) if lead["site_checklist"] else None
            except (json.JSONDecodeError, TypeError):
                checklist = None
            place_id = originais.get(lead["place_id"], lead["place_id"] or source.get("place_id") or None)
            output.append({
                "nome": lead["nome"], "telefone": lead["telefone"], "cidade": lead["cidade"],
                "categoria": lead["categoria"], "endereco": lead["endereco"], "site": lead["site_url"],
                "instagram": lead["instagram_url"], "nota": lead["nota"], "avaliacoes": lead["num_avaliacoes"],
                "placeId": place_id, "linkMaps": link_google_maps(lead["nome"], lead["endereco"], lead["cidade"], place_id),
                "siteStatus": lead["site_status"], "siteProblemas": lead["site_problemas"],
                "siteChecklist": checklist, "score": None if lead["site_status"] == "inconclusivo" else score(lead), "origem": "leadtrack",
                "query": lead["query_origem"],
            })
        qualified = counts["novos_sem_site"] + counts["novos_site_ruim"]
        metrics = {
            "capturados": brutos if params.get("modo") == "mapa" else counts["total_no_csv"] + descartados_localizacao, "qualificados": qualified,
            "descartadosLocalizacao": descartados_localizacao,
            "descartados": counts["descartados_por_site_ok"] + counts["descartados_nota_baixa"] + counts["descartados_sem_telefone"] + descartados_localizacao,
            "limiteDeAnalise": len(rows), "fonte": fonte,
        }
        return output, metrics



class AreasFalharam(RuntimeError):
    pass


def salvar_checkpoint(job, cp):
    # Repetir a mesma gravação é seguro se a resposta se perder.
    for tentativa in range(3):
        try:
            result = api(f"/api/interno/captura/trabalhos/{job['id']}/progresso",
                         {"tentativa": job["tentativa"], "checkpoint": cp}, timeout=45)
            if not result or not result.get("ok"):
                raise RuntimeError("checkpoint_rejected")
            return
        except (requests.ConnectionError, requests.Timeout):
            if tentativa == 2:
                raise
            time.sleep(2 ** tentativa)


def capturar_maps(job: dict, config: dict) -> tuple[list[dict], dict]:
    global AREA_PROGRESS
    params = job["entrada"]
    if params.get("modo") != "mapa":
        return capturar_maps_lote(job, config)
    try:
        queries, areas, _ = normalizar_queries(params)
    except (ValueError, TypeError, KeyError):
        raise AreasFalharam("Parâmetros de captura inválidos.")
    fonte = params.get("fonte") or config.get("fonte") or "scraper"
    config_error = None
    if fonte not in ("scraper", "places") or (fonte == "places" and not config.get("placesApiKey")):
        config_error = "configuracao_invalida"
    if fonte == "scraper" and job["tentativa"] <= 3:
        try:
            scraper_bin()
        except RuntimeError:
            config_error = "scraper_indisponivel"
    checkpoints = dict(job.get("checkpoints") or {})
    if any(cp.get("erro") in ("http_401", "http_403") for cp in checkpoints.values()):
        config_error = "credenciais_recusadas"
    if checkpoints:
        event("capture.job.resumed", capture_id=safe_id(job["id"]), area_count=len(areas))
    try:
        for indice, area in enumerate(areas):
            # A posição é estável nos parâmetros imutáveis da captura.
            area_id = identidade_area(indice, area)
            cp = checkpoints.get(area_id)
            if cp and cp["estado"] in ("concluida", "falhou", "ignorada"):
                continue
            fields = dict(capture_id=safe_id(job["id"]), area_id=area_id,
                          group_index=indice + 1, group_count=len(areas), source=fonte)
            base = dict(areaId=area_id, indice=indice, rotulo=area["rotulo"], resultados=[])
            tentativas = cp["tentativas"] if cp else 0
            # Um reinício consome a tentativa que já havia sido iniciada.
            if config_error or job["tentativa"] > 3 or tentativas >= 3:
                cp = dict(base, estado="ignorada", tentativas=tentativas,
                          erro=config_error or "interrompida")
                salvar_checkpoint(job, cp)
                checkpoints[area_id] = cp
                event("capture.area.failed", True, **fields, attempt=tentativas, error_code=cp["erro"])
                continue
            if cp and cp["estado"] == "retry":
                time.sleep(atraso_retry(tentativas))
            while tentativas < 3:
                tentativas += 1
                cp = dict(base, estado="executando", tentativas=tentativas)
                salvar_checkpoint(job, cp)
                checkpoints[area_id] = cp
                AREA_PROGRESS = (sum(x["estado"] in ("concluida", "falhou", "ignorada") for x in checkpoints.values()), len(areas))
                progresso(job["id"], "captura", f"Área {indice + 1}/{len(areas)}: {area['rotulo']} (tentativa {tentativas}).")
                started = time.monotonic()
                event("capture.area.started", **fields, attempt=tentativas)
                # Orçamento fixo e justo: a soma nunca ultrapassa MAX_CANDIDATOS.
                teto = MAX_CANDIDATOS // len(areas) + int(indice < MAX_CANDIDATOS % len(areas))
                lote = dict(job, entrada=dict(params, areas=[area]))
                try:
                    leads, metricas = capturar_maps_lote(lote, config, teto=teto, limite_saida=teto)
                except Exception as error:
                    codigo, transitorio, retry_after = codigo_falha(error)
                    retry = transitorio and tentativas < 3
                    cp = dict(base, estado="retry" if retry else "falhou", tentativas=tentativas, erro=codigo)
                    salvar_checkpoint(job, cp)
                    checkpoints[area_id] = cp
                    event("capture.area.retry" if retry else "capture.area.failed", True, **fields,
                          attempt=tentativas, duration_ms=round((time.monotonic()-started)*1000), error_code=codigo)
                    if retry:
                        time.sleep(atraso_retry(tentativas, retry_after))
                        continue
                    # Credenciais recusadas são globais; não insistir em outras áreas.
                    if codigo in ("http_401", "http_403"):
                        config_error = "credenciais_recusadas"
                    break
                else:
                    cp = dict(base, estado="concluida", tentativas=tentativas, resultados=leads,
                              metricas={k: metricas[k] for k in ("capturados", "qualificados", "descartados", "limiteDeAnalise")})
                    salvar_checkpoint(job, cp)
                    checkpoints[area_id] = cp
                    event("capture.area.completed", **fields, attempt=tentativas,
                          duration_ms=round((time.monotonic()-started)*1000), result_count=len(leads))
                    break
            AREA_PROGRESS = (sum(x["estado"] in ("concluida", "falhou", "ignorada") for x in checkpoints.values()), len(areas))
            progresso(job["id"], "captura", f"Área {indice + 1}/{len(areas)} processada.")
        leads, metrics = consolidar(checkpoints, areas, int(params.get("limite", 30)))
        AREA_PROGRESS = None
        progresso(job["id"], "consolidacao", "Consolidando áreas processadas.", len(areas), len(areas), capturados=metrics["capturados"])
        if not any(x["estado"] == "concluida" for x in checkpoints.values()):
            raise AreasFalharam(metrics["aviso"] or "Todas as áreas falharam.")
        if metrics["aviso"]:
            event("capture.job.partial_success", capture_id=safe_id(job["id"]), area_count=len(areas),
                  completed_count=sum(x["estado"] == "concluida" for x in checkpoints.values()))
        return leads, metrics
    finally:
        AREA_PROGRESS = None


def classificar_perfil(perfil: dict, nicho: str | None) -> dict:
    comments = perfil.get("comentarios", [])
    comments_text = "\n".join(f'- "{str(comment)[:500]}"' for comment in comments[:5]) or "(nenhum comentário capturado)"
    contexto = (
        f'O usuário procura especificamente leads do nicho "{nicho}". Priorize esse nicho e rebaixe perfis claramente fora dele.'
        if nicho else "Priorize donos de pequenos negócios locais ou profissionais autônomos sem site próprio aparente."
    )
    system = """Você qualifica perfis do Instagram que comentaram em posts para uma operação brasileira que vende criação de sites. Responda somente JSON com as chaves prioridade (alta, media, baixa ou descartado), nicho, justificativa (1-2 frases) e sugestao_dm (2-4 frases casuais em primeira pessoa, somente para prioridade alta ou media). Descarte apenas perfis sem indício de negócio real."""
    prompt = f"""{contexto}\n\nUsername: @{perfil.get('username')}\nNome: {perfil.get('full_name') or 'não informado'}\nBio: {perfil.get('biography') or 'não informada'}\nSeguidores: {perfil.get('seguidores') or 0}\nConta comercial: {'sim' if perfil.get('is_business_account') else 'não'}\nComentários no post:\n{comments_text}"""
    return api("/api/interno/captura/classificar", {"sistema": system, "prompt": prompt, "perfil": perfil})


def capturar_instagram(job: dict) -> tuple[list[dict], dict]:
    params = job["entrada"]
    post_url = params.get("postUrl", "")
    parsed = urlparse(post_url)
    if parsed.hostname not in {"instagram.com", "www.instagram.com", "m.instagram.com"}:
        raise ValueError("Informe o link público de um post do Instagram.")
    DATA_DIR.joinpath("instagram", "sessao").mkdir(parents=True, exist_ok=True)
    DATA_DIR.joinpath("instagram", "comentarios").mkdir(parents=True, exist_ok=True)
    progress = lambda stage, message, current=0, total=0: progresso(job["id"], stage, message, current, total)
    progress("comentarios", "Buscando comentários do post…")
    comments_file = raspar_comentarios.raspar_comentarios(post_url)
    comentarios_data = json.loads(comments_file.read_text(encoding="utf-8"))
    comentarios_brutos = comentarios_data.get("comentarios", [])
    limite_perfis = max(1, min(int(params.get("limite", 200)), 500))
    autores = list(dict.fromkeys(
        str(comment.get("username") or "").strip()
        for comment in comentarios_brutos
        if str(comment.get("username") or "").strip()
    ))[:limite_perfis]
    autores_selecionados = set(autores)
    comentarios_data["comentarios"] = [
        comment for comment in comentarios_brutos
        if str(comment.get("username") or "").strip() in autores_selecionados
    ]
    comments_file.write_text(json.dumps(comentarios_data, ensure_ascii=False, indent=2), encoding="utf-8")
    profiles_file = comments_file.with_name(comments_file.stem + "_enriquecido.json")
    interruption = None
    try:
        enriquecer_perfis.enriquecer_perfis(
            comments_file,
            callback_progresso=lambda i, total, username: progress("perfis", f"Enriquecendo @{username}.", i, total),
        )
    except enriquecer_perfis.AnaliseInterrompida as error:
        interruption = str(error)
    data = json.loads(profiles_file.read_text(encoding="utf-8")) if profiles_file.exists() else {"perfis": []}
    profiles = data.get("perfis", [])
    leads = []
    descartados = 0
    total = len(profiles)
    for index, profile in enumerate(profiles, start=1):
        username = str(profile.get("username") or "").strip().lstrip("@")
        if not username or profile.get("is_private") or profile.get("erro"):
            descartados += 1
            continue
        external = str(profile.get("external_url") or "").lower()
        if external and not any(x in external for x in ("linktr.ee", "bio.site", "linkin.bio", "beacons.ai", "campsite.bio", "solo.to", "linkbio.co", "instagram.com")):
            descartados += 1
            continue
        priority = None
        niche = ""
        reason = ""
        dm = ""
        try:
            classification = classificar_perfil(profile, params.get("nichoAlvo"))
            priority = classification.get("prioridade")
            niche = classification.get("nicho") or ""
            reason = classification.get("justificativa") or ""
            dm = classification.get("sugestao_dm") or ""
        except Exception as error:
            interruption = f"A classificação por IA parou em @{username}; foram mantidos os perfis já classificados. Confira a conexão de IA: {error}"
            break
        leads.append({
            "nome": profile.get("full_name") or f"@{username}",
            "instagram": f"https://www.instagram.com/{username}/", "cidade": None,
            "categoria": niche or params.get("nichoAlvo"), "site": None,
            "siteStatus": None, "siteProblemas": None, "siteChecklist": None,
            "nota": None, "avaliacoes": None, "placeId": None, "linkMaps": None,
            "score": {"alta": 90, "media": 65, "baixa": 35, "descartado": 0}.get(priority),
            "prioridade": priority, "justificativa": reason, "sugestaoDm": dm,
            "seguidores": profile.get("seguidores"), "biografia": profile.get("biography"),
            "comentarios": [str(comment)[:2000] for comment in profile.get("comentarios", [])[:100]], "origem": "instagram",
        })
        if priority == "descartado":
            descartados += 1
        progress("classificacao", f"Classificando @{username}.", index, total)
    qualificados = sum(lead.get("prioridade") != "descartado" for lead in leads)
    metrics = {
        "capturados": len(comentarios_brutos),
        "qualificados": qualificados, "descartados": descartados,
        "aviso": interruption,
    }
    return leads, metrics


def process_job(job: dict):
    global WORK_ATTEMPT
    WORK_ATTEMPT = job["tentativa"]
    started = time.monotonic()
    record = {"capture_id": safe_id(job.get("id")), "channel": job.get("canal") if job.get("canal") in ("MAPS", "INSTAGRAM") else "other", "source": (job.get("config") or {}).get("fonte") if (job.get("config") or {}).get("fonte") in ("scraper", "places") else None}
    failed = False
    stop = threading.Event()
    heartbeat = iniciar_heartbeat(job["id"], job["tentativa"], stop)
    try:
        with LOCK:
            if job["canal"] == "MAPS":
                leads, metrics = capturar_maps(job, job.get("config") or {})
            else:
                leads, metrics = capturar_instagram(job)
        record.update({"result_count": len(leads), **{k: v for k, v in metrics.items() if k in ("capturados", "qualificados", "descartados", "descartadosLocalizacao", "importados") and isinstance(v, (int, float))}})
        for tentativa_envio in range(3):
            try:
                api(f"/api/interno/captura/trabalhos/{job['id']}/concluir", {"tentativa": job["tentativa"], "resultados": leads, **metrics}, timeout=270)
                break
            except (requests.ConnectionError, requests.Timeout):
                if tentativa_envio == 2:
                    raise
                time.sleep(2 ** tentativa_envio)
    except Exception as error:
        failed = True
        record["error"] = error_info(error)
        try:
            # Uma falha de transporte/checkpoint/importação deve deixar o trabalho
            # recuperável; a fila retomará após expirar o heartbeat.
            if job["entrada"].get("modo") != "mapa" or isinstance(error, AreasFalharam):
                mensagem = str(error)[:500] if isinstance(error, AreasFalharam) else error_info(error)["code"]
                api(f"/api/interno/captura/trabalhos/{job['id']}/falhar", {"tentativa": job["tentativa"], "mensagem": mensagem})
        except Exception as report_error:
            record["report_error"] = error_info(report_error)
    finally:
        stop.set()
        heartbeat.join(timeout=1)
        event("capture.job.completed", failed, duration_ms=round((time.monotonic() - started) * 1000), **record)


def poll_jobs():
    while True:
        try:
            job = api("/api/interno/captura/trabalhos/proximo", timeout=10)
            if job and job.get("trabalho"):
                process_job(job["trabalho"])
                continue
        except Exception as error:
            event("capture.queue.failed", True, error=error_info(error))
        time.sleep(3)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # response events below avoid raw URLs and client IPs

    def respond(self, status: int, body: dict):
        payload = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)
        if status >= 400 or self.command != "GET":
            event("http.request.completed", status >= 400, request_id=str(uuid.uuid4()), method=self.command, path=self.path if self.path in ("/saude", "/sessao-instagram", "/teste") else "/unmatched", status_code=status, error={"code": f"http_{status}"} if status >= 400 else None)

    def do_GET(self):
        if self.path == "/saude":
            return self.respond(200, {"ok": True})
        if self.path == "/sessao-instagram":
            if self.headers.get("Authorization") != f"Bearer {TOKEN}" or not TOKEN:
                return self.respond(401, {"erro": "nao_autorizado"})
            sessions = list((DATA_DIR / "instagram" / "sessao").glob("session-*.json"))
            return self.respond(200, {"temSessao": bool(sessions)})
        self.respond(404, {"erro": "rota_inexistente"})

    def do_POST(self):
        if self.headers.get("Authorization") != f"Bearer {TOKEN}" or not TOKEN:
            return self.respond(401, {"erro": "nao_autorizado"})
        if self.path == "/teste":
            return self.respond(200, {"ok": True})
        if self.path != "/sessao-instagram":
            return self.respond(404, {"erro": "rota_inexistente"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > 2_000_000:
                return self.respond(413, {"erro": "arquivo_invalido"})
            data = json.loads(self.rfile.read(size))
            filename = Path(str(data.get("filename", ""))).name
            if not filename.startswith("session-") or not filename.endswith(".json"):
                return self.respond(400, {"erro": "arquivo_de_sessao_invalido"})
            payload = json.loads(data.get("conteudo", ""))
            if not isinstance(payload, dict):
                return self.respond(400, {"erro": "arquivo_de_sessao_invalido"})
            directory = DATA_DIR / "instagram" / "sessao"
            directory.mkdir(parents=True, exist_ok=True)
            path = directory / filename
            path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            return self.respond(200, {"ok": True, "arquivo": filename})
        except (ValueError, TypeError, json.JSONDecodeError) as error:
            return self.respond(400, {"erro": str(error)})
        except Exception as error:
            event("instagram.session.failed", True, error=error_info(error))
            return self.respond(500, {"erro": "erro_interno"})


if __name__ == "__main__":
    if not TOKEN:
        raise SystemExit("CAPTURA_TOKEN (ou RASTRO_TOKEN) é obrigatório.")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    threading.Thread(target=poll_jobs, name="garimpo-poller", daemon=True).start()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    event("system.started", port=PORT)
    server.serve_forever()
