import sqlite3

import httpx
import pytest
from test_app import A, B, JAN

from app import config, db, icons

DOG = {"name": "Cane", "icon": "tabler:dog", "color": "#b83c0b"}


@pytest.fixture
def iconify(monkeypatch):
    """Iconify finto: i test non usano la rete."""
    calls = []

    def get(url, params, timeout):
        calls.append((url, params))
        req = httpx.Request("GET", url)
        if url.endswith("/search"):
            return httpx.Response(200, request=req, json={"icons": ["mdi:hotdogs", "mdi:dog", "tabler:dog", "altro:dog", "fluent-emoji-flat:dog"]
                                                          if params["query"] == "dog" else []})
        names = params["icons"].split(",")
        return httpx.Response(200, request=req, json={"width": 24, "height": 24, "icons": {
            n: {"body": '<path fill="currentColor"/>'} for n in names if n == "dog"}})

    icons.search.cache_clear()
    monkeypatch.setattr(icons.httpx, "get", get)
    con = db.connect()
    con.execute("DELETE FROM icons")
    con.commit()
    con.close()
    return calls


def test_ognuno_ha_le_sue_etichette(people, iconify):
    a, b = people(A), people(B)
    assert a.get("/api/labels").json()["labels"] == []  # si parte da zero
    i = a.post("/api/labels", json=DOG).json()["id"]
    out = a.get("/api/labels").json()
    assert out["labels"][-1] == {"id": i, **DOG} and out["icons"]["tabler:dog"].startswith("<svg")
    assert b.get("/api/labels").json()["labels"] == []
    assert b.put(f"/api/labels/{i}", json=DOG).status_code == b.delete(f"/api/labels/{i}").status_code == 404
    n = len(iconify)
    b.post("/api/labels", json=DOG)
    assert len(iconify) == n  # icona già conservata: niente rete


def test_etichette_negli_impegni(people, iconify):
    a, b = people(A), people(B)
    i = a.post("/api/labels", json=DOG).json()["id"]
    e = a.post("/api/entries", json={"text": "veterinario", "date": "2027-01-05", "label_id": i, "shared": True}).json()["id"]
    seen = lambda c: next(x for x in c.get("/api/calendar", params=JAN).json()["entries"] if x["id"] == e)
    assert (seen(a)["icon"], seen(a)["label"], seen(a)["label_id"]) == ("tabler:dog", "Cane", i)
    # Chi riceve la voce vede l'icona, ma l'etichetta non è sua e non può usarla.
    assert (seen(b)["icon"], seen(b)["label_id"]) == ("tabler:dog", None)
    assert "tabler:dog" in b.get("/api/calendar", params=JAN).json()["icons"]
    assert b.post("/api/entries", json={"text": "x", "date": "2027-01-05", "label_id": i}).status_code == 404
    assert b.patch(f"/api/entries/{e}", json={"label_id": i}).status_code == 404
    b.patch(f"/api/entries/{e}", json={"text": "vaccino"})
    assert (seen(a)["title"], seen(a)["label_id"]) == ("vaccino", i)
    a.put(f"/api/labels/{i}", json={**DOG, "icon": "🐶"})
    assert seen(b)["icon"] == "🐶"
    a.patch(f"/api/entries/{e}", json={"label_id": None})
    assert (seen(a)["icon"], seen(a)["color"]) == ("", "none")
    a.patch(f"/api/entries/{e}", json={"label_id": i})
    a.delete(f"/api/labels/{i}")
    assert (seen(a)["icon"], seen(a)["label_id"]) == ("", None)


def test_modificare_ed_eliminare_un_etichetta(people, iconify):
    c = people(A)
    i = c.post("/api/labels", json={**DOG, "icon": "🐶"}).json()["id"]
    s = {"date": "2027-01-05", "start": "08:00", "end": "09:00"}
    shift = c.post("/api/shifts", json={**s, "label_id": i}).json()["id"]
    c.put(f"/api/labels/{i}", json={**DOG, "name": "Passeggiata"})
    cal = c.get("/api/calendar", params=JAN).json()
    assert (cal["shifts"][0]["label"], cal["shifts"][0]["icon"]) == ("Passeggiata", "tabler:dog") and "tabler:dog" in cal["icons"]
    assert c.delete(f"/api/labels/{i}").status_code == 204
    assert c.put(f"/api/shifts/{shift}", json={**s, "end": "10:00", "label_id": None}).status_code == 200
    kept = c.get("/api/calendar", params=JAN).json()["shifts"][0]
    assert (kept["label"], kept["label_id"], kept["end"]) == ("Passeggiata", None, "10:00")


@pytest.mark.parametrize("change", [{"icon": "<b>"}, {"icon": "altro:dog"}, {"icon": "tabler:../x"}, {"icon": "tabler:nessuna"},
                                    {"icon": "a"}, {"color": "red"}, {"name": " "}])
def test_etichette_non_valide(people, iconify, change):
    assert people(A).post("/api/labels", json={**DOG, **change}).status_code == 422


def test_cerca_icone_in_italiano(people, iconify):
    c = people(A)
    # Prima quelle a colori; le raccolte non previste sono scartate.
    assert list(c.get("/api/icons", params={"q": "Cani"}).json()["icons"]) == ["fluent-emoji-flat:dog", "mdi:dog", "tabler:dog"]
    assert c.get("/api/icons", params={"q": "zzz"}).json() == {"icons": {}}
    assert people().get("/api/icons", params={"q": "cane"}).status_code == 401
    assert icons.translate("Perché") == ["perche"] and icons.translate("visita dentista")[-2:] == ["tooth", "dentist"]


def test_servizio_icone_spento(people, iconify, monkeypatch):
    def down(*_, **__):
        raise httpx.ConnectError("spento")
    monkeypatch.setattr(icons.httpx, "get", down)
    assert people(A).get("/api/icons", params={"q": "gatto"}).status_code == 503


def test_database_di_prima(tmp_path, monkeypatch):
    """I turni scritti con la versione precedente restano e trovano la loro etichetta."""
    path = tmp_path / "vecchio.db"
    con = sqlite3.connect(path)
    con.executescript("""CREATE TABLE users (id INTEGER PRIMARY KEY, google_sub TEXT, email TEXT, name TEXT, created_at TEXT);
        CREATE TABLE shifts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          date TEXT NOT NULL, start TEXT NOT NULL, "end" TEXT NOT NULL, label TEXT NOT NULL, icon TEXT NOT NULL);
        CREATE TABLE entries (id INTEGER PRIMARY KEY, owner_id INTEGER, shared INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL,
          time TEXT, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'event', done INTEGER NOT NULL DEFAULT 0,
          color TEXT NOT NULL DEFAULT 'none', recur TEXT NOT NULL DEFAULT 'none', recur_until TEXT);
        CREATE TABLE files (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, month TEXT);
        INSERT INTO files VALUES ('f', 1, 'scheda.pdf', 'application/pdf', '2027-01');
        INSERT INTO entries (id, owner_id, shared, date, title, color) VALUES (1, 1, 0, '2027-01-05', 'dentista', 'orange'),
          (2, 1, 0, '2027-01-05', 'pane', 'none'), (3, 2, 1, '2027-01-05', 'cena', 'pink');
        INSERT INTO users (id, email) VALUES (1, 'a'), (2, 'b');
        INSERT INTO shifts VALUES (1, 1, '2027-01-05', '08:00', '13:00', 'Ambulatorio', '🏥'),
          (2, 1, '2027-01-06', '08:00', '13:00', 'Studio Rossi', '🏥');""")
    con.close()
    monkeypatch.setattr(config, "DB_PATH", path)
    db.init()
    db.init()  # al riavvio non si ripete
    con = db.connect()
    rows = con.execute("SELECT s.label, l.name, s.color FROM shifts s JOIN labels l ON l.id = s.label_id ORDER BY s.id").fetchall()
    assert [tuple(r) for r in rows] == [("Ambulatorio", "Ambulatorio", "#0f766e"), ("Studio Rossi", "Studio Rossi", "#0f766e")]
    rows = con.execute("SELECT e.title, e.icon, l.name FROM entries e LEFT JOIN labels l ON l.id = e.label_id ORDER BY e.id").fetchall()
    assert [tuple(r) for r in rows] == [("dentista", "❤️", "Salute"), ("pane", "", None), ("cena", "", None)]
    assert con.execute("SELECT kind FROM files").fetchone()[0] == "workout"
    assert [r["note"] for r in con.execute("SELECT note FROM shifts UNION ALL SELECT note FROM entries")] == [""] * 5
    assert {tuple(r) for r in con.execute("SELECT recur, recur_until, series_id FROM shifts")} == {("none", None, None)}
    # Solo le etichette usate: niente elenco pieno di voci inutili.
    assert [tuple(r) for r in con.execute("SELECT user_id, name FROM labels ORDER BY id")] == [
        (1, "Ambulatorio"), (1, "Studio Rossi"), (1, "Salute")]
    con.close()
