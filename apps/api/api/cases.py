"""Case routes: a thin layer over engine.workflow, which stays the only source of who may do what.

Cases live in process memory for now, so a restart starts every case again from moi_tao.
"""

from __future__ import annotations

import json
from dataclasses import asdict
from functools import cache
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from engine import DataStore, evaluate_case
from engine.data import num
from engine.workflow import TRANSITIONS, AdvisoryCase

from .users import DemoUser, current_user

router = APIRouter(prefix="/api/cases", tags=["cases"])
User = Annotated[DemoUser, Depends(current_user)]

_cases: dict[str, AdvisoryCase] = {}


class CaseSummary(BaseModel):
    sme_id: str
    ten_doanh_nghiep: str
    loai_hinh: str
    nganh: str
    pham_vi_tu_van: str
    ngay_chi_trong_yeu: str


class WeekView(BaseModel):
    week: int
    start: str
    end: str
    inflow: int
    outflow: int
    balance: int


class CashView(BaseModel):
    opening: int
    weeks: list[WeekView]
    lowest: int
    lowest_week: int
    first_negative_week: int | None
    negative_weeks: int
    factual_deficit: int
    buffer: int
    need: int
    recovery_week: int | None
    evidence: dict[str, str]  # rule id -> evidence id


class CaseDetail(BaseModel):
    summary: CaseSummary
    state: str
    allowed_events: list[str]  # events the signed-in user may fire in this state
    cash: CashView | None


class Consent(BaseModel):
    cic: bool
    customer_data: bool


class EvidenceView(BaseModel):
    evidence_id: str
    rule_id: str
    subject: str | None
    inputs: dict[str, Any]
    output: Any
    passed: bool | None
    fix_hint: str | None
    rule_set_version: str
    data_date: str


class AuditEntry(BaseModel):
    seq: int
    event: str
    actor: str
    role: str
    from_state: str
    to_state: str
    accepted: bool
    detail: dict[str, Any]
    evidence_ids: list[str]
    recorded_at: str


@cache
def _summaries() -> dict[str, CaseSummary]:
    store = DataStore()
    try:
        return {r["sme_id"]: CaseSummary(**r) for r in store.case_summaries()}
    finally:
        store.close()


def _plain(value: Any) -> Any:
    """Decimals and dates as strings, so no rate or amount passes through a float."""
    return json.loads(json.dumps(value, default=str))


def _open(sme_id: str, user: DemoUser) -> AdvisoryCase:
    if sme_id not in _summaries() or (user.role == "khach_hang" and user.sme_id != sme_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"no case {sme_id}")
    return _cases.setdefault(sme_id, AdvisoryCase(sme_id))


def _staff_only(user: DemoUser) -> None:
    if user.role == "khach_hang":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "staff only")


def _detail(case: AdvisoryCase, user: DemoUser) -> CaseDetail:
    events = [e for (s, e), (role, _) in TRANSITIONS.items() if s == case.state and role == user.role]
    cash = None
    # Customers see an approved recommendation only, never the working figures.
    if case.result and user.role != "khach_hang":
        c, weeks = case.result.cash, case.result.data.weeks
        cash = CashView(
            opening=num(case.result.data.case, "tien_kha_dung_vnd"),
            weeks=[
                WeekView(week=w.week, start=str(w.start), end=str(w.end), inflow=w.inflow, outflow=w.outflow, balance=b)
                for w, b in zip(weeks, c.balances)
            ],
            lowest=c.lowest,
            lowest_week=c.lowest_week,
            first_negative_week=c.first_negative_week,
            negative_weeks=c.negative_weeks,
            factual_deficit=c.factual_deficit,
            buffer=c.buffer,
            need=c.need,
            recovery_week=c.recovery_week,
            evidence=c.evidence,
        )
    return CaseDetail(summary=_summaries()[case.case_id], state=case.state, allowed_events=events, cash=cash)


@router.get("")
def list_cases(user: User, q: str = "", limit: int = 50) -> list[CaseSummary]:
    rows = _summaries().values()
    if user.role == "khach_hang":
        rows = [r for r in rows if r.sme_id == user.sme_id]
    needle = q.strip().lower()
    return [r for r in rows if needle in r.sme_id.lower() or needle in r.ten_doanh_nghiep.lower()][:limit]


@router.get("/{sme_id}")
def get_case(sme_id: str, user: User) -> CaseDetail:
    return _detail(_open(sme_id, user), user)


@router.post("/{sme_id}/consent")
def record_consent(sme_id: str, body: Consent, user: User) -> CaseDetail:
    """The RM records CIC and data consent; the system then runs the rule engine on the case."""
    case = _open(sme_id, user)
    case.fire("record_consent", actor=user.id, role=user.role, cic=body.cic, customer_data=body.customer_data)
    store = DataStore()
    try:
        result = evaluate_case(store, sme_id)
    finally:
        store.close()
    case.fire("run_engine", actor="rule-engine", role="system", result=result)
    return _detail(case, user)


@router.get("/{sme_id}/evidence/{evidence_id}")
def get_evidence(sme_id: str, evidence_id: str, user: User) -> EvidenceView:
    _staff_only(user)
    case = _open(sme_id, user)
    if case.result is None or evidence_id not in case.result.ledger:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"no evidence {evidence_id}")
    return EvidenceView(**_plain(asdict(case.result.ledger[evidence_id])))


@router.get("/{sme_id}/audit")
def get_audit(sme_id: str, user: User) -> list[AuditEntry]:
    _staff_only(user)
    return [AuditEntry(**_plain(asdict(e))) for e in _open(sme_id, user).log]
