from datetime import date

import pytest

from app import api, auth
from app.recurrence import occurrences

A, B, ADMIN = "anna@example.com", "bruno@example.com", "admin@example.com"
JAN = {"start": "2027-01-01", "end": "2027-01-31"}


def cal(c, **rng):
    return c.get("/api/calendar", params=rng or JAN).json()["entries"]


def add(c, text="dentista", day="2027-01-10", **kw):
    r = c.post("/api/entries", json={"text": text, "date": day, **kw})
    assert r.status_code == 201, r.text
    return r.json()["id"]


# --- accesso

def test_serve_accesso(people):
    assert people().get("/api/me").status_code == 401


def test_solo_invitati(people):
    c = people("estraneo@example.com")
    assert c.get("/api/me").status_code == 401


def test_rimozione_immediata(people):
    anna, admin = people(A), people(ADMIN)
    assert anna.get("/api/me").status_code == 200
    assert admin.delete(f"/api/admin/people/{A}").status_code == 204
    assert anna.get("/api/me").status_code == 401


def test_csrf_e_amministrazione(people):
    anna = people(A)
    assert anna.get("/api/admin/people").status_code == 403
    assert anna.post("/api/entries", json={"text": "x", "date": "2027-01-01"},
                     headers={"X-Agenda": ""}).status_code == 403


@pytest.mark.parametrize("info, dest", [
    ({"sub": "g1", "email": "Anna@Example.com", "email_verified": True, "name": "Anna"}, "/"),
    ({"sub": "g1", "email": A, "email_verified": False}, "/?errore=google"),
    ({"sub": "g2", "email": "estraneo@example.com", "email_verified": True}, "/?errore=invito"),
])
def test_ritorno_da_google(people, monkeypatch, info, dest):
    async def token(_):
        return {"userinfo": info}
    monkeypatch.setattr(auth.oauth.google, "authorize_access_token", token)
    c = people()
    assert c.get("/auth/callback", follow_redirects=False).headers["location"] == dest
    assert c.get("/api/me").status_code == (200 if dest == "/" else 401)


# --- calendario

def test_orario_nel_testo(people):
    c = people(A)
    for text in ("15:30 dentista", "9.05 treno", "ore 8:00 scuola", "comprare 2 mele"):
        add(c, text)
    assert [(e["time"], e["title"]) for e in cal(c)] == [
        ("08:00", "scuola"), ("09:05", "treno"), ("15:30", "dentista"), (None, "comprare 2 mele")]


def test_privato_e_condiviso(people):
    anna, bruno = people(A), people(B)
    private, shared = add(anna, "segreto"), add(anna, "cena", shared=True)
    assert [e["title"] for e in cal(bruno)] == ["cena"]
    assert bruno.patch(f"/api/entries/{private}", json={"text": "x"}).status_code == 404
    assert bruno.delete(f"/api/entries/{private}").status_code == 404
    assert bruno.patch(f"/api/entries/{shared}", json={"text": "20:00 cena"}).status_code == 200
    assert bruno.patch(f"/api/entries/{shared}", json={"shared": False}).status_code == 403
    assert bruno.get("/api/search", params={"q": "segreto"}).json() == []


def test_ricorrente(people):
    c = people(A)
    i = add(c, "palestra", "2027-01-04", kind="todo", recur="weekly")
    assert [e["date"][-2:] for e in cal(c)] == ["04", "11", "18", "25"]
    c.patch(f"/api/entries/{i}", json={"done": True, "occurrence": "2027-01-11"})
    assert [e["done"] for e in cal(c)] == [False, True, False, False]
    c.patch(f"/api/entries/{i}", json={"date": "2027-01-20", "occurrence": "2027-01-18"})
    c.delete(f"/api/entries/{i}", params={"occurrence": "2027-01-25"})
    assert [e["date"][-2:] for e in cal(c)] == ["04", "11", "20"]
    assert c.patch(f"/api/entries/{i}", json={"done": True}).status_code == 422


def test_date_ricorrenti():
    d = date
    assert occurrences(d(2027, 1, 31), "monthly", None, d(2027, 2, 1), d(2027, 3, 31)) == [d(2027, 2, 28), d(2027, 3, 31)]
    assert occurrences(d(2024, 2, 29), "yearly", None, d(2027, 1, 1), d(2028, 12, 31)) == [d(2027, 2, 28), d(2028, 2, 29)]
    assert occurrences(d(2027, 1, 1), "biweekly", d(2027, 1, 20), d(2027, 1, 2), d(2027, 2, 28)) == [d(2027, 1, 15)]
    assert occurrences(d(2026, 12, 31), "bimonthly", None, d(2027, 1, 1), d(2027, 6, 30)) == [d(2027, 2, 28), d(2027, 4, 30), d(2027, 6, 30)]
    assert occurrences(d(2026, 10, 5), "quarterly", None, d(2027, 1, 1), d(2027, 4, 30)) == [d(2027, 1, 5), d(2027, 4, 5)]
    assert occurrences(d(2026, 10, 5), "halfyearly", None, d(2027, 1, 1), d(2027, 12, 31)) == [d(2027, 4, 5), d(2027, 10, 5)]
    assert occurrences(d(2027, 5, 1), "daily", None, d(2027, 1, 1), d(2027, 1, 31)) == []


# --- umore e spese

def test_umore(people):
    c = people(A)
    c.put("/api/moods/2026-12-05", json={"score": 2})
    c.put("/api/moods/2027-01-05", json={"score": 3})
    c.put("/api/moods/2027-01-05", json={"score": 5, "note": "bella giornata"})
    assert c.put("/api/moods/2027-01-06", json={"score": 6}).status_code == 422
    assert c.get("/api/moods", params={"month": "2027-01"}).json() == {
        "items": [{"date": "2027-01-05", "score": 5, "note": "bella giornata"}], "prev_avg": 2.0}
    assert people(B).get("/api/moods", params={"month": "2027-01"}).json()["items"] == []


def test_spese(people):
    c, other = people(A), people(B)
    e = {"date": "2027-01-05", "amount_cents": 1250, "category": "Casa"}
    i = c.post("/api/expenses", json=e).json()["id"]
    assert c.post("/api/expenses", json={**e, "amount_cents": -1}).status_code == 422
    assert other.put(f"/api/expenses/{i}", json=e).status_code == 404
    assert other.delete(f"/api/expenses/{i}").status_code == 404
    c.put("/api/budgets", json={"category": "Casa", "amount_cents": 5000})
    data = c.get("/api/expenses", params={"month": "2027-02"}).json()
    assert (data["prev_total"], data["budgets"], data["items"]) == (1250, {"Casa": 5000}, [])


def test_spese_fisse(people, monkeypatch):
    c = people(A)
    monkeypatch.setattr(api, "today", lambda: date(2027, 1, 15))
    c.post("/api/recurring", json={"day": 31, "amount_cents": 70000, "category": "Casa", "note": "affitto"})
    get = lambda m: [x["date"] for x in c.get("/api/expenses", params={"month": m}).json()["items"]]
    assert get("2027-01") == []
    monkeypatch.setattr(api, "today", lambda: date(2027, 3, 1))
    assert (get("2027-01"), get("2027-02"), get("2027-03")) == (["2027-01-31"], ["2027-02-28"], [])
    # una spesa generata e poi eliminata non deve ricomparire
    item = c.get("/api/expenses", params={"month": "2027-01"}).json()["items"][0]
    c.delete(f"/api/expenses/{item['id']}")
    assert get("2027-01") == []


# --- libreria, esportazione, persone, backup

def test_libreria(people):
    c = people(A)
    m = {"type": "serie", "title": "Dark", "status": "doing", "season": 2, "episode": 3}
    i = c.post("/api/media", json=m).json()["id"]
    c.put(f"/api/media/{i}", json={**m, "status": "done", "rating": 5, "finished_on": "2027-01-02"})
    assert c.get("/api/media").json()[0]["rating"] == 5
    assert people(B).delete(f"/api/media/{i}").status_code == 404
    c.put(f"/api/media/{i}", json={**m, "rating": 3.5})
    assert c.get("/api/media").json()[0]["rating"] == 3.5
    for wrong in (0, 3.3, 5.5):
        assert c.put(f"/api/media/{i}", json={**m, "rating": wrong}).status_code == 422


def test_esportazione(people):
    c = people(A)
    c.post("/api/expenses", json={"date": "2027-01-05", "amount_cents": 1250, "category": "Casa", "note": "=1+1"})
    assert "2027-01-05;12,50;Casa;'=1+1" in c.get("/api/export/spese.csv").text
    assert len(c.get("/api/export.json").json()["spese"]) == 1
    assert people(B).get("/api/export.json").json()["spese"] == []


def test_eliminare_dati_persona(people):
    anna, admin = people(A), people(ADMIN)
    add(anna, "segreto")
    add(anna, "cena", shared=True)
    assert admin.delete(f"/api/admin/people/{ADMIN}").status_code == 409
    admin.delete(f"/api/admin/people/{A}", params={"delete_data": True})
    assert A not in [p["email"] for p in admin.get("/api/admin/people").json()]
    admin.post("/api/admin/people", json={"email": A})
    assert [e["title"] for e in cal(people(A))] == ["cena"]


def test_backup(people):
    import sqlite3
    from app.db import backup
    add(people(A), "voce")
    con = sqlite3.connect(backup())
    assert con.execute("SELECT COUNT(*) FROM entries").fetchone()[0] == 1
    con.close()


def test_interfaccia_con_versione(people):
    """Dopo un aggiornamento cambiano gli indirizzi, così nessuna cache mostra file vecchi."""
    import re
    c = people()
    page = c.get("/")
    urls = re.findall(r'(?:src|href)="(/static/[^"]+)"', page.text)
    assert page.headers["cache-control"] == "no-cache" and len(urls) == 5
    for url in urls + [urls[-1].replace("app.js", "util.js")]:
        r = c.get(url)
        assert r.status_code == 200 and "immutable" in r.headers["cache-control"], url
    assert c.get("/static/icon-192.png").headers["cache-control"] == "no-cache"


def test_categorie_di_spesa_personali(people):
    a, b = people(A), people(B)
    base = a.get("/api/me").json()["categories"]
    assert "Alimentari" in base
    i = a.post("/api/categories", json={"name": " Animali "}).json()["id"]
    assert a.get("/api/me").json()["categories"] == [*base, "Animali"] and b.get("/api/me").json()["categories"] == base
    for name in ("animali", "CASA"):
        assert a.post("/api/categories", json={"name": name}).status_code == 409
    assert a.post("/api/categories", json={"name": " "}).status_code == 422
    e = {"date": "2027-01-05", "amount_cents": 1250, "category": "Animali"}
    assert b.post("/api/expenses", json=e).status_code == 422
    assert b.put(f"/api/categories/{i}", json={"name": "x"}).status_code == b.delete(f"/api/categories/{i}").status_code == 404
    x = a.post("/api/expenses", json=e).json()["id"]
    a.put("/api/budgets", json={"category": "Animali", "amount_cents": 5000})
    a.put(f"/api/categories/{i}", json={"name": "Cane"})
    data = lambda: a.get("/api/expenses", params={"month": "2027-01"}).json()
    assert (data()["items"][0]["category"], data()["budgets"]) == ("Cane", {"Cane": 5000})
    # Eliminata la categoria, la spesa resta e si può ancora correggere; non se ne aggiungono altre.
    assert a.delete(f"/api/categories/{i}").status_code == 204
    assert a.put(f"/api/expenses/{x}", json={**e, "category": "Cane", "amount_cents": 900}).status_code == 200
    assert (data()["items"][0]["amount_cents"], data()["budgets"]) == (900, {})
    assert a.post("/api/expenses", json={**e, "category": "Cane"}).status_code == 422
