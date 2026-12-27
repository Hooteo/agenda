import csv
import io
import re
import sqlite3
from calendar import monthrange
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from . import config, icons, titles
from .auth import admin_user, current_user
from .db import get_db
from .files import file_path
from .recurrence import add_months, first_day, occurrences, valid_recur

router = APIRouter(prefix="/api")

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
ShortNote = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Day = date  # alias: nei modelli il campo "date" nasconderebbe il tipo
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Month = Annotated[str, Query(pattern=r"^[12]\d{3}-(0[1-9]|1[0-2])$")]
Cents = Annotated[int, Field(gt=0, le=100_000_000)]
Kind = Literal["event", "todo"]
Recur = Annotated[str, AfterValidator(valid_recur)]
Category = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


def today() -> date:
    return datetime.now(ZoneInfo(config.TIMEZONE)).date()


def month_bounds(month: str) -> tuple[str, str]:
    y, m = map(int, month.split("-"))
    return f"{month}-01", f"{month}-{monthrange(y, m)[1]:02d}"


def update(db, table: str, row_id: int, fields: dict) -> None:
    # I nomi delle colonne arrivano solo dai modelli Pydantic, mai dal testo dell'utente.
    if fields:
        db.execute(f"UPDATE {table} SET {', '.join(f'{k} = ?' for k in fields)} WHERE id = ?",
                   (*fields.values(), row_id))


def own_row(db, table: str, row_id: int, user) -> sqlite3.Row:
    row = db.execute(f"SELECT * FROM {table} WHERE id = ? AND user_id = ?", (row_id, user["id"])).fetchone()
    if not row:
        raise HTTPException(404, "Elemento non trovato")
    return row


@router.get("/me")
def me(user=Depends(current_user), db=Depends(get_db)):
    own = own_categories(db, user)
    return {**user, "categories": config.EXPENSE_CATEGORIES + [c["name"] for c in own], "own_categories": own}


# ---------------------------------------------------------------- calendario

TIME_RE = re.compile(r"^(?:ore\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)\s+(\S.*)$", re.IGNORECASE)


def parse_text(text: str) -> tuple[str | None, str]:
    """'15:30 dentista' -> ('15:30', 'dentista')"""
    if m := TIME_RE.match(text):
        return f"{int(m[1]):02d}:{m[2]}", m[3]
    return None, text


class EntryIn(Body):
    text: Text
    date: Day
    kind: Kind = "event"
    shared: bool = False
    label_id: int | None = None
    recur: Recur = "none"
    recur_until: Day | None = None
    note: ShortNote = ""
    note_all: bool = False  # la nota vale per tutte le ripetizioni, non solo per questo giorno


class EntryPatch(Body):
    text: Text | None = None
    date: Day | None = None
    kind: Kind | None = None
    shared: bool | None = None
    label_id: int | None = None
    recur: Recur | None = None
    recur_until: Day | None = None
    done: bool | None = None
    note: ShortNote | None = None
    note_all: bool = False
    occurrence: Day | None = None  # quale ripetizione è stata toccata


def visible_entry(db, entry_id: int, user) -> sqlite3.Row:
    row = db.execute("SELECT * FROM entries WHERE id = ? AND (owner_id = ? OR shared = 1)",
                     (entry_id, user["id"])).fetchone()
    if not row:
        raise HTTPException(404, "Voce non trovata")
    return row


def set_exception(db, entry_id: int, day: str, column: Literal["skipped", "done", "note"], value) -> None:
    db.execute(f"INSERT INTO entry_exceptions (entry_id, date, {column}) VALUES (?, ?, ?) "
               f"ON CONFLICT (entry_id, date) DO UPDATE SET {column} = excluded.{column}",
               (entry_id, day, value))


def label_fields(db, label_id: int | None, user) -> dict:
    """L'icona e il colore si copiano nella voce: così li vede anche chi riceve una voce condivisa."""
    if label_id is None:
        return {"label_id": None, "icon": "", "color": "none"}
    label = own_row(db, "labels", label_id, user)
    return {"label_id": label_id, "icon": label["icon"], "color": label["color"]}


def insert_entry(db, fields: dict) -> int:
    return db.execute(f"INSERT INTO entries ({', '.join(fields)}) VALUES ({', '.join('?' * len(fields))})",
                      tuple(fields.values())).lastrowid


def shifts_between(db, user, start: date, end: date) -> list[dict]:
    """Eventi con inizio e fine, ripetizioni comprese."""
    a, b = start.isoformat(), end.isoformat()
    skipped = {(x["shift_id"], x["date"]) for x in db.execute(
        "SELECT x.* FROM shift_skips x JOIN shifts s ON s.id = x.shift_id "
        "WHERE s.user_id = ? AND x.date BETWEEN ? AND ?", (user["id"], a, b))}
    out = []
    for r in db.execute(
            'SELECT id, date, start, "end", label, icon, color, label_id, note, recur, recur_until FROM shifts '
            "WHERE user_id = ? AND date <= ? AND (recur != 'none' OR date >= ?) "
            "AND (recur_until IS NULL OR recur_until >= ?)", (user["id"], b, a, a)):
        until = date.fromisoformat(r["recur_until"]) if r["recur_until"] else None
        out += [{**dict(r), "date": d.isoformat()}
                for d in occurrences(date.fromisoformat(r["date"]), r["recur"], until, start, end)
                if (r["id"], d.isoformat()) not in skipped]
    return sorted(out, key=lambda s: (s["start"], s["id"]))


@router.get("/calendar")
def calendar(start: date, end: date, user=Depends(current_user), db=Depends(get_db)):
    if not 0 <= (end - start).days <= 62:
        raise HTTPException(422, "Intervallo non valido")
    a, b = start.isoformat(), end.isoformat()
    rows = db.execute(
        """SELECT e.*, u.name AS owner, l.name AS label, l.user_id AS label_owner FROM entries e
           LEFT JOIN users u ON u.id = e.owner_id LEFT JOIN labels l ON l.id = e.label_id
           WHERE (e.owner_id = ? OR e.shared = 1) AND e.date <= ?
             AND (e.recur != 'none' OR e.date >= ?)
             AND (e.recur_until IS NULL OR e.recur_until >= ?)""", (user["id"], b, a, a)).fetchall()
    exceptions = {(x["entry_id"], x["date"]): x for x in db.execute(
        "SELECT * FROM entry_exceptions WHERE date BETWEEN ? AND ?", (a, b))}
    entries = []
    for r in rows:
        until = date.fromisoformat(r["recur_until"]) if r["recur_until"] else None
        for d in occurrences(date.fromisoformat(r["date"]), r["recur"], until, start, end):
            day, done, note = d.isoformat(), bool(r["done"]), r["note"]
            if r["recur"] != "none":
                exc = exceptions.get((r["id"], day))
                if exc and exc["skipped"]:
                    continue
                done = bool(exc and exc["done"])
                if exc and exc["note"] is not None:
                    note = exc["note"]
            entries.append({"id": r["id"], "date": day, "time": r["time"], "title": r["title"], "note": note,
                            "kind": r["kind"], "done": done, "color": r["color"], "icon": r["icon"], "label": r["label"],
                            "label_id": r["label_id"] if r["label_owner"] == user["id"] else None, "shared": bool(r["shared"]),
                            "recur": r["recur"], "recur_until": r["recur_until"],
                            "mine": r["owner_id"] in (user["id"], None), "owner": r["owner"]})
    entries.sort(key=lambda e: (e["date"], e["time"] is None, e["time"] or "", e["id"]))
    generate_recurring(db, user)
    moods = db.execute("SELECT date, score, note FROM moods WHERE user_id = ? AND date BETWEEN ? AND ?",
                       (user["id"], a, b))
    spend = db.execute("SELECT date, SUM(amount_cents) AS cents FROM expenses "
                       "WHERE user_id = ? AND date BETWEEN ? AND ? GROUP BY date", (user["id"], a, b))
    shifts = shifts_between(db, user, start, end)
    return {"entries": entries, "shifts": shifts, "icons": icons.stored(db, shifts + entries),
            "moods": {m["date"]: {"score": m["score"], "note": m["note"]} for m in moods},
            "spend": {s["date"]: s["cents"] for s in spend}}


@router.post("/entries", status_code=201)
def create_entry(body: EntryIn, user=Depends(current_user), db=Depends(get_db)):
    time, title = parse_text(body.text)
    everywhere = body.recur == "none" or body.note_all
    day = first_day(body.date, body.recur).isoformat()
    new_id = insert_entry(db, {
        "owner_id": user["id"], "shared": body.shared, "date": day, "time": time,
        "title": title, "kind": body.kind, **label_fields(db, body.label_id, user), "recur": body.recur,
        "recur_until": body.recur_until.isoformat() if body.recur_until else None,
        "note": body.note if everywhere else ""})
    if body.note and not everywhere:
        set_exception(db, new_id, day, "note", body.note)
    return {"id": new_id}


@router.patch("/entries/{entry_id}")
def edit_entry(entry_id: int, body: EntryPatch, user=Depends(current_user), db=Depends(get_db)):
    row = visible_entry(db, entry_id, user)
    f = body.model_dump(mode="json", exclude_unset=True)
    occurrence, note, note_all = f.pop("occurrence", None), f.pop("note", None), f.pop("note_all", False)
    # null ha senso solo per togliere la data di fine o l'etichetta
    f = {k: v for k, v in f.items() if v is not None or k in ("recur_until", "label_id")}
    if "label_id" in f:
        f |= label_fields(db, f["label_id"], user)
    if "text" in f:
        f["time"], f["title"] = parse_text(f.pop("text"))
    if "shared" in f and f["shared"] != bool(row["shared"]):
        if row["owner_id"] not in (user["id"], None):
            raise HTTPException(403, "Solo chi ha creato la voce può cambiarne la condivisione")
        f["owner_id"] = user["id"]
    if row["recur"] == "none" and "recur" in f:
        f["date"] = first_day(date.fromisoformat(f.get("date", row["date"])), f["recur"]).isoformat()
    if row["recur"] != "none":
        if occurrence is None and ("done" in f or "date" in f or note is not None or note_all):
            raise HTTPException(422, "Per una voce ricorrente va indicata la ripetizione")
        exc = db.execute("SELECT done, note FROM entry_exceptions WHERE entry_id = ? AND date = ?",
                         (entry_id, occurrence)).fetchone()
        if note is None:
            note = exc["note"] if exc and exc["note"] is not None else row["note"]
        if "done" in f:
            set_exception(db, entry_id, occurrence, "done", int(f.pop("done")))
        new_date = f.pop("date", None)
        if new_date and new_date != occurrence:
            # Spostare una ripetizione la stacca dalla serie: le altre restano al loro posto.
            copy = {k: row[k] for k in row.keys() if k != "id"}
            copy |= f | {"date": new_date, "recur": "none", "recur_until": None,
                         "done": exc["done"] if exc else 0, "note": note}
            set_exception(db, entry_id, occurrence, "skipped", 1)
            return {"id": insert_entry(db, copy)}
        if f.get("recur") == "none":
            # Tolta la ripetizione, resta la singola voce nel giorno toccato.
            f["date"], f["recur_until"], f["note"] = occurrence or row["date"], None, note
        elif note_all:
            # Le note già scritte in altri giorni restano: raccontano che cosa si è fatto.
            f["note"] = note
            set_exception(db, entry_id, occurrence, "note", None)
        elif body.note is not None:
            set_exception(db, entry_id, occurrence, "note", note)
    elif f.get("recur", "none") != "none" and not note_all:
        # Comincia a ripetersi: la nota resta a questo giorno.
        if note := row["note"] if note is None else note:
            set_exception(db, entry_id, f.get("date", row["date"]), "note", note)
        f["note"] = ""
    elif note is not None:
        f["note"] = note
    update(db, "entries", entry_id, f)
    return {"id": entry_id}


@router.delete("/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: int, occurrence: date | None = None, user=Depends(current_user), db=Depends(get_db)):
    """Con occurrence elimina solo quella ripetizione, senza elimina l'intera voce."""
    row = visible_entry(db, entry_id, user)
    if occurrence and row["recur"] != "none":
        set_exception(db, entry_id, occurrence.isoformat(), "skipped", 1)
    else:
        db.execute("DELETE FROM entries WHERE id = ?", (entry_id,))


@router.get("/search")
def search(q: Annotated[str, Query(min_length=2, max_length=100)], user=Depends(current_user), db=Depends(get_db)):
    like = "%" + re.sub(r"([\\%_])", r"\\\1", q.strip()) + "%"
    return [dict(r) for r in db.execute(
        """SELECT id, date, time, title, note, kind, shared, recur FROM entries
             WHERE (owner_id = :me OR shared = 1) AND (title LIKE :q ESCAPE '\\' OR note LIKE :q ESCAPE '\\')
           UNION ALL SELECT e.id, x.date, e.time, e.title, x.note, e.kind, e.shared, e.recur
             FROM entry_exceptions x JOIN entries e ON e.id = x.entry_id
             WHERE (e.owner_id = :me OR e.shared = 1) AND e.recur != 'none' AND x.skipped = 0 AND x.note LIKE :q ESCAPE '\\'
           UNION ALL SELECT id, date, start, label, note, 'shift', 0, recur FROM shifts
             WHERE user_id = :me AND note LIKE :q ESCAPE '\\'
           ORDER BY date DESC LIMIT 50""", {"me": user["id"], "q": like})]


@router.get("/notes")
def used_notes(title: Annotated[str, Query(max_length=300)] = "", label_id: int | None = None,
               user=Depends(current_user), db=Depends(get_db)):
    """Le ultime note scritte per la stessa etichetta o lo stesso titolo: si riusano con un tocco."""
    title = parse_text(title.strip())[1]
    return [r["note"] for r in db.execute(
        """SELECT note, MAX(day) FROM (
             SELECT note, date AS day FROM entries WHERE owner_id = :me AND (label_id = :label OR title = :title COLLATE NOCASE)
             UNION ALL SELECT x.note, x.date FROM entry_exceptions x JOIN entries e ON e.id = x.entry_id
               WHERE e.owner_id = :me AND x.skipped = 0 AND (e.label_id = :label OR e.title = :title COLLATE NOCASE)
             UNION ALL SELECT note, date FROM shifts WHERE user_id = :me AND (label_id = :label OR label = :title COLLATE NOCASE))
           WHERE note != '' GROUP BY note ORDER BY 2 DESC LIMIT 8""", {"me": user["id"], "label": label_id, "title": title})]


# ---------------------------------------------------------------- umore

class MoodIn(Body):
    score: Annotated[int, Field(ge=1, le=5)]
    note: Note = ""


@router.put("/moods/{day}")
def set_mood(day: date, body: MoodIn, user=Depends(current_user), db=Depends(get_db)):
    db.execute("INSERT INTO moods VALUES (?, ?, ?, ?) ON CONFLICT (user_id, date) "
               "DO UPDATE SET score = excluded.score, note = excluded.note",
               (user["id"], day.isoformat(), body.score, body.note))
    return {"ok": True}


@router.delete("/moods/{day}", status_code=204)
def delete_mood(day: date, user=Depends(current_user), db=Depends(get_db)):
    db.execute("DELETE FROM moods WHERE user_id = ? AND date = ?", (user["id"], day.isoformat()))


@router.get("/moods")
def moods(month: Month, user=Depends(current_user), db=Depends(get_db)):
    a, b = month_bounds(month)
    prev = add_months(date.fromisoformat(a), -1).strftime("%Y-%m")
    return {"items": [dict(r) for r in db.execute(
                "SELECT date, score, note FROM moods WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date",
                (user["id"], a, b))],
            "prev_avg": db.execute("SELECT AVG(score) FROM moods WHERE user_id = ? AND date BETWEEN ? AND ?",
                                   (user["id"], *month_bounds(prev))).fetchone()[0]}


# ---------------------------------------------------------------- spese

class ExpenseIn(Body):
    date: Day
    amount_cents: Cents
    category: Category
    note: Note = ""


class RecurringIn(Body):
    day: Annotated[int, Field(ge=1, le=31)]
    amount_cents: Cents
    category: Category
    note: Note = ""


class BudgetIn(Body):
    category: Category
    amount_cents: Annotated[int, Field(ge=0, le=100_000_000)]


class CategoryIn(Body):
    name: Category


MAX_CATEGORIES = 50


def own_categories(db, user) -> list[dict]:
    return [dict(r) for r in db.execute("SELECT id, name FROM expense_categories WHERE user_id = ? ORDER BY id", (user["id"],))]


def check_category(db, name: str, user, current: str | None = None) -> None:
    """current: una spesa può tenere la categoria che ha, anche se nel frattempo è stata eliminata."""
    if name != current and name not in config.EXPENSE_CATEGORIES and name not in {c["name"] for c in own_categories(db, user)}:
        raise HTTPException(422, "Categoria sconosciuta")


def check_new_name(db, name: str, user, own_id: int | None = None) -> None:
    taken = config.EXPENSE_CATEGORIES + [c["name"] for c in own_categories(db, user) if c["id"] != own_id]
    if name.casefold() in {t.casefold() for t in taken}:
        raise HTTPException(409, f"La categoria «{name}» c'è già")


@router.post("/categories", status_code=201)
def create_category(body: CategoryIn, user=Depends(current_user), db=Depends(get_db)):
    check_new_name(db, body.name, user)
    if len(own_categories(db, user)) >= MAX_CATEGORIES:
        raise HTTPException(409, f"Puoi aggiungere al massimo {MAX_CATEGORIES} categorie")
    return {"id": db.execute("INSERT INTO expense_categories (user_id, name) VALUES (?, ?)", (user["id"], body.name)).lastrowid}


@router.put("/categories/{category_id}")
def rename_category(category_id: int, body: CategoryIn, user=Depends(current_user), db=Depends(get_db)):
    """Il nuovo nome vale anche per spese, spese fisse e budget già scritti."""
    old = own_row(db, "expense_categories", category_id, user)["name"]
    check_new_name(db, body.name, user, category_id)
    update(db, "expense_categories", category_id, {"name": body.name})
    # Un budget rimasto da una categoria eliminata con lo stesso nome bloccherebbe la modifica.
    if body.name != old:
        db.execute("DELETE FROM budgets WHERE user_id = ? AND category = ?", (user["id"], body.name))
    for table in ("expenses", "recurring_expenses", "budgets"):
        db.execute(f"UPDATE {table} SET category = ? WHERE user_id = ? AND category = ?", (body.name, user["id"], old))
    return {"ok": True}


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, user=Depends(current_user), db=Depends(get_db)):
    """Le spese già scritte restano con il loro nome; il budget non serve più."""
    name = own_row(db, "expense_categories", category_id, user)["name"]
    db.execute("DELETE FROM expense_categories WHERE id = ?", (category_id,))
    db.execute("DELETE FROM budgets WHERE user_id = ? AND category = ?", (user["id"], name))


def due_date(month: str, day: int) -> date:
    y, m = map(int, month.split("-"))
    return date(y, m, min(day, monthrange(y, m)[1]))


def generate_recurring(db, user) -> None:
    """Registra le spese fisse arrivate a scadenza. next_month impedisce i doppioni."""
    now = today()
    for r in db.execute("SELECT * FROM recurring_expenses WHERE user_id = ? AND next_month <= ?",
                        (user["id"], now.strftime("%Y-%m"))).fetchall():
        month = r["next_month"]
        while (due := due_date(month, r["day"])) <= now:
            following = add_months(due.replace(day=1), 1).strftime("%Y-%m")
            # La condizione su next_month evita doppioni con due richieste contemporanee.
            moved = db.execute("UPDATE recurring_expenses SET next_month = ? WHERE id = ? AND next_month = ?",
                               (following, r["id"], month)).rowcount
            if not moved:
                break
            db.execute("INSERT INTO expenses (user_id, date, amount_cents, category, note) VALUES (?, ?, ?, ?, ?)",
                       (user["id"], due.isoformat(), r["amount_cents"], r["category"], r["note"]))
            month = following


@router.get("/expenses")
def expenses(month: Month, user=Depends(current_user), db=Depends(get_db)):
    generate_recurring(db, user)
    a, b = month_bounds(month)
    prev = add_months(date.fromisoformat(a), -1).strftime("%Y-%m")
    return {
        "items": [dict(r) for r in db.execute(
            "SELECT id, date, amount_cents, category, note FROM expenses "
            "WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC, id DESC", (user["id"], a, b))],
        "prev_total": db.execute("SELECT COALESCE(SUM(amount_cents), 0) FROM expenses "
                                 "WHERE user_id = ? AND date BETWEEN ? AND ?",
                                 (user["id"], *month_bounds(prev))).fetchone()[0],
        "budgets": {r["category"]: r["amount_cents"] for r in db.execute(
            "SELECT category, amount_cents FROM budgets WHERE user_id = ?", (user["id"],))},
        "recurring": [dict(r) for r in db.execute(
            "SELECT id, day, amount_cents, category, note FROM recurring_expenses WHERE user_id = ? ORDER BY day",
            (user["id"],))]}


@router.post("/expenses", status_code=201)
def create_expense(body: ExpenseIn, user=Depends(current_user), db=Depends(get_db)):
    check_category(db, body.category, user)
    return {"id": db.execute(
        "INSERT INTO expenses (user_id, date, amount_cents, category, note) VALUES (?, ?, ?, ?, ?)",
        (user["id"], body.date.isoformat(), body.amount_cents, body.category, body.note)).lastrowid}


@router.put("/expenses/{expense_id}")
def edit_expense(expense_id: int, body: ExpenseIn, user=Depends(current_user), db=Depends(get_db)):
    row = own_row(db, "expenses", expense_id, user)
    check_category(db, body.category, user, row["category"])
    update(db, "expenses", expense_id, body.model_dump(mode="json"))
    return {"ok": True}


@router.delete("/expenses/{expense_id}", status_code=204)
def delete_expense(expense_id: int, user=Depends(current_user), db=Depends(get_db)):
    own_row(db, "expenses", expense_id, user)
    db.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))


@router.post("/recurring", status_code=201)
def create_recurring(body: RecurringIn, user=Depends(current_user), db=Depends(get_db)):
    check_category(db, body.category, user)
    rid = db.execute("INSERT INTO recurring_expenses (user_id, day, amount_cents, category, note, next_month) "
                     "VALUES (?, ?, ?, ?, ?, ?)", (user["id"], body.day, body.amount_cents, body.category,
                                                   body.note, today().strftime("%Y-%m"))).lastrowid
    generate_recurring(db, user)
    return {"id": rid}


@router.delete("/recurring/{recurring_id}", status_code=204)
def delete_recurring(recurring_id: int, user=Depends(current_user), db=Depends(get_db)):
    own_row(db, "recurring_expenses", recurring_id, user)
    db.execute("DELETE FROM recurring_expenses WHERE id = ?", (recurring_id,))


@router.put("/budgets")
def set_budget(body: BudgetIn, user=Depends(current_user), db=Depends(get_db)):
    """Un importo pari a zero toglie il budget."""
    if body.amount_cents:
        check_category(db, body.category, user)
    db.execute("DELETE FROM budgets WHERE user_id = ? AND category = ?", (user["id"], body.category))
    if body.amount_cents:
        db.execute("INSERT INTO budgets VALUES (?, ?, ?)", (user["id"], body.category, body.amount_cents))
    return {"ok": True}


# ---------------------------------------------------------------- film, serie, libri

class MediaIn(Body):
    type: Literal["film", "serie", "libro"]
    title: Text
    creator: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    status: Literal["todo", "doing", "done"] = "todo"
    favorite: bool = False
    rating: Annotated[float, Field(ge=0.5, le=5, multiple_of=0.5)] | None = None  # anche mezze stelle
    season: Annotated[int, Field(ge=0, le=999)] | None = None
    episode: Annotated[int, Field(ge=0, le=9999)] | None = None
    finished_on: date | None = None
    notes: Note = ""


@router.get("/media")
def list_media(user=Depends(current_user), db=Depends(get_db)):
    return [dict(r) for r in db.execute(
        "SELECT * FROM media WHERE user_id = ? ORDER BY finished_on IS NULL DESC, finished_on DESC, id DESC",
        (user["id"],))]


@router.get("/media/search")
def search_titles(type: Literal["film", "serie", "libro"], q: Annotated[str, Query(min_length=2, max_length=100)],
                  user=Depends(current_user)):
    return titles.search(type, q)


@router.post("/media", status_code=201)
def create_media(body: MediaIn, user=Depends(current_user), db=Depends(get_db)):
    f = {"user_id": user["id"], **body.model_dump(mode="json")}
    return {"id": db.execute(f"INSERT INTO media ({', '.join(f)}) VALUES ({', '.join('?' * len(f))})",
                             tuple(f.values())).lastrowid}


@router.put("/media/{media_id}")
def edit_media(media_id: int, body: MediaIn, user=Depends(current_user), db=Depends(get_db)):
    own_row(db, "media", media_id, user)
    update(db, "media", media_id, body.model_dump(mode="json"))
    return {"ok": True}


@router.delete("/media/{media_id}", status_code=204)
def delete_media(media_id: int, user=Depends(current_user), db=Depends(get_db)):
    own_row(db, "media", media_id, user)
    db.execute("DELETE FROM media WHERE id = ?", (media_id,))


# ---------------------------------------------------------------- esportazione

EXPORTS = {
    "calendario": "SELECT date, time, title, note, kind, done, (SELECT name FROM labels WHERE id = label_id) AS label, "
                  "shared, recur, recur_until FROM entries WHERE owner_id = ? ORDER BY date, time",
    "note_ripetizioni": "SELECT x.date, e.title, x.note FROM entry_exceptions x JOIN entries e ON e.id = x.entry_id "
                        "WHERE e.owner_id = ? AND x.note != '' AND x.skipped = 0 ORDER BY x.date",
    "spese": "SELECT date, amount_cents, category, note FROM expenses WHERE user_id = ? ORDER BY date",
    "umore": "SELECT date, score, note FROM moods WHERE user_id = ? ORDER BY date",
    "libreria": "SELECT type, title, creator, status, favorite, rating, season, episode, finished_on, notes "
                "FROM media WHERE user_id = ? ORDER BY title",
    "spese_fisse": "SELECT day, amount_cents, category, note FROM recurring_expenses WHERE user_id = ?",
    "categorie_spesa": "SELECT name FROM expense_categories WHERE user_id = ? ORDER BY id",
    "budget": "SELECT category, amount_cents FROM budgets WHERE user_id = ?",
    "pagine": "SELECT period, field, body FROM pages WHERE user_id = ? ORDER BY period, field",
    "turni": 'SELECT date, start, "end", label, icon, note, recur, recur_until FROM shifts WHERE user_id = ? ORDER BY date, start',
    "turni_giorni_saltati": "SELECT x.date, s.start, s.label FROM shift_skips x JOIN shifts s ON s.id = x.shift_id "
                            "WHERE s.user_id = ? ORDER BY x.date",
    "etichette": "SELECT name, icon, color FROM labels WHERE user_id = ? ORDER BY id",
    "obiettivi": "SELECT period, area, text, done FROM goals WHERE user_id = ? ORDER BY period",
    "locali": "SELECT name, kind, city, visited, favorite, summer, notes FROM places WHERE user_id = ? ORDER BY name",
    "feste_viaggi": "SELECT id, kind, title, place, date_from, date_to, budget_cents, notes FROM plans WHERE user_id = ?",
    "feste_viaggi_liste": "SELECT plan_id, section, text, done FROM plan_items WHERE user_id = ? ORDER BY plan_id, id",
}


def attachment(name: str) -> dict:
    return {"Content-Disposition": f'attachment; filename="{name}"'}


@router.get("/export.json")
def export_json(response: Response, user=Depends(current_user), db=Depends(get_db)):
    response.headers.update(attachment("agenda.json"))
    return {k: [dict(r) for r in db.execute(sql, (user["id"],))] for k, sql in EXPORTS.items()}


def csv_cell(value):
    """Excel eseguirebbe come formula un testo che inizia con = + - @."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return "" if value is None else value


@router.get("/export/{name}.csv")
def export_csv(name: str, user=Depends(current_user), db=Depends(get_db)):
    if name not in EXPORTS:
        raise HTTPException(404, "Esportazione non trovata")
    cur = db.execute(EXPORTS[name], (user["id"],))
    cols = [c[0] for c in cur.description]
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(["importo" if c == "amount_cents" else c for c in cols])
    for row in cur:
        writer.writerow([f"{v / 100:.2f}".replace(".", ",") if c == "amount_cents" else csv_cell(v)
                         for c, v in zip(cols, row)])
    # Il BOM iniziale fa leggere correttamente gli accenti a Excel.
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers=attachment(f"{name}.csv"))


# ---------------------------------------------------------------- persone (solo amministratore)

class InviteIn(Body):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254,
                                            pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


@router.get("/admin/people")
def people(user=Depends(admin_user), db=Depends(get_db)):
    names = {r["email"]: r["name"] for r in db.execute("SELECT email, name FROM users")}
    invited = {r["email"] for r in db.execute("SELECT email FROM invites")}
    return [{"email": e, "name": names.get(e), "is_admin": e in config.ADMIN_EMAILS,
             "invited": e in invited or e in config.ADMIN_EMAILS}
            for e in sorted(invited | config.ADMIN_EMAILS | set(names))]


@router.post("/admin/people", status_code=201)
def invite(body: InviteIn, user=Depends(admin_user), db=Depends(get_db)):
    db.execute("INSERT OR IGNORE INTO invites (email) VALUES (?)", (body.email,))
    return {"ok": True}


@router.delete("/admin/people/{email}", status_code=204)
def remove_person(email: str, delete_data: bool = False, user=Depends(admin_user), db=Depends(get_db)):
    """Toglie l'accesso. I dati restano, salvo delete_data; le voci condivise restano comunque a tutti."""
    email = email.lower()
    if email in config.ADMIN_EMAILS:
        raise HTTPException(409, "Gli amministratori si tolgono da ADMIN_EMAILS nel file .env")
    db.execute("DELETE FROM invites WHERE email = ?", (email,))
    if delete_data and (row := db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()):
        db.execute("DELETE FROM entries WHERE owner_id = ? AND shared = 0", (row["id"],))
        stored = [r["id"] for r in db.execute("SELECT id FROM files WHERE user_id = ?", (row["id"],))]
        db.execute("DELETE FROM users WHERE id = ?", (row["id"],))
        db.commit()
        for file_id in stored:
            file_path(file_id).unlink(missing_ok=True)
