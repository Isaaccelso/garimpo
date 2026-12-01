"""Create a local Instagram session file for upload to the capture service.

Usage: python servicos/captura/instagram/login.py <username>
"""

import getpass
import os
import sys
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parents[1]
os.environ.setdefault("PROSPECCAO_DATA_DIR", str(SERVICE_DIR / "dados"))
sys.path.insert(0, str(SERVICE_DIR / "engine"))

from instagrapi import Client  # noqa: E402
from instagrapi.exceptions import TwoFactorRequired  # noqa: E402
from paths import DIR_DADOS  # noqa: E402

SESSION_DIR = DIR_DADOS / "instagram" / "sessao"


def main() -> None:
    if len(sys.argv) != 2:
        print("Uso: python servicos/captura/instagram/login.py <seu_usuario>")
        raise SystemExit(1)

    username = sys.argv[1]
    password = getpass.getpass(f"Senha do Instagram para {username}: ")
    client = Client()
    try:
        client.login(username, password)
    except TwoFactorRequired:
        code = input("Código de verificação (2FA): ").strip()
        client.login(username, password, verification_code=code)

    SESSION_DIR.mkdir(parents=True, exist_ok=True)
    path = SESSION_DIR / f"session-{username}.json"
    client.dump_settings(path)
    print(f"Login concluído. Envie este arquivo na tela Captura de leads: {path}")


if __name__ == "__main__":
    main()
