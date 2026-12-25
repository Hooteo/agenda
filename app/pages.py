"""Pagine del diario: testi del giorno, del mese e dell'anno, turni, obiettivi, locali, feste, viaggi, vision board."""
import re
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field, StringConstraints

from .api import Body, Cents, Day, Note, Text, own_row, update
from .auth import current_user
from .db import get_db
from .files import own_file

router = APIRouter(prefix="/api")

FIELDS = {
    "day": {"phrase", "breakfast", "lunch", "dinner", "snack", "sport", "sport_note", "water", "notes"},
    "month": {"favorites", "horoscope"},
    "year": {"motto"},
}


def period_kind(period: str) -> str:
    """'2027-01-05' -> day, '2027-01' -> month, '2027' -> year"""
    if re.fullmatch(r"[12]\d{3}(-\d\d){0,2}", period):
        try:
            date.fromisoformat(period + "-01" * (2 - period.count("-")))
            return ("year", "month", "day")[period.count("-")]
        except ValueError:
            pass
    raise HTTPException(422, "Periodo non valido")


class PageIn(Body):
    body: Annotated[str, StringConstraints(max_length=10_000)]


@router.get("/pages/{period}")
def get_page(period: str, user=Depends(current_user), db=Depends(get_db)):
    period_kind(period)
    return {r["field"]: r["body"] for r in db.execute(
        "SELECT field, body FROM pages WHERE user_id = ? AND period = ?", (user["id"], period))}


@router.put("/pages/{period}/{field}")
def set_page(period: str, field: str, body: PageIn, user=Depends(current_user), db=Depends(get_db)):
    if field not in FIELDS[period_kind(period)]:
        raise HTTPException(404, "Campo sconosciuto")
    db.execute("INSERT INTO pages VALUES (?, ?, ?, ?) ON CONFLICT (user_id, period, field) "
               "DO UPDATE SET body = excluded.body", (user["id"], period, field, body.body))
    return {"ok": True}


Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Coord = Annotated[float, Field(ge=0, le=20)]


class ShiftIn(Body):
    date: Day
    start: Time
    end: Time
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    icon: Literal["🏥", "🏠", "💻", "📞", "🌙", "💼"]


class GoalIn(Body):
    period: Annotated[str, StringConstraints(pattern=r"^[12]\d{3}(-(0[1-9]|1[0-2]))?$")]
    area: Literal["", "personal", "professional"] = ""
    text: Text
    done: bool = False


class PlaceIn(Body):
    name: Text
    kind: Literal["ristorante", "bar", "spiaggia", "altro"] = "ristorante"
    city: Short = ""
    visited: bool = False
    favorite: bool = False
    summer: bool = False
    notes: Note = ""


class PlanIn(Body):
    kind: Literal["party", "trip"]
    title: Text
    place: Short = ""
    date_from: Day | None = None
    date_to: Day | None = None
    budget_cents: Cents | None = None
    notes: Note = ""


class PlanItemIn(Body):
    plan_id: int
    section: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    text: Text
    done: bool = False


class BoardItemIn(Body):
    file_id: str | None = None
    text: Note = ""
    x: Coord
    y: Coord
    w: Annotated[float, Field(ge=0.05, le=1)]


def crud(path: str, table: str, model: type[Body], check=None) -> None:
    """Le quattro operazioni di base, sempre limitate alle righe dell'utente."""

    @router.get(f"/{path}", name=f"list_{table}")
    def list_rows(user=Depends(current_user), db=Depends(get_db)):
        return [dict(r) for r in db.execute(f"SELECT * FROM {table} WHERE user_id = ? ORDER BY id", (user["id"],))]

    @router.post(f"/{path}", status_code=201, name=f"create_{table}")
    def create(body: model, user=Depends(current_user), db=Depends(get_db)):
        if check:
            check(db, body, user)
        f = {"user_id": user["id"], **body.model_dump(mode="json")}
        columns = ", ".join(f'"{k}"' for k in f)
        return {"id": db.execute(f"INSERT INTO {table} ({columns}) VALUES ({', '.join('?' * len(f))})",
                                 tuple(f.values())).lastrowid}

    @router.put(f"/{path}/{{row_id}}", name=f"edit_{table}")
    def edit(row_id: int, body: model, user=Depends(current_user), db=Depends(get_db)):
        own_row(db, table, row_id, user)
        if check:
            check(db, body, user)
        update(db, table, row_id, {f'"{k}"': v for k, v in body.model_dump(mode="json").items()})
        return {"ok": True}

    @router.delete(f"/{path}/{{row_id}}", status_code=204, name=f"delete_{table}")
    def delete(row_id: int, user=Depends(current_user), db=Depends(get_db)):
        own_row(db, table, row_id, user)
        db.execute(f"DELETE FROM {table} WHERE id = ?", (row_id,))


crud("shifts", "shifts", ShiftIn)
crud("goals", "goals", GoalIn)
crud("places", "places", PlaceIn)
crud("plans", "plans", PlanIn)
crud("plan-items", "plan_items", PlanItemIn, lambda db, b, user: own_row(db, "plans", b.plan_id, user))
crud("board", "board_items", BoardItemIn, lambda db, b, user: b.file_id and own_file(db, b.file_id, user))
