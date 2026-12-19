"""The append-only audit log in SQLite. It is the only stored state: a case is rebuilt from it.

Triggers refuse UPDATE and DELETE, so an entry once written stays as written.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from dataclasses import astuple
from pathlib import Path

from engine.workflow import LogEntry

SCHEMA = """
CREATE TABLE IF NOT EXISTS audit_log (
    seq INTEGER NOT NULL,
    case_id TEXT NOT NULL,
    event TEXT NOT NULL,
    actor TEXT NOT NULL,
    role TEXT NOT NULL,
    from_state TEXT NOT NULL,
    to_state TEXT NOT NULL,
    accepted INTEGER NOT NULL,
    detail TEXT NOT NULL,
    evidence_ids TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    PRIMARY KEY (case_id, seq)
);
CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
-- A customer's own account (BR-28): one per case, made when the customer first proves the code sent to them.
-- It holds no tax code and no contact detail.
CREATE TABLE IF NOT EXISTS accounts (
    sme_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
);
"""

# LogEntry's fields, in order.
COLUMNS = "seq, case_id, event, actor, role, from_state, to_state, accepted, detail, evidence_ids, recorded_at"


class CaseStore:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._con = sqlite3.connect(path, check_same_thread=False)
        self._con.execute("PRAGMA journal_mode=WAL")
        self._con.executescript(SCHEMA)
        self._lock = threading.Lock()

    def entries(self, case_id: str) -> list[LogEntry]:
        with self._lock:
            sql = f"SELECT {COLUMNS} FROM audit_log WHERE case_id = ? ORDER BY seq"
            rows = self._con.execute(sql, (case_id,)).fetchall()
        return [
            LogEntry(seq, cid, ev, actor, role, frm, to, bool(ok), json.loads(detail), tuple(json.loads(ids)), at)
            for seq, cid, ev, actor, role, frm, to, ok, detail, ids, at in rows
        ]

    def latest(self) -> list[tuple[str, str, str]]:
        """Each case that has a log, as (case_id, state, recorded_at) from its last entry, most recent first.

        A refused event keeps its from_state as to_state, so the last entry always holds the case's state.
        """
        with self._lock:
            sql = (
                "SELECT case_id, to_state, recorded_at FROM audit_log a"
                " WHERE seq = (SELECT MAX(seq) FROM audit_log WHERE case_id = a.case_id)"
                " ORDER BY recorded_at DESC, case_id"
            )
            return self._con.execute(sql).fetchall()

    def add_account(self, sme_id: str, created_at: str) -> bool:
        """Creates the customer account of a case; False when it already exists."""
        with self._lock, self._con:
            cur = self._con.execute("INSERT OR IGNORE INTO accounts VALUES (?, ?)", (sme_id, created_at))
            return cur.rowcount == 1

    def append(self, entries: list[LogEntry]) -> None:
        rows = []
        for e in entries:
            row = list(astuple(e))
            row[8] = json.dumps(e.detail, ensure_ascii=False, default=str)
            row[9] = json.dumps(list(e.evidence_ids))
            rows.append(row)
        with self._lock, self._con:
            self._con.executemany(f"INSERT INTO audit_log ({COLUMNS}) VALUES ({', '.join('?' * 11)})", rows)
