"""Durable record of every payout the gateway was asked to send (SQLite, one process)."""
from __future__ import annotations

import json
import sqlite3
import threading
from typing import Any, Callable

SCHEMA = """
CREATE TABLE IF NOT EXISTS payouts (
  reference TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  amount INTEGER NOT NULL,
  msisdn_masked TEXT NOT NULL,
  key_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('submitting','succeeded','pending','failed','uncertain')),
  state_reason TEXT NOT NULL,
  provider_status TEXT,
  provider_status_code TEXT,
  provider_status_message TEXT,
  provider_transaction_status TEXT,
  provider_transaction_reference TEXT,
  provider_mno_reference TEXT,
  status_checks INTEGER NOT NULL DEFAULT 0,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS nonces (
  key_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at REAL NOT NULL,
  PRIMARY KEY (key_id, nonce)
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at REAL NOT NULL,
  reference TEXT,
  event TEXT NOT NULL,
  detail TEXT NOT NULL
);
"""
PROVIDER_COLUMNS = (
    "provider_status",
    "provider_status_code",
    "provider_status_message",
    "provider_transaction_status",
    "provider_transaction_reference",
    "provider_mno_reference",
)


class Store:
    def __init__(self, path: str, clock: Callable[[], float]) -> None:
        self._clock = clock
        self._lock = threading.RLock()
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA synchronous=FULL")
        self._db.executescript(SCHEMA)

    def close(self) -> None:
        with self._lock:
            self._db.close()

    def _event(self, reference: str | None, event: str, detail: dict[str, Any]) -> None:
        self._db.execute(
            "INSERT INTO events (at, reference, event, detail) VALUES (?,?,?,?)",
            (self._clock(), reference, event, json.dumps(detail, sort_keys=True, default=str)),
        )

    def _tx(self, work: Callable[[], Any]) -> Any:
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                result = work()
                self._db.execute("COMMIT")
                return result
            except BaseException:
                self._db.execute("ROLLBACK")
                raise

    def get(self, reference: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._db.execute("SELECT * FROM payouts WHERE reference=?", (reference,)).fetchone()
        return dict(row) if row else None

    def claim(self, reference: str, fingerprint: str, amount: int, msisdn_masked: str, key_id: str) -> tuple[dict[str, Any], bool]:
        """Save the payout as 'submitting' before any provider call. Returns (record, created)."""

        def work() -> tuple[dict[str, Any], bool]:
            row = self._db.execute("SELECT * FROM payouts WHERE reference=?", (reference,)).fetchone()
            if row:
                return dict(row), False
            now = self._clock()
            self._db.execute(
                "INSERT INTO payouts (reference, fingerprint, amount, msisdn_masked, key_id, state, state_reason, created_at, updated_at)"
                " VALUES (?,?,?,?,?,'submitting','claimed_before_provider_call',?,?)",
                (reference, fingerprint, amount, msisdn_masked, key_id, now, now),
            )
            self._event(reference, "payout_claimed", {"amount": amount, "msisdn_masked": msisdn_masked, "key_id": key_id})
            row = self._db.execute("SELECT * FROM payouts WHERE reference=?", (reference,)).fetchone()
            return dict(row), True

        return self._tx(work)

    def _update(self, reference: str, from_states: tuple[str, ...], state: str, reason: str, provider: dict[str, Any], event: str, count_check: bool) -> dict[str, Any] | None:
        def work() -> dict[str, Any] | None:
            marks = ",".join("?" * len(from_states))
            sets = "".join(f", {c}=COALESCE(?, {c})" for c in PROVIDER_COLUMNS)
            bump = ", status_checks=status_checks+1" if count_check else ""
            cur = self._db.execute(
                f"UPDATE payouts SET state=?, state_reason=?, updated_at=?{sets}{bump} WHERE reference=? AND state IN ({marks})",
                (state, reason, self._clock(), *[provider.get(c) for c in PROVIDER_COLUMNS], reference, *from_states),
            )
            if cur.rowcount != 1:
                return None
            self._event(reference, event, {"state": state, "reason": reason, **provider})
            return dict(self._db.execute("SELECT * FROM payouts WHERE reference=?", (reference,)).fetchone())

        return self._tx(work)

    def finish(self, reference: str, state: str, reason: str, provider: dict[str, Any]) -> dict[str, Any] | None:
        """Record the outcome of the single provider call. Only a 'submitting' record can be finished."""
        return self._update(reference, ("submitting",), state, reason, provider, "payout_outcome", False)

    def apply_status(self, reference: str, from_states: tuple[str, ...], state: str, reason: str, provider: dict[str, Any]) -> dict[str, Any] | None:
        return self._update(reference, from_states, state, reason, provider, "status_lookup_applied", True)

    def note(self, reference: str | None, event: str, detail: dict[str, Any]) -> None:
        self._tx(lambda: self._event(reference, event, detail))

    def recover_incomplete(self) -> int:
        """A record still 'submitting' at start means the process stopped mid-call: outcome unknown."""

        def work() -> int:
            rows = self._db.execute("SELECT reference FROM payouts WHERE state='submitting'").fetchall()
            for row in rows:
                self._db.execute(
                    "UPDATE payouts SET state='uncertain', state_reason='gateway_interrupted_during_submission', updated_at=? WHERE reference=?",
                    (self._clock(), row["reference"]),
                )
                self._event(row["reference"], "payout_outcome", {"state": "uncertain", "reason": "gateway_interrupted_during_submission"})
            return len(rows)

        return self._tx(work)

    def use_nonce(self, key_id: str, nonce: str, expires_at: float) -> bool:
        def work() -> bool:
            self._db.execute("DELETE FROM nonces WHERE expires_at < ?", (self._clock(),))
            try:
                self._db.execute("INSERT INTO nonces (key_id, nonce, expires_at) VALUES (?,?,?)", (key_id, nonce, expires_at))
            except sqlite3.IntegrityError:
                return False
            return True

        return self._tx(work)

    def events(self, reference: str | None = None) -> list[dict[str, Any]]:
        with self._lock:
            if reference is None:
                rows = self._db.execute("SELECT * FROM events ORDER BY id").fetchall()
            else:
                rows = self._db.execute("SELECT * FROM events WHERE reference=? ORDER BY id", (reference,)).fetchall()
        return [dict(r) for r in rows]
