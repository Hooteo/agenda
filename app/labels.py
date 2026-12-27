"""Etichette personali (nome, icona, colore) e turni che le usano."""
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AfterValidator, StringConstraints

from . import icons
from .api import Body, Day, Recur, ShortNote, Time, own_row, update
from .auth import current_user
from .db import get_db
from .recurrence import first_day, occurrences

router = APIRouter(prefix="/api")
MAX_LABELS = 60
Paint = Literal["#0f766e", "#2459c4", "#2e7d32", "#6b4bc4", "#b83c0b", "#434a94", "#be2f6b", "#51606f"]


def valid_icon(value: str) -> str:
    """Un'emoji, oppure il nome di un'icona di Iconify."""
    if icons.NAME.fullmatch(value) or (len(value) <= 12 and not any(c.isascii() or c.isspace() for c in value)):
        return value
    raise ValueError("Icona non valida")


class LabelIn(Body):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    icon: Annotated[str, StringConstraints(min_length=1, max_length=100), AfterValidator(valid_icon)]
    color: Paint


class ShiftIn(Body):
    date: Day
    start: Time
    end: Time
    # Vuota solo quando si modifica un turno la cui etichetta è stata eliminata: tiene nome e icona che ha.
    label_id: int | None = None
    note: ShortNote = ""
    recur: Recur = "none"
    recur_until: Day | None = None


Scope = Literal["one", "next"]  # solo il giorno toccato, oppure da quel giorno in poi


class ShiftEdit(ShiftIn):
    occurrence: Day | None = None  # quale ripetizione è stata toccata
    scope: Scope = "one"


@router.get("/labels")
def list_labels(user=Depends(current_user), db=Depends(get_db)):
    rows = [dict(r) for r in db.execute("SELECT id, name, icon, color FROM labels WHERE user_id = ? ORDER BY id",
                                        (user["id"],))]
    return {"labels": rows, "icons": icons.stored(db, rows)}


@router.post("/labels", status_code=201)
def create_label(body: LabelIn, user=Depends(current_user), db=Depends(get_db)):
    if db.execute("SELECT COUNT(*) FROM labels WHERE user_id = ?", (user["id"],)).fetchone()[0] >= MAX_LABELS:
        raise HTTPException(409, f"Puoi avere al massimo {MAX_LABELS} etichette")
    if ":" in body.icon:
        icons.keep(db, body.icon)
    return {"id": db.execute("INSERT INTO labels (user_id, name, icon, color) VALUES (?, ?, ?, ?)",
                             (user["id"], body.name, body.icon, body.color)).lastrowid}


@router.put("/labels/{label_id}")
def edit_label(label_id: int, body: LabelIn, user=Depends(current_user), db=Depends(get_db)):
    """La modifica vale anche per i turni e gli impegni già scritti con questa etichetta."""
    own_row(db, "labels", label_id, user)
    if ":" in body.icon:
        icons.keep(db, body.icon)
    update(db, "labels", label_id, body.model_dump())
    db.execute("UPDATE shifts SET label = ?, icon = ?, color = ? WHERE label_id = ? AND user_id = ?",
               (body.name, body.icon, body.color, label_id, user["id"]))
    db.execute("UPDATE entries SET icon = ?, color = ? WHERE label_id = ?", (body.icon, body.color, label_id))
    return {"ok": True}


@router.delete("/labels/{label_id}", status_code=204)
def delete_label(label_id: int, user=Depends(current_user), db=Depends(get_db)):
    """I turni già scritti tengono nome e icona; gli impegni restano, senza etichetta."""
    own_row(db, "labels", label_id, user)
    db.execute("UPDATE entries SET icon = '', color = 'none' WHERE label_id = ?", (label_id,))
    db.execute("DELETE FROM labels WHERE id = ?", (label_id,))


@router.get("/icons")
def search_icons(q: Annotated[str, Query(min_length=2, max_length=40)], user=Depends(current_user)):
    return {"icons": icons.search(q.strip().lower())}


def shift_fields(db, body: ShiftIn, user) -> dict:
    until = body.recur_until if body.recur != "none" else None
    day = first_day(body.date, body.recur)
    if until and until < day:
        raise HTTPException(422, "La ripetizione finisce prima di cominciare")
    fields = {"date": day.isoformat(), "start": body.start, "end": body.end, "note": body.note,
              "recur": body.recur, "recur_until": until.isoformat() if until else None}
    if body.label_id is not None:
        label = own_row(db, "labels", body.label_id, user)
        fields |= {"label_id": label["id"], "label": label["name"], "icon": label["icon"], "color": label["color"]}
    return fields


def insert_shift(db, fields: dict) -> int:
    names = ", ".join(f'"{k}"' for k in fields)  # "end" è una parola riservata
    return db.execute(f"INSERT INTO shifts ({names}) VALUES ({', '.join('?' * len(fields))})",
                      tuple(fields.values())).lastrowid


def touched_day(db, row, occurrence: date | None) -> str:
    """Il giorno toccato di un evento che si ripete: deve esistere davvero."""
    if occurrence is None:
        raise HTTPException(422, "Per un evento che si ripete va indicato il giorno")
    until = date.fromisoformat(row["recur_until"]) if row["recur_until"] else None
    day = occurrence.isoformat()
    if not occurrences(date.fromisoformat(row["date"]), row["recur"], until, occurrence, occurrence) or db.execute(
            "SELECT 1 FROM shift_skips WHERE shift_id = ? AND date = ?", (row["id"], day)).fetchone():
        raise HTTPException(404, "Quel giorno l'evento non c'è")
    return day


def end_before(db, shift_id: int, day: str) -> None:
    """La serie si ferma il giorno prima: quello che è già passato resta com'era."""
    update(db, "shifts", shift_id, {"recur_until": (date.fromisoformat(day) - timedelta(days=1)).isoformat()})


@router.post("/shifts", status_code=201)
def create_shift(body: ShiftIn, user=Depends(current_user), db=Depends(get_db)):
    if body.label_id is None:
        raise HTTPException(422, "Scegli un'etichetta")
    return {"id": insert_shift(db, {"user_id": user["id"], **shift_fields(db, body, user)})}


@router.put("/shifts/{shift_id}")
def edit_shift(shift_id: int, body: ShiftEdit, user=Depends(current_user), db=Depends(get_db)):
    row = own_row(db, "shifts", shift_id, user)
    fields = shift_fields(db, body, user)
    if row["recur"] == "none":
        update(db, "shifts", shift_id, {f'"{k}"': v for k, v in fields.items()})
        return {"id": shift_id}
    day = touched_day(db, row, body.occurrence)
    copy = {k: row[k] for k in row.keys() if k != "id"} | fields
    if body.scope == "one":
        db.execute("INSERT INTO shift_skips VALUES (?, ?)", (shift_id, day))
        return {"id": insert_shift(db, copy | {"recur": "none", "recur_until": None, "series_id": shift_id})}
    if day == row["date"]:
        update(db, "shifts", shift_id, {f'"{k}"': v for k, v in fields.items()})
        return {"id": shift_id}
    end_before(db, shift_id, day)
    new_id = insert_shift(db, copy)
    # I giorni già tolti o modificati da soli passano alla nuova serie e restano come sono.
    db.execute("UPDATE shift_skips SET shift_id = ? WHERE shift_id = ? AND date >= ?", (new_id, shift_id, day))
    db.execute("UPDATE shifts SET series_id = ? WHERE series_id = ? AND date >= ?", (new_id, shift_id, day))
    return {"id": new_id}


@router.delete("/shifts/{shift_id}", status_code=204)
def delete_shift(shift_id: int, occurrence: date | None = None, scope: Scope = "one",
                 user=Depends(current_user), db=Depends(get_db)):
    row = own_row(db, "shifts", shift_id, user)
    if row["recur"] == "none":
        db.execute("DELETE FROM shifts WHERE id = ?", (shift_id,))
        return
    day = touched_day(db, row, occurrence)
    if scope == "one":
        db.execute("INSERT INTO shift_skips VALUES (?, ?)", (shift_id, day))
        return
    db.execute("DELETE FROM shifts WHERE series_id = ? AND date >= ?", (shift_id, day))
    if day == row["date"]:
        db.execute("DELETE FROM shifts WHERE id = ?", (shift_id,))
    else:
        end_before(db, shift_id, day)
