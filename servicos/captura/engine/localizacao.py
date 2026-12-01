"""Validação geográfica para a captura textual de leads brasileiros."""
import re
import unicodedata

_UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split()


def _norm(text):
    return "".join(c for c in unicodedata.normalize("NFKD", str(text or "").casefold())
                   if not unicodedata.combining(c)).strip()


def _localidade(text):
    text = re.sub(r",?\s*\b(?:brasil|brazil)\s*$", "", text.strip(), flags=re.I).strip(" ,")
    parts = re.split(r"\s*[,–-]\s*", text)
    uf = parts[-1].upper() if len(parts) > 1 and parts[-1].upper() in _UFS else None
    cidade = ", ".join(parts[:-1]) if uf else text
    if not cidade:
        raise ValueError("Informe a cidade da busca.")
    # São Paulo sem UF é a capital; outras cidades podem informar a UF.
    if _norm(cidade) == "sao paulo" and not uf:
        uf = "SP"
    return cidade, uf


def preparar_busca_textual(query, cidade_padrao=None):
    """Retorna consulta completa, município e UF, preservando cidade explícita."""
    partes = re.split(r"\s+em\s+", query.strip(), flags=re.I)
    if len(partes) > 1:
        nicho, local = " em ".join(partes[:-1]).strip(), partes[-1].strip()
    elif cidade_padrao:
        nicho, local = query.strip(), str(cidade_padrao).strip()
    elif "," in query:
        nicho, local = (p.strip() for p in query.split(",", 1))
    else:
        raise ValueError("Informe o nicho e a cidade (ex.: pet shop em São Paulo, SP).")
    if not nicho or not local:
        raise ValueError("Informe o nicho e a cidade da busca.")
    cidade, uf = _localidade(local)
    destino = f"{cidade}, {uf}" if uf else cidade
    return f"{nicho} em {destino}, Brasil", cidade, uf


def endereco_corresponde(endereco, cidade, uf=None):
    """Aceita evidência positiva de município brasileiro no endereço original.

    Não infere país pela consulta ou pelo telefone. Exige cidade seguida da UF
    (ou cidade como componente e país explícito quando a UF não foi informada).
    """
    texto = _norm(endereco)
    if not texto:
        return False
    partes = [p.strip() for p in texto.split(",") if p.strip()]
    brasil = bool(partes and partes[-1] in ("brasil", "brazil"))
    if brasil:
        partes.pop()
    # CEP brasileiro pode aparecer depois da cidade/UF.
    if partes and re.fullmatch(r"\d{5}-?\d{3}", partes[-1]):
        partes.pop()
    if not partes:
        return False
    cidade_norm = _norm(cidade)
    uf_pattern = "|".join(x.lower() for x in _UFS)
    alvo = re.escape(cidade_norm)
    match = re.fullmatch(rf"{alvo}\s*[-–]\s*({uf_pattern})(?:\s+\d{{5}}-?\d{{3}})?", partes[-1])
    if not match and len(partes) >= 2:
        match = re.fullmatch(rf"({uf_pattern})(?:\s+\d{{5}}-?\d{{3}})?", partes[-1]) if partes[-2] == cidade_norm else None
    if match:
        return not uf or match.group(1) == uf.lower()
    return brasil and not uf and partes[-1] == cidade_norm


def telefone_estrangeiro(telefone):
    """Não confundir DDI explícito estrangeiro com DDD brasileiro."""
    texto = str(telefone or "").strip()
    digitos = re.sub(r"\D", "", texto)
    return ((texto.startswith("+") and not digitos.startswith("55"))
            or texto.startswith("00"))
