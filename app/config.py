"""Configurazione letta dalle variabili d'ambiente (vedi .env.example)."""
import os
import secrets
from pathlib import Path
from urllib.parse import urlparse

DATA_DIR = Path(os.getenv("DATA_DIR", "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "agenda.db"

BASE_URL = os.getenv("BASE_URL", "http://localhost:8000").rstrip("/")
IS_HTTPS = BASE_URL.startswith("https://")
LOCAL_HOSTS = {"localhost", "127.0.0.1"}
IS_LOCAL = urlparse(BASE_URL).hostname in LOCAL_HOSTS

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
ADMIN_EMAILS = {e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()}

TIMEZONE = os.getenv("TZ") or "Europe/Rome"
BACKUP_KEEP = int(os.getenv("BACKUP_KEEP") or 14)

# Accesso di prova senza Google: ammesso solo se BASE_URL è localhost.
DEV_LOGIN = os.getenv("DEV_LOGIN", "0") == "1"
if DEV_LOGIN and not IS_LOCAL:
    raise RuntimeError("DEV_LOGIN=1 è permesso solo con BASE_URL su localhost")
if not IS_HTTPS and not IS_LOCAL:
    raise RuntimeError("BASE_URL deve iniziare con https:// (http è ammesso solo su localhost)")


def secret_key() -> str:
    """Usa SECRET_KEY se impostata, altrimenti ne genera una e la conserva in DATA_DIR."""
    if key := os.getenv("SECRET_KEY", "").strip():
        return key
    path = DATA_DIR / "secret_key"
    if not path.exists():
        path.write_text(secrets.token_urlsafe(48))
        path.chmod(0o600)
    return path.read_text().strip()


EXPENSE_CATEGORIES = ["Alimentari", "Casa", "Bollette", "Trasporti", "Salute", "Ristoranti",
                      "Svago", "Abbigliamento", "Abbonamenti", "Altro"]
