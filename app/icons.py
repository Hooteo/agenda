"""Icone cercate su Iconify (gratuito, senza registrazione) e conservate nel database quando vengono scelte.

Le richieste partono dal server: a Iconify arriva solo la parola cercata, mai chi la cerca.
"""
import logging
import re
import unicodedata
from functools import lru_cache

import httpx
from fastapi import HTTPException

from .icon_words import WORDS

log = logging.getLogger("agenda.icons")
URL = "https://api.iconify.design"
# Raccolte con licenza MIT o Apache 2.0; prima quelle a colori.
SETS = ("fluent-emoji-flat", "flat-color-icons", "tabler", "mdi")
NAME = re.compile(rf"({'|'.join(SETS)}):[a-z0-9]+(-[a-z0-9]+)*")
SKIN = re.compile(r"^fluent.*-(light|medium|dark)$")  # varianti di carnagione: sarebbero cinque copie
MAX_RESULTS, MAX_SVG = 48, 60_000


def fetch(path: str, **params) -> dict:
    try:
        r = httpx.get(f"{URL}/{path}", params=params, timeout=6)
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError, ValueError):
        log.warning("Iconify non risponde", exc_info=True)
        raise HTTPException(503, "La ricerca delle icone non risponde: riprova tra poco")


def translate(text: str) -> list[str]:
    """Iconify capisce solo l'inglese. Le parole sconosciute passano così come sono."""
    text = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    text = " ".join(re.findall(r"[a-z0-9]+", text))
    terms = []
    for word in dict.fromkeys([text, *text.split()]):
        # Prova anche il singolare: cani -> cane, scarpe -> scarpa
        forms = [word] + ([word[:-1] + v for v in "oea"] if word[-1:] in ("i", "e") else [])
        if found := next((WORDS[f] for f in forms if f in WORDS), None):
            terms += found.split(",")
            if word == text:
                break
    return list(dict.fromkeys(terms or [text]))[:4] if text else []


def download(names: list[str]) -> dict[str, str]:
    """Nome -> SVG. currentColor resta tale: il colore lo decide la pagina."""
    out = {}
    for prefix in SETS:
        wanted = [n.split(":")[1] for n in names if n.startswith(prefix + ":")]
        if not wanted:
            continue
        data = fetch(f"{prefix}.json", icons=",".join(wanted))
        for name in wanted:
            source = data.get("aliases", {}).get(name, {}).get("parent", name)
            icon = data.get("icons", {}).get(source)
            if not icon:
                continue
            w, h = (icon.get(k) or data.get(k) or 16 for k in ("width", "height"))
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{icon.get("left", 0)} {icon.get("top", 0)} {w} {h}">'
                   f'{icon["body"]}</svg>')
            if len(svg) <= MAX_SVG:
                out[f"{prefix}:{name}"] = svg
    return out


def relevant(names: list[str], term: str) -> list[str]:
    """Iconify cerca anche dentro le parole: con "tooth" (dente) trova "bluetooth"."""
    good = [n for n in names if all(any(part.startswith(w) for part in n.split(":")[1].split("-")) for w in term.split())]
    return good or names


@lru_cache(maxsize=300)
def search(text: str) -> dict[str, str]:
    lists = [relevant(fetch("search", query=t, limit=96, prefixes=",".join(SETS)).get("icons", []), t)
             for t in translate(text)]
    # Un risultato per termine a turno, così il primo termine non occupa tutto lo spazio.
    mixed = [n for i in range(96) for found in lists for n in found[i:i + 1] if NAME.fullmatch(n)]
    names = sorted(dict.fromkeys(n for n in mixed if not SKIN.search(n)), key=lambda n: n.split(":")[0] in ("tabler", "mdi"))[:MAX_RESULTS]
    svgs = download(names)
    return {n: svgs[n] for n in names if n in svgs}


def keep(db, name: str) -> None:
    """Conserva l'icona scelta: da qui in poi Iconify non serve più per mostrarla."""
    if db.execute("SELECT 1 FROM icons WHERE name = ?", (name,)).fetchone():
        return
    svg = download([name]).get(name)
    if not svg:
        raise HTTPException(422, "Icona non trovata: scegline un'altra")
    db.execute("INSERT OR IGNORE INTO icons VALUES (?, ?)", (name, svg))


def stored(db, rows: list[dict]) -> dict[str, str]:
    """Le immagini che servono a mostrare queste etichette."""
    names = sorted({r["icon"] for r in rows if ":" in r["icon"]})
    return {r["name"]: r["svg"] for r in db.execute(
        f"SELECT * FROM icons WHERE name IN ({','.join('?' * len(names))})", names)}
