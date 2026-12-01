"""Caminhos dos recursos do projeto e dos dados graváveis do app."""

import os
from pathlib import Path

DIR_RECURSOS = Path(__file__).parent
# Em container, mantenha os dados fora da imagem para que um volume possa
# persistir banco, backups, logs e sessões entre recriações.
DIR_DADOS = Path(os.environ.get("PROSPECCAO_DATA_DIR", str(DIR_RECURSOS)))


def caminho_recurso(*partes):
    """Caminho de um recurso read-only distribuído junto com o app."""
    return DIR_RECURSOS.joinpath(*partes)


def caminho_dados(*partes, criar_pai=False):
    """Caminho de um arquivo/pasta de dados do usuário (sempre gravável).

    Com criar_pai=True, garante que o diretório pai exista antes de devolver —
    útil pra quem vai abrir o arquivo pra escrita logo em seguida.
    """
    caminho = DIR_DADOS.joinpath(*partes)
    if criar_pai:
        caminho.parent.mkdir(parents=True, exist_ok=True)
    return caminho


def garantir_pastas_de_dados():
    """Cria a estrutura de pastas graváveis (chamado no startup do app)."""
    DIR_DADOS.mkdir(parents=True, exist_ok=True)
    for sub in ("backups", "saidas", "logs", Path("instagram") / "sessao", Path("instagram") / "comentarios"):
        (DIR_DADOS / sub).mkdir(parents=True, exist_ok=True)
