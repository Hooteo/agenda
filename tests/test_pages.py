from test_app import A, ADMIN, B, JAN

from app.files import file_path

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50


def test_testi_delle_pagine(people):
    c = people(A)
    assert c.put("/api/pages/2027-01-05/lunch", json={"body": "riso"}).status_code == 200
    c.put("/api/pages/2027-01-05/lunch", json={"body": "pasta"})
    c.put("/api/pages/2027-01/horoscope", json={"body": "bene"})
    assert c.get("/api/pages/2027-01-05").json() == {"lunch": "pasta"}
    assert people(B).get("/api/pages/2027-01-05").json() == {}
    assert c.put("/api/pages/2027-01/lunch", json={"body": "x"}).status_code == 404
    assert c.get("/api/pages/2027-13").status_code == 422
    assert c.get("/api/pages/2027-02-30").status_code == 422


def test_turni(people):
    c, b = people(A), people(B)
    label = c.post("/api/labels", json={"name": "Ambulatorio", "icon": "🏥", "color": "#0f766e"}).json()
    s = {"date": "2027-01-05", "start": "08:00", "end": "13:00", "label_id": label["id"]}
    i = c.post("/api/shifts", json=s).json()["id"]
    assert c.put(f"/api/shifts/{i}", json={**s, "end": "14:00"}).status_code == 200
    assert c.get("/api/calendar", params=JAN).json()["shifts"] == [
        {"id": i, **s, "end": "14:00", "label": "Ambulatorio", "icon": "🏥", "color": "#0f766e", "note": "",
         "recur": "none", "recur_until": None}]
    assert b.get("/api/calendar", params=JAN).json()["shifts"] == []
    assert b.post("/api/shifts", json=s).status_code == 404  # etichetta di un'altra persona
    assert b.put(f"/api/shifts/{i}", json=s).status_code == b.delete(f"/api/shifts/{i}").status_code == 404
    assert c.post("/api/shifts", json={**s, "end": "25:00"}).status_code == 422
    assert c.post("/api/shifts", json={**s, "label_id": None}).status_code == 422
    assert c.delete(f"/api/shifts/{i}").status_code == 204


def test_dati_separati_in_ogni_elenco(people):
    a, b = people(A), people(B)
    plan = a.post("/api/plans", json={"kind": "trip", "title": "Lisbona"}).json()["id"]
    bodies = {"goals": {"period": "2027", "area": "personal", "text": "leggere"}, "places": {"name": "Da Gino"},
              "plan-items": {"plan_id": plan, "section": "Valigia", "text": "passaporto"},
              "board": {"text": "coraggio", "x": 0, "y": 0, "w": 0.3}}
    for path, body in bodies.items():
        i = a.post(f"/api/{path}", json=body).json()["id"]
        assert a.put(f"/api/{path}/{i}", json=body).status_code == 200
        assert b.get(f"/api/{path}").json() == []
        assert b.put(f"/api/{path}/{i}", json=body).status_code == 404
        assert b.delete(f"/api/{path}/{i}").status_code == 404
    assert b.post("/api/plan-items", json=bodies["plan-items"]).status_code == 404
    assert a.delete(f"/api/plans/{plan}").status_code == 204
    assert a.get("/api/plan-items").json() == []


def test_file(people):
    a, b, admin = people(A), people(B), people(ADMIN)
    up = lambda data, **q: a.post("/api/files", params={"name": "scheda.png", **q}, content=data)
    f = up(PNG, month="2027-01").json()["id"]
    assert a.get(f"/api/files/{f}").content == PNG
    assert a.get(f"/api/files/{f}").headers["content-type"] == "image/png"
    assert [x["id"] for x in a.get("/api/files", params={"month": "2027-01"}).json()] == [f]
    assert b.get(f"/api/files/{f}").status_code == 404
    assert b.post("/api/board", json={"file_id": f, "x": 0, "y": 0, "w": 0.3}).status_code == 404
    assert up(b"<script>alert(1)</script>").status_code == 415
    assert up(PNG + b"0" * 15 * 1024 * 1024).status_code == 413
    board = up(PNG).json()["id"]
    a.post("/api/board", json={"file_id": board, "x": 0, "y": 0, "w": 0.3})
    assert a.delete(f"/api/files/{board}").status_code == 204
    assert a.get("/api/board").json() == [] and not file_path(board).exists()
    admin.delete(f"/api/admin/people/{A}", params={"delete_data": True})
    assert not file_path(f).exists()


def test_scheda_e_dieta_separate(people):
    c, month = people(A), {"month": "2027-01"}
    up = lambda **q: c.post("/api/files", params={"name": "file.pdf", **month, **q}, content=b"%PDF-1.7 prova")
    workout, diet = up().json()["id"], up(kind="diet").json()["id"]
    ids = lambda **q: [f["id"] for f in c.get("/api/files", params={**month, **q}).json()]
    assert (ids(), ids(kind="workout"), ids(kind="diet")) == ([workout], [workout], [diet])
    assert c.get(f"/api/files/{diet}").headers["content-type"] == "application/pdf"
    assert people(B).get("/api/files", params={**month, "kind": "diet"}).json() == []
    assert up(kind="altro").status_code == 422


def test_file_che_il_disco_non_lascia_togliere(people, monkeypatch, caplog):
    """Per esempio con i permessi della cartella sbagliati: la dieta sparisce comunque dall'elenco."""
    c = people(A)
    q = {"month": "2027-01", "kind": "diet"}
    f = c.post("/api/files", params={"name": "dieta.pdf", **q}, content=b"%PDF-1.7 prova").json()["id"]

    def denied(*_, **__):
        raise PermissionError("negato")
    with monkeypatch.context() as m:
        m.setattr(type(file_path(f)), "unlink", denied)
        assert c.delete(f"/api/files/{f}").status_code == 204
    assert c.get("/api/files", params=q).json() == [] and f in caplog.text
    file_path(f).unlink()


def test_termini_senza_accesso(people):
    r = people().get("/termini")
    assert r.status_code == 200 and "Termini di servizio" in r.text and 'id="privacy"' in r.text
    assert "/static/style.css" not in r.text  # indirizzo con la versione
