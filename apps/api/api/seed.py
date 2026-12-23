"""Resets the audit log and fills it with sample cases, for a demo that starts from a known set.

    python -m api.seed reset [--if-stale]   # back up app.sqlite and start an empty one
    python -m api.seed samples              # the RM records consent on each sample case not yet logged

reset moves the database aside as app.<UTC time>.sqlite and never deletes it. With --if-stale it does so
only when a case was computed under another RULE_SET_VERSION, since such a case refuses to replay (409).
Run reset while no API process has the database open: the container runs it before uvicorn starts.

samples goes through the same route the RM uses: consent, the engine, then the agent drafts with the
model the settings name, so each case waits for the RM's review. A case that already has a log is left
as it is, so running samples twice adds nothing. The four cases with customer accounts are not samples:
their customers walk through consent themselves.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from datetime import UTC, datetime
from pathlib import Path

from engine.params import RULE_SET_VERSION
from fastapi import HTTPException

from . import cases
from .settings import settings
from .users import DEMO_USERS

# One case for each kind of conclusion and scope; none has a customer account.
SAMPLE_CASES = (
    "SME0030",  # D05, market: a loan from another bank, with VPBank's closest option
    "SME0002",  # D05, market: supply-chain finance; the buyer's early payment covers the need
    "SME0026",  # D05, market: drawing the existing line; the supplier's deferral covers the need
    "SME0010",  # D05, market: an agricultural loan repaid from the harvest
    "SME1092",  # D05, VPBank only: factoring a confirmed receivable
    "SME1061",  # D05, VPBank only: a revolving line
    "SME0003",  # D01: no need for capital
    "SME0012",  # D02: pause lending, the shortfall is structural
    "SME0006",  # D03: no product is eligible yet
    "SME1322",  # D04: no dated repayment source
)


def stale_versions(path: Path) -> set[str]:
    """The rule set versions, other than this one, that cases in the database were computed under."""
    if not path.exists():
        return set()
    con = sqlite3.connect(path)
    try:
        rows = con.execute("SELECT detail FROM audit_log WHERE event = 'run_engine' AND accepted = 1").fetchall()
    except sqlite3.OperationalError:  # no audit_log table yet
        return set()
    finally:
        con.close()
    return {json.loads(d)["rule_set_version"] for (d,) in rows} - {RULE_SET_VERSION}


def reset(path: Path, if_stale: bool) -> None:
    stale = stale_versions(path)
    if if_stale and not stale:
        print(f"{path}: every case is on rule set {RULE_SET_VERSION}, kept")
        return
    if not path.exists():
        print(f"{path}: nothing to reset")
        return
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    backup = path.with_name(f"{path.stem}.{stamp}{path.suffix}")
    # Checkpoint the write-ahead log into the file first, so the backup is the whole database.
    con = sqlite3.connect(path)
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    con.close()
    path.rename(backup)
    for suffix in ("-wal", "-shm"):
        path.with_name(path.name + suffix).unlink(missing_ok=True)
    why = f" (cases on rule set {', '.join(sorted(stale))})" if stale else ""
    print(f"{path}: moved to {backup.name}{why}")


def samples() -> int:
    rm = DEMO_USERS["rm-01"]
    failed = 0
    for sme_id in SAMPLE_CASES:
        if cases.case_store().entries(sme_id):
            print(f"{sme_id}: already logged, left as it is")
            continue
        try:
            detail = cases.record_consent(sme_id, cases.Consent(cic=True, customer_data=True, channel="giay"), rm, "vi")
        except HTTPException as e:  # the model failed: the case stays computed, and the RM can ask again
            failed += 1
            print(f"{sme_id}: {e.detail}", flush=True)
            continue
        print(f"{sme_id}: {detail.state}", flush=True)
    return failed


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("reset").add_argument("--if-stale", action="store_true")
    sub.add_parser("samples")
    args = parser.parse_args()
    if args.command == "reset":
        reset(settings().h4b_app_db, args.if_stale)
    else:
        sys.exit(1 if samples() else 0)


if __name__ == "__main__":
    main()
