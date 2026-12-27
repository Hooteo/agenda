import sqlite3
from datetime import datetime

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  google_sub TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS invites (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  shared INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  time TEXT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'event',
  done INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT 'none',
  recur TEXT NOT NULL DEFAULT 'none',
  recur_until TEXT
);
CREATE INDEX IF NOT EXISTS entries_date ON entries(date);
CREATE TABLE IF NOT EXISTS entry_exceptions (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  skipped INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entry_id, date)
);
CREATE TABLE IF NOT EXISTS moods (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, date)
);
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  amount_cents INTEGER NOT NULL,
  category TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  next_month TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS expenses_user_date ON expenses(user_id, date);
-- Solo quelle aggiunte da ognuno: le categorie comuni stanno in config.py.
CREATE TABLE IF NOT EXISTS expense_categories (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS budgets (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  PRIMARY KEY (user_id, category)
);
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  creator TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo',
  favorite INTEGER NOT NULL DEFAULT 0,
  rating INTEGER,
  season INTEGER,
  episode INTEGER,
  finished_on TEXT,
  notes TEXT NOT NULL DEFAULT ''
);
-- Testi liberi delle pagine: period è un giorno, un mese o un anno.
CREATE TABLE IF NOT EXISTS pages (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  field TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (user_id, period, field)
);
-- Icone scelte dagli utenti, scaricate una volta sola. Le emoji non passano da qui.
CREATE TABLE IF NOT EXISTS icons (
  name TEXT PRIMARY KEY,
  svg TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS labels (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  start TEXT NOT NULL,
  "end" TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shifts_user_date ON shifts(user_id, date);
-- Giorni in cui un evento che si ripete non c'è, perché eliminato o modificato da solo.
CREATE TABLE IF NOT EXISTS shift_skips (
  shift_id INTEGER NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  PRIMARY KEY (shift_id, date)
);
CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  area TEXT NOT NULL,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS places (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  visited INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  summer INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  date_from TEXT,
  date_to TEXT,
  budget_cents INTEGER,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS plan_items (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);
-- Il contenuto dei file sta in DATA_DIR/files, con l'id come nome.
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  month TEXT,
  kind TEXT NOT NULL DEFAULT 'workout'
);
CREATE TABLE IF NOT EXISTS board_items (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_id TEXT REFERENCES files(id) ON DELETE CASCADE,
  text TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL,
  y REAL NOT NULL,
  w REAL NOT NULL
);
"""


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(config.DB_PATH, check_same_thread=False, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init() -> None:
    con = connect()
    con.execute("PRAGMA journal_mode = WAL")
    con.executescript(SCHEMA)
    migrate_labels(con)
    migrate_files(con)
    migrate_notes(con)
    migrate_shift_recur(con)
    con.commit()
    con.close()


def migrate_files(con) -> None:
    """I file del mese caricati prima della dieta sono tutti schede di allenamento."""
    if "kind" not in {c["name"] for c in con.execute("PRAGMA table_info(files)")}:
        con.execute("ALTER TABLE files ADD COLUMN kind TEXT NOT NULL DEFAULT 'workout'")


def migrate_notes(con) -> None:
    """Note di impegni e turni. In entry_exceptions vale solo per quella ripetizione; NULL = quella della serie."""
    for table, kind in (("entries", "TEXT NOT NULL DEFAULT ''"), ("shifts", "TEXT NOT NULL DEFAULT ''"), ("entry_exceptions", "TEXT")):
        if "note" not in {c["name"] for c in con.execute(f"PRAGMA table_info({table})")}:
            con.execute(f"ALTER TABLE {table} ADD COLUMN note {kind}")


def migrate_shift_recur(con) -> None:
    """Eventi che si ripetono. series_id lega alla serie i giorni modificati da soli."""
    if "recur" not in {c["name"] for c in con.execute("PRAGMA table_info(shifts)")}:
        con.execute("ALTER TABLE shifts ADD COLUMN recur TEXT NOT NULL DEFAULT 'none'")
        con.execute("ALTER TABLE shifts ADD COLUMN recur_until TEXT")
        con.execute("ALTER TABLE shifts ADD COLUMN series_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL")


def migrate_labels(con) -> None:
    """Porta alle etichette personali i database creati prima: ognuno ritrova solo quelle che ha usato."""
    if "label_id" in {c["name"] for c in con.execute("PRAGMA table_info(shifts)")}:
        return
    old_icons = {"🏥": "#0f766e", "💼": "#2459c4", "🏠": "#2e7d32", "💻": "#6b4bc4", "📞": "#b83c0b", "🌙": "#434a94"}
    old_colors = {"blue": ("Lavoro", "💼", "#2459c4"), "green": ("Casa", "🏠", "#2e7d32"),
                  "orange": ("Salute", "❤️", "#b83c0b"), "pink": ("Personale", "⭐", "#be2f6b")}
    con.execute("BEGIN")
    con.execute("ALTER TABLE shifts ADD COLUMN color TEXT NOT NULL DEFAULT '#51606f'")
    con.execute("ALTER TABLE shifts ADD COLUMN label_id INTEGER REFERENCES labels(id) ON DELETE SET NULL")
    con.execute("ALTER TABLE entries ADD COLUMN icon TEXT NOT NULL DEFAULT ''")
    con.execute("ALTER TABLE entries ADD COLUMN label_id INTEGER REFERENCES labels(id) ON DELETE SET NULL")

    def label(user_id, name, icon, color):
        found = con.execute("SELECT id FROM labels WHERE user_id = ? AND name = ? AND icon = ?", (user_id, name, icon)).fetchone()
        return found["id"] if found else con.execute(
            "INSERT INTO labels (user_id, name, icon, color) VALUES (?, ?, ?, ?)", (user_id, name, icon, color)).lastrowid

    for s in con.execute("SELECT DISTINCT user_id, label, icon FROM shifts").fetchall():
        color = old_icons.get(s["icon"], "#51606f")
        con.execute("UPDATE shifts SET label_id = ?, color = ? WHERE user_id = ? AND label = ? AND icon = ?",
                    (label(s["user_id"], s["label"], s["icon"], color), color, *s))
    # Nelle voci condivise il colore non si vedeva: lì non diventa un'etichetta.
    con.execute("UPDATE entries SET color = 'none' WHERE shared = 1 OR owner_id IS NULL")
    for e in con.execute("SELECT DISTINCT owner_id, color FROM entries WHERE color != 'none'").fetchall():
        name, icon, color = old_colors[e["color"]]
        con.execute("UPDATE entries SET label_id = ?, icon = ?, color = ? WHERE owner_id = ? AND color = ?",
                    (label(e["owner_id"], name, icon, color), icon, color, *e))


def get_db():
    """Una connessione per richiesta: commit se va a buon fine, rollback se c'è un errore."""
    con = connect()
    try:
        yield con
        con.commit()
    except BaseException:
        con.rollback()
        raise
    finally:
        con.close()


def backup():
    """Copia coerente del database, sicura anche con l'app accesa. Tiene le ultime BACKUP_KEEP."""
    folder = config.DATA_DIR / "backups"
    folder.mkdir(exist_ok=True)
    target = folder / f"agenda-{datetime.now():%Y%m%d-%H%M%S}.db"
    src, dst = connect(), sqlite3.connect(target)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    for old in sorted(folder.glob("agenda-*.db"))[:-config.BACKUP_KEEP]:
        old.unlink()
    return target
