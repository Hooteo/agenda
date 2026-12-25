"""Backup manuale: python -m app.backup"""
from .db import backup

if __name__ == "__main__":
    print(f"Backup creato: {backup()}")
