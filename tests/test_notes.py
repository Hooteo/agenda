from test_app import A, B, JAN, add, cal


def notes(c):
    return {e["date"][-2:]: e["note"] for e in cal(c)}


def test_nota_semplice(people):
    c = people(A)
    i = add(c, "18:00 lezione", "2027-01-04", note="  pilates ")
    assert notes(c) == {"04": "pilates"}
    c.patch(f"/api/entries/{i}", json={"text": "19:00 lezione"})
    assert notes(c) == {"04": "pilates"}
    c.patch(f"/api/entries/{i}", json={"note": ""})
    assert notes(c) == {"04": ""}


def test_nota_nelle_ripetizioni(people):
    c = people(A)
    i = add(c, "lezione", "2027-01-04", recur="weekly", note="pilates")
    edit = lambda day, **f: c.patch(f"/api/entries/{i}", json={"occurrence": f"2027-01-{day}", **f})
    assert notes(c) == {"04": "pilates", "11": "", "18": "", "25": ""}
    edit("18", note="yoga")
    edit("11", done=True)
    edit("25", note="base", note_all=True)  # le note già scritte restano
    assert notes(c) == {"04": "pilates", "11": "base", "18": "yoga", "25": "base"}
    edit("11", note="")
    assert notes(c)["11"] == "" and [e["done"] for e in cal(c)] == [False, True, False, False]
    edit("18", date="2027-01-19")  # spostata, porta con sé la nota
    assert notes(c)["19"] == "yoga"
    assert c.patch(f"/api/entries/{i}", json={"note": "x"}).status_code == 422
    edit("25", recur="none")
    assert notes(c) == {"19": "yoga", "25": "base"}


def test_comincia_a_ripetersi(people):
    c = people(A)
    i = add(c, "bolletta", "2027-01-04", kind="todo", note="luce")
    c.patch(f"/api/entries/{i}", json={"recur": "weekly", "occurrence": "2027-01-04"})
    assert notes(c) == {"04": "luce", "11": "", "18": "", "25": ""}
    j = add(c, "gas", "2027-01-05", recur="bimonthly", note="cliente 12", note_all=True)
    march = c.get("/api/calendar", params={"start": "2027-03-01", "end": "2027-03-31"}).json()["entries"]
    assert [(e["date"], e["note"]) for e in march if e["id"] == j] == [("2027-03-05", "cliente 12")]


def test_suggerimenti_e_ricerca(people):
    c, b = people(A), people(B)
    label = c.post("/api/labels", json={"name": "Sala", "icon": "💼", "color": "#2459c4"}).json()["id"]
    add(c, "lezione", "2027-01-04", recur="weekly", note="pilates")
    add(c, "19:00 Lezione", "2027-01-06", note="yoga", shared=True)
    c.post("/api/shifts", json={"date": "2027-01-07", "start": "09:00", "end": "13:00", "label_id": label, "note": "sala pesi"})
    assert c.get("/api/calendar", params=JAN).json()["shifts"][0]["note"] == "sala pesi"
    assert c.get("/api/notes", params={"title": "18:00 lezione"}).json() == ["yoga", "pilates"]
    assert c.get("/api/notes", params={"label_id": label}).json() == ["sala pesi"]
    assert b.get("/api/notes", params={"title": "lezione", "label_id": label}).json() == []
    found = lambda who, q: [(r["date"][-2:], r["title"]) for r in who.get("/api/search", params={"q": q}).json()]
    assert found(c, "pilat") == [("04", "lezione")] and found(c, "pesi") == [("07", "Sala")]
    assert found(b, "pilat") == found(b, "pesi") == [] and found(b, "yoga") == [("06", "Lezione")]
    assert c.get("/api/export.json").json()["note_ripetizioni"] == [{"date": "2027-01-04", "title": "lezione", "note": "pilates"}]
