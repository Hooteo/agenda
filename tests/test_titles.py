import httpx
import pytest
from test_app import A

from app import titles


def page(index, label, about, links):
    terms = {"label": [label], "description": [about]} if label else {}
    return {"title": f"Q{index}", "index": index, "pageprops": {"wb-sitelinks": str(links)}, "entityterms": terms}


PAGES = [page(1, "La vita davanti a sé", "film del 2020 diretto da Edoardo Ponti", 20),
         page(2, "La vita è bella", "film del 1979 diretto da Grigori Chukhraj", 14),
         page(3, "La vita è bella", "film del 1997 diretto da Roberto Benigni", 80), page(4, "", "", 3)]


@pytest.fixture
def web(monkeypatch):
    calls, down = [], set()

    def get(url, params=None, **_):
        calls.append(params)
        req = httpx.Request("GET", url)
        if any(d in url for d in down):
            raise httpx.ConnectError("spento", request=req)
        if "openlibrary" in url:
            return httpx.Response(200, request=req, json={"docs": [
                {"title": "Le otto montagne", "author_name": ["Paolo Cognetti"], "first_publish_year": y} for y in (2016, 2017)]})
        if params["action"] == "wbgetentities":
            return httpx.Response(200, request=req, json={"entities": {"Q4": {"labels": {"it": {"value": "Vita bella bella"}}}}})
        pages = [page(1, "Le otto montagne", "romanzo di Paolo Cognetti", 9)] if "Q7725634" in params["gsrsearch"] else PAGES
        return httpx.Response(200, request=req, json={"query": {"pages": pages}})

    monkeypatch.setattr(titles.httpx, "get", get)
    titles.wikidata.cache_clear()
    titles.openlibrary.cache_clear()
    yield calls, down
    titles.wikidata.cache_clear()
    titles.openlibrary.cache_clear()


def test_ricerca_film(people, web):
    c = people(A)
    found = c.get("/api/media/search", params={"type": "film", "q": "vita OR BELL"}).json()
    assert " or (bell OR bell*) " in web[0][0]["gsrsearch"]  # niente operatori scritti da chi cerca
    found = c.get("/api/media/search", params={"type": "film", "q": "La vita e bell"}).json()
    assert [(f["year"], f["creator"]) for f in found[:2]] == [("1997", "Roberto Benigni"), ("1979", "Grigori Chukhraj")]
    assert "Vita bella bella" in [f["title"] for f in found]
    n = len(web[0])
    c.get("/api/media/search", params={"type": "film", "q": "la vita e bell"})
    assert len(web[0]) == n  # già cercato


def test_ricerca_libri_e_guasti(people, web):
    c = people(A)
    q = {"type": "libro", "q": "otto montagne"}
    assert [(f["title"], f["creator"]) for f in c.get("/api/media/search", params=q).json()] == [("Le otto montagne", "Paolo Cognetti")]
    titles.wikidata.cache_clear()
    web[1].add("wikidata")
    assert len(c.get("/api/media/search", params=q).json()) == 1
    assert c.get("/api/media/search", params={"type": "serie", "q": "dark"}).status_code == 503
    assert c.get("/api/media/search", params={"type": "altro", "q": "dark"}).status_code == 422
