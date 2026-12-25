import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from . import api, auth, config, db, files, pages

log = logging.getLogger("agenda")
STATIC = Path(__file__).parent / "static"


async def daily_backup():
    while True:
        try:
            await asyncio.to_thread(db.backup)
        except Exception:
            log.exception("Backup non riuscito")
        await asyncio.sleep(24 * 3600)


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    task = asyncio.create_task(daily_backup())
    yield
    task.cancel()


app = FastAPI(title="Agenda", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def protect(request: Request, call_next):
    # Un altro sito non può aggiungere questa intestazione: blocca le richieste falsificate (CSRF).
    if request.method not in ("GET", "HEAD") and request.headers.get("x-agenda") != "1":
        response = JSONResponse({"detail": "Richiesta non valida"}, 403)
    else:
        response = await call_next(request)
    h = response.headers
    h["Content-Security-Policy"] = ("default-src 'self'; img-src 'self' data:; object-src 'none'; "
                                    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    h["X-Content-Type-Options"] = "nosniff"
    h["Referrer-Policy"] = "same-origin"
    if config.IS_HTTPS:
        h["Strict-Transport-Security"] = "max-age=31536000"
    h["Cache-Control"] = "no-store" if request.url.path.startswith(("/api", "/auth")) else "no-cache"
    return response


app.add_middleware(SessionMiddleware, secret_key=config.secret_key(), session_cookie="agenda_session",
                   max_age=90 * 24 * 3600, same_site="lax", https_only=config.IS_HTTPS)
app.include_router(auth.router)
app.include_router(api.router)
app.include_router(pages.router)
app.include_router(files.router)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/config")
def public_config():
    return {"dev_login": config.DEV_LOGIN}


@app.get("/sw.js")
def service_worker():
    return FileResponse(STATIC / "sw.js", media_type="text/javascript")


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")
