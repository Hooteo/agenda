"""Ricerca di film, serie e libri su Wikidata e Open Library: gratuiti, senza registrazione né chiavi.

Le richieste partono dal server: fuori arriva solo il titolo cercato, mai chi lo cerca.
"""
import logging
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import httpx
from fastapi import HTTPException

log = logging.getLogger("agenda.titles")
WIKIDATA = "https://www.wikidata.org/w/api.php"
OPENLIBRARY = "https://openlibrary.org/search.json"
HEADERS = {"User-Agent": "agenda-diario/1.0 (self-hosted)"}
MAX_RESULTS = 8
# Che cosa è, secondo Wikidata
KINDS = {
    "film": ("Q11424", "Q24869", "Q202866", "Q506240", "Q93204", "Q18011172"),  # film, anche d'animazione, TV, documentari
    "serie": ("Q5398426", "Q1259759", "Q63952888", "Q581714", "Q117467246"),  # serie, miniserie, anime, animazione
    "libro": ("Q7725634", "Q47461344", "Q571", "Q8261", "Q277759", "Q1667921", "Q725377", "Q8274", "Q21198342"),  # libri, saghe, fumetti
}
BY = {"film": re.compile(r"\bdirett[oa] da (.+)$"), "serie": re.compile(r"\bcreata da (.+)$"),
      "libro": re.compile(r"\b(?:di|da) ((?:[A-Z]\.|[A-ZÀ-Þ]).+)$")}


def plain(text: str) -> list[str]:
    """Parole minuscole e senza accenti: "La vita è bella" -> la, vita, e, bella."""
    text = unicodedata.normalize("NFKD", text.lower())
    return re.findall(r"\w+", "".join(c for c in text if not unicodedata.combining(c)))


def fetch(url: str, **params) -> dict:
    r = httpx.get(url, params=params, headers=HEADERS, timeout=6)
    r.raise_for_status()
    return r.json()


@lru_cache(maxsize=300)
def wikidata(kind: str, words: tuple[str, ...]) -> list[dict]:
    *first, last = words
    # L'ultima parola può essere ancora a metà
    text = " ".join([*first, f"({last} OR {last}*)" if len(last) > 1 else last])
    data = fetch(WIKIDATA, action="query", format="json", formatversion=2, generator="search", gsrnamespace=0, gsrlimit=30,
                 gsrsearch=f"{text} haswbstatement:" + "|".join(f"P31={q}" for q in KINDS[kind]),
                 prop="pageprops|entityterms", ppprop="wb-sitelinks", wbetlanguage="it", wbetterms="label|description", uselang="it")
    found = []
    for p in data.get("query", {}).get("pages", []):
        terms = p.get("entityterms", {})
        found.append({"id": p["title"], "title": terms.get("label", [""])[0], "about": terms.get("description", [""])[0],
                      "fame": int(p.get("pageprops", {}).get("wb-sitelinks", 0)), "index": p.get("index", 99)})
    # I titoli uguali in tutte le lingue a volte non hanno la voce italiana
    if missing := [f["id"] for f in found if not f["title"] and f["fame"]]:
        try:
            names = fetch(WIKIDATA, action="wbgetentities", format="json", formatversion=2, ids="|".join(missing),
                          props="labels", languages="it", languagefallback=1).get("entities", {})
        except (httpx.HTTPError, ValueError):
            names = {}
        for f in found:
            f["title"] = f["title"] or names.get(f["id"], {}).get("labels", {}).get("it", {}).get("value", "")
    found = [f for f in found if f["title"]]

    def rank(f):
        title = plain(f["title"])
        hit = all(any(t.startswith(w) for t in title) for w in words)
        return (not hit, -f["fame"] if hit else f["index"])

    out = []
    for f in sorted(found, key=rank):
        by = BY[kind].search(f["about"])
        year = re.search(r"\b(1[89]|20)\d\d\b", f["about"])
        out.append({"title": f["title"][:300], "creator": by[1][:200] if by else "", "year": year[0] if year else "", "about": f["about"][:200]})
    return out


@lru_cache(maxsize=300)
def openlibrary(words: tuple[str, ...]) -> list[dict]:
    data = fetch(OPENLIBRARY, q=" ".join(words), lang="it", limit=MAX_RESULTS, fields="title,author_name,first_publish_year")
    return [{"title": d["title"][:300], "creator": ", ".join(d.get("author_name", [])[:2])[:200],
             "year": str(d.get("first_publish_year") or ""), "about": ""} for d in data.get("docs", []) if d.get("title")]


def search(kind: str, text: str) -> list[dict]:
    words = tuple(plain(text))
    if not words:
        return []
    jobs = [lambda: wikidata(kind, words)] + ([lambda: openlibrary(words)] if kind == "libro" else [])
    lists = []
    with ThreadPoolExecutor(len(jobs)) as pool:
        for job in [pool.submit(j) for j in jobs]:
            try:
                lists.append(job.result())
            except (httpx.HTTPError, ValueError):
                log.warning("Ricerca dei titoli non riuscita", exc_info=True)
    if not lists:
        raise HTTPException(503, "La ricerca non risponde: riprova tra poco, oppure scrivi tu il titolo")
    if kind == "libro":  # Un risultato per servizio, a turno
        found = [x for i in range(30) for some in lists for x in some[i:i + 1]]
    else:
        found = lists[0]
    # Lo stesso libro compare spesso in più edizioni; due film omonimi hanno invece anni diversi
    unique = {}
    for x in found:
        author = plain(x["creator"])[-1:] if kind == "libro" else [x["year"], x["creator"]]
        unique.setdefault((*plain(x["title"]), "|", *author), x)
    return list(unique.values())[:MAX_RESULTS]
