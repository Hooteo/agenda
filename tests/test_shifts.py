"""Eventi con inizio e fine che si ripetono."""
import pytest
from test_app import A, B, JAN

SALSA = {"date": "2027-01-05", "start": "20:00", "end": "21:30", "note": "salsa", "recur": "weekly"}  # martedì
FEB = {"start": "2027-02-01", "end": "2027-02-28"}


@pytest.fixture
def salsa(people):
    c = people(A)
    label = c.post("/api/labels", json={"name": "Ballo", "icon": "💃", "color": "#be2f6b"}).json()["id"]
    body = {**SALSA, "label_id": label}
    return c, body, c.post("/api/shifts", json=body).json()["id"]


def seen(c, when=JAN):
    return sorted((s["date"][5:], s["start"], s["note"]) for s in c.get("/api/calendar", params=when).json()["shifts"])


def days(c, when=JAN):
    return [d for d, *_ in seen(c, when)]


def test_si_ripete_agli_stessi_orari(people, salsa):
    c, body, _ = salsa
    assert seen(c) == [(d, "20:00", "salsa") for d in ("01-05", "01-12", "01-19", "01-26")]
    assert days(c, FEB) == ["02-02", "02-09", "02-16", "02-23"]
    assert seen(people(B)) == []
    c.post("/api/shifts", json={**body, "date": "2027-01-06", "recur_until": "2027-01-13"})
    assert [d for d in days(c) if d in ("01-06", "01-13", "01-20")] == ["01-06", "01-13"]
    assert c.post("/api/shifts", json={**body, "recur_until": "2027-01-04"}).status_code == 422


def test_modifica_solo_un_giorno(salsa):
    c, body, i = salsa
    new = c.put(f"/api/shifts/{i}", json={**body, "date": "2027-01-12", "start": "19:00", "note": "bachata",
                                          "occurrence": "2027-01-12"}).json()["id"]
    assert seen(c) == [("01-05", "20:00", "salsa"), ("01-12", "19:00", "bachata"), ("01-19", "20:00", "salsa"), ("01-26", "20:00", "salsa")]
    assert next(s for s in c.get("/api/calendar", params=JAN).json()["shifts"] if s["id"] == new)["recur"] == "none"
    # Lo stesso giorno non si può toccare due volte dalla serie, né un giorno in cui l'evento non c'è.
    for day in ("2027-01-12", "2027-01-13"):
        assert c.put(f"/api/shifts/{i}", json={**body, "occurrence": day}).status_code == 404
    assert c.put(f"/api/shifts/{i}", json=body).status_code == c.delete(f"/api/shifts/{i}").status_code == 422
    assert len(days(c)) == 4


def test_modifica_da_un_giorno_in_poi(salsa):
    c, body, i = salsa
    c.delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-26"})
    c.put(f"/api/shifts/{i}", json={**body, "date": "2027-02-02", "start": "18:00", "occurrence": "2027-02-02"})
    new = c.put(f"/api/shifts/{i}", json={**body, "date": "2027-01-19", "start": "21:00", "end": "22:00",
                                          "occurrence": "2027-01-19", "scope": "next"}).json()["id"]
    assert new != i
    # Il passato resta, il giorno tolto resta tolto e quello cambiato da solo resta com'era.
    assert seen(c) == [("01-05", "20:00", "salsa"), ("01-12", "20:00", "salsa"), ("01-19", "21:00", "salsa")]
    assert [s[:2] for s in seen(c, FEB)] == [("02-02", "18:00"), ("02-09", "21:00"), ("02-16", "21:00"), ("02-23", "21:00")]
    # Dal primo giorno cambia tutta la serie; togliendo la ripetizione resta quel giorno.
    same = c.put(f"/api/shifts/{new}", json={**body, "date": "2027-01-19", "recur": "none", "occurrence": "2027-01-19", "scope": "next"})
    assert same.json()["id"] == new and days(c) == ["01-05", "01-12", "01-19"] and days(c, FEB) == ["02-02"]


def test_eliminare(people, salsa):
    c, body, i = salsa
    assert people(B).delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-12"}).status_code == 404
    c.delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-12"})
    assert days(c) == ["01-05", "01-19", "01-26"]
    c.put(f"/api/shifts/{i}", json={**body, "date": "2027-02-02", "start": "18:00", "occurrence": "2027-02-02"})
    out = c.get("/api/export.json").json()
    assert out["turni"][0]["recur"] == "weekly" and len(out["turni_giorni_saltati"]) == 2
    assert c.delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-19", "scope": "next"}).status_code == 204
    assert days(c) == ["01-05"] and days(c, FEB) == []
    c.delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-05", "scope": "next"})
    assert days(c) == []


def test_da_singolo_a_ripetuto(salsa):
    c, body, _ = salsa
    one = {**body, "date": "2027-01-07", "recur": "none"}
    i = c.post("/api/shifts", json=one).json()["id"]
    assert "01-14" not in days(c)
    c.put(f"/api/shifts/{i}", json={**one, "recur": "weekly", "recur_until": "2027-01-14"})
    assert [d for d in days(c) if d in ("01-07", "01-14", "01-21")] == ["01-07", "01-14"]


def test_solo_in_certi_giorni_della_settimana(salsa):
    c, body, i = salsa
    c.delete(f"/api/shifts/{i}", params={"occurrence": "2027-01-05", "scope": "next"})
    # Da sabato 2, lunedì-venerdì: si comincia lunedì 4 e i fine settimana si saltano.
    i = c.post("/api/shifts", json={**body, "date": "2027-01-02", "recur": "days:12345", "recur_until": "2027-01-13"}).json()["id"]
    assert days(c) == [f"01-{d:02}" for d in (4, 5, 6, 7, 8, 11, 12, 13)]
    c.put(f"/api/shifts/{i}", json={**body, "date": "2027-01-04", "recur": "days:313", "occurrence": "2027-01-04", "scope": "next"})
    assert days(c) == [f"01-{d:02}" for d in (4, 6, 11, 13, 18, 20, 25, 27)]
    for bad in ("days:", "days:8", "days:1x", "ogni tanto"):
        assert c.post("/api/shifts", json={**body, "recur": bad}).status_code == 422
    assert c.post("/api/shifts", json={**body, "date": "2027-01-02", "recur": "days:1", "recur_until": "2027-01-03"}).status_code == 422


def test_impegni_dal_lunedi_al_venerdi(people):
    c = people(A)
    found = lambda: [(e["date"][8:], e["note"]) for e in c.get("/api/calendar", params=JAN).json()["entries"]]
    i = c.post("/api/entries", json={"text": "7:30 bus", "date": "2027-01-02", "recur": "days:12345", "recur_until": "2027-01-11", "note": "linea 5"}).json()["id"]
    assert found() == [("04", "linea 5"), ("05", ""), ("06", ""), ("07", ""), ("08", ""), ("11", "")]
    c.delete(f"/api/entries/{i}")
    i = c.post("/api/entries", json={"text": "bus", "date": "2027-01-24"}).json()["id"]
    c.patch(f"/api/entries/{i}", json={"recur": "days:67", "occurrence": "2027-01-24"})
    assert [d for d, _ in found()] == ["24", "30", "31"]
