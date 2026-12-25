"""Accesso con Google (OpenID Connect), consentito solo agli indirizzi invitati."""
import logging

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse

from . import config
from .db import get_db

log = logging.getLogger("agenda.auth")
router = APIRouter(prefix="/auth")

oauth = OAuth()
oauth.register(
    "google",
    client_id=config.GOOGLE_CLIENT_ID,
    client_secret=config.GOOGLE_CLIENT_SECRET,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile", "code_challenge_method": "S256"},
)


def is_invited(db, email: str) -> bool:
    return email in config.ADMIN_EMAILS or bool(
        db.execute("SELECT 1 FROM invites WHERE email = ?", (email,)).fetchone())


def sign_in(request: Request, db, sub: str, email: str, name: str) -> bool:
    email = email.strip().lower()
    if not is_invited(db, email):
        return False
    row = db.execute("SELECT id FROM users WHERE google_sub = ?", (sub,)).fetchone()
    if row:
        uid = row["id"]
        db.execute("UPDATE users SET email = ?, name = ? WHERE id = ?", (email, name, uid))
    else:
        uid = db.execute("INSERT INTO users (google_sub, email, name) VALUES (?, ?, ?)",
                         (sub, email, name)).lastrowid
    db.commit()
    request.session.clear()
    request.session["uid"] = uid
    return True


def current_user(request: Request, db=Depends(get_db)) -> dict:
    """L'invito è ricontrollato a ogni richiesta: chi viene rimosso perde subito l'accesso."""
    uid = request.session.get("uid")
    row = db.execute("SELECT id, email, name FROM users WHERE id = ?", (uid,)).fetchone() if uid else None
    if not row or not is_invited(db, row["email"]):
        raise HTTPException(401, "Accesso richiesto")
    return {**dict(row), "is_admin": row["email"] in config.ADMIN_EMAILS}


def admin_user(user=Depends(current_user)) -> dict:
    if not user["is_admin"]:
        raise HTTPException(403, "Solo l'amministratore può farlo")
    return user


@router.get("/login")
async def login(request: Request):
    if not (config.GOOGLE_CLIENT_ID and config.GOOGLE_CLIENT_SECRET):
        return RedirectResponse("/?errore=configurazione")
    try:
        return await oauth.google.authorize_redirect(
            request, f"{config.BASE_URL}/auth/callback", prompt="select_account")
    except Exception:
        log.exception("Impossibile contattare Google")
        return RedirectResponse("/?errore=google")


@router.get("/callback")
async def callback(request: Request, db=Depends(get_db)):
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError as exc:
        log.warning("Accesso Google non riuscito: %s", exc.error)
        return RedirectResponse("/?errore=google")
    except Exception:
        log.exception("Accesso Google non riuscito")
        return RedirectResponse("/?errore=google")
    info = token.get("userinfo") or {}
    if not info.get("sub") or not info.get("email") or info.get("email_verified") is not True:
        return RedirectResponse("/?errore=google")
    ok = sign_in(request, db, info["sub"], info["email"], info.get("name") or info["email"])
    return RedirectResponse("/" if ok else "/?errore=invito")


@router.post("/logout")
def logout(request: Request):
    request.session.clear()
    return {"ok": True}


if config.DEV_LOGIN:
    @router.get("/dev")
    def dev_login(request: Request, email: str, db=Depends(get_db)):
        if request.url.hostname not in config.LOCAL_HOSTS:
            raise HTTPException(403, "Accesso di prova solo da localhost")
        ok = sign_in(request, db, f"dev:{email.lower()}", email, email.split("@")[0].capitalize())
        return RedirectResponse("/" if ok else "/?errore=invito")
