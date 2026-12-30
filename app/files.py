"""File caricati: schede di allenamento, diete e immagini della vision board."""
import logging
import secrets
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse

from . import config
from .auth import current_user
from .db import get_db

log = logging.getLogger("agenda.files")
router = APIRouter(prefix="/api/files")
Kind = Literal["workout", "diet"]
MAX_BYTES = 15 * 1024 * 1024


def file_path(file_id: str) -> Path:
    return config.DATA_DIR / "files" / file_id


def remove_file(file_id: str) -> None:
    """Da chiamare dopo aver tolto la riga dal database: per l'utente il file è già eliminato,
    quindi un problema sul disco (per esempio i permessi della cartella) va nei log, non in un errore."""
    try:
        file_path(file_id).unlink(missing_ok=True)
    except OSError:
        log.exception("File %s eliminato dall'app ma rimasto sul disco", file_id)


def detect(data: bytes) -> str | None:
    """Il tipo si ricava dal contenuto: nome ed estensione dichiarati non sono affidabili."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    return None


@router.post("", status_code=201)
async def upload(request: Request, name: Annotated[str, Query(min_length=1, max_length=200)],
                 month: Annotated[str | None, Query(pattern=r"^[12]\d{3}-(0[1-9]|1[0-2])$")] = None,
                 kind: Kind = "workout", user=Depends(current_user), db=Depends(get_db)):
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "File troppo grande: il massimo è 15 MB")
    mime = detect(bytes(data[:16]))
    if not mime:
        raise HTTPException(415, "Formato non ammesso: usa PDF, JPEG, PNG o WebP")
    file_id = secrets.token_hex(16)
    file_path(file_id).parent.mkdir(exist_ok=True)
    file_path(file_id).write_bytes(data)
    db.execute("INSERT INTO files (id, user_id, name, mime, month, kind) VALUES (?, ?, ?, ?, ?, ?)",
               (file_id, user["id"], name, mime, month, kind))
    return {"id": file_id, "name": name, "mime": mime}


@router.get("")
def list_files(month: str, kind: Kind = "workout", user=Depends(current_user), db=Depends(get_db)):
    return [dict(r) for r in db.execute(
        "SELECT id, name, mime FROM files WHERE user_id = ? AND month = ? AND kind = ? ORDER BY rowid",
        (user["id"], month, kind))]


def own_file(db, file_id: str, user):
    row = db.execute("SELECT * FROM files WHERE id = ? AND user_id = ?", (file_id, user["id"])).fetchone()
    if not row:
        raise HTTPException(404, "File non trovato")
    return row


@router.get("/{file_id}")
def download(file_id: str, user=Depends(current_user), db=Depends(get_db)):
    row = own_file(db, file_id, user)
    return FileResponse(file_path(row["id"]), media_type=row["mime"], filename=row["name"],
                        content_disposition_type="inline")


@router.delete("/{file_id}", status_code=204)
def delete(file_id: str, user=Depends(current_user), db=Depends(get_db)):
    row = own_file(db, file_id, user)
    db.execute("DELETE FROM files WHERE id = ?", (row["id"],))
    db.commit()
    remove_file(row["id"])
