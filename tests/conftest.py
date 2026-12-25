import os
import tempfile

os.environ.update(DATA_DIR=tempfile.mkdtemp(), BASE_URL="http://localhost:8000", DEV_LOGIN="1",
                  ADMIN_EMAILS="admin@example.com", SECRET_KEY="solo-per-i-test", TZ="Europe/Rome")

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app


@pytest.fixture
def people():
    """Ritorna una funzione che apre una sessione per l'indirizzo dato, su un database vuoto."""
    db.init()
    con = db.connect()
    for table in ("entries", "invites", "users"):
        con.execute(f"DELETE FROM {table}")
    con.commit()
    con.close()

    def client(email=None):
        c = TestClient(app, base_url="http://localhost:8000", headers={"X-Agenda": "1"})
        if email:
            c.get("/auth/dev", params={"email": email}, follow_redirects=False)
        return c

    admin = client("admin@example.com")
    for name in ("anna", "bruno"):
        assert admin.post("/api/admin/people", json={"email": f"{name}@example.com"}).status_code == 201
    return client
