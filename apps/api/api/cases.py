"""Case routes: a thin layer over engine.workflow, which stays the only source of who may do what.

The audit log in SQLite is the stored state. A case is rebuilt from it on first use and kept in
memory; every change appends its new log entries before the request returns.
"""

from __future__ import annotations

import json
import logging
import threading
import unicodedata
from collections.abc import AsyncIterable, Iterator
from contextlib import contextmanager
from dataclasses import asdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from functools import cache
from typing import Annotated, Any, Literal

from engine import CaseResult, DataStore, evaluate_case, params
from engine.actions import SKIP_REASONS
from engine.data import num
from engine.evidence import Ledger
from engine.handoff import EXISTING_LIMIT, REPAYMENT_SOURCE
from engine.output_check import PLACEHOLDER, CheckResult, Draft, filled, name_products, render
from engine.scenarios import Scenario
from engine.terms import TERMS
from engine.workflow import COMPUTED, SENT, TEMPLATE_WRITER, TRANSITIONS, AdvisoryCase, Rejected
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.sse import EventSourceResponse
from pydantic import BaseModel, Field
from pydantic_ai import AgentRunError

from .agent import template_draft, write_draft
from .assistant import AskDeps, Quote, Turn, answer_question, mask_question, stream_answer
from .settings import settings
from .store import CaseStore
from .users import DEMO_USERS, ERRORS, DemoUser, current_user

router = APIRouter(prefix="/api/cases", tags=["cases"])
_log = logging.getLogger(__name__)
User = Annotated[DemoUser, Depends(current_user)]
Language = Literal["vi", "en"]


def request_language(request: Request) -> Language:
    """The reader's interface language, which a draft or an answer asked for now is written in. A header of
    its own: a browser's Accept-Language says nothing of what the reader chose in the app."""
    return "en" if request.headers.get("x-lang") == "en" else "vi"


Lang = Annotated[Language, Depends(request_language)]

_cases: dict[str, AdvisoryCase] = {}
# One change at a time, so the cache and the stored log never disagree. A single API process
# owns the database; running several workers would need a lock in the database instead.
_lock = threading.RLock()


@cache
def case_store() -> CaseStore:
    return CaseStore(settings().h4b_app_db)


class CaseSummary(BaseModel):
    sme_id: str
    ten_doanh_nghiep: str
    loai_hinh: str
    nganh: str
    pham_vi_tu_van: str
    ngay_chi_trong_yeu: str


class RecentCase(BaseModel):
    sme_id: str
    ten_doanh_nghiep: str
    state: str
    updated_at: str


class WeekView(BaseModel):
    week: int
    start: str
    end: str
    inflow: int
    outflow: int
    balance: int


class NegativeStretchView(BaseModel):
    """One run of consecutive negative weeks, as rule C02 reports it."""

    from_week: int
    to_week: int
    lowest: int
    open_at_end: bool  # still negative at the last forecast week


class CashView(BaseModel):
    opening: int
    weeks: list[WeekView]
    lowest: int
    lowest_week: int
    first_negative_week: int | None
    negative_weeks: int
    negative_stretches: list[NegativeStretchView]
    factual_deficit: int
    buffer: int
    need: int
    recovery_week: int | None
    evidence: dict[str, str]  # rule id -> evidence id


class Segment(BaseModel):
    """A run of draft text, or one placeholder with the value it renders to."""

    text: str
    evidence_id: str | None = None


class CheckView(BaseModel):
    rule_id: str
    passed: bool
    detail: str


class DraftView(BaseModel):
    outcome: str
    product_id: str | None
    text: str  # with its {{evidence}} placeholders, for the RM to edit
    lang: Language  # the language it is written and checked in
    segments: list[Segment]
    model: dict[str, Any]  # name, parameters, prompt_version and usage, as logged at submit_draft
    from_template: bool  # the agent's drafts kept failing, so the deterministic template wrote this
    edited_by_rm: bool  # the approved text is the RM's edit, not the agent's draft
    failed_attempts: int  # drafts the O rules rejected since the case was last computed or returned
    max_attempts: int  # after this many, the template drafts instead of the model


class DecisionView(BaseModel):
    rule_id: str
    outcome: str
    product_id: str | None
    evidence_id: str


class RepaymentSource(BaseModel):
    """What repays a facility: a dated receivable, order or harvest, or cash back at the buffer."""

    kind: str
    document_id: str | None = None
    amount: int | None = None
    date: str
    week: int | None = None


class OfferDocument(BaseModel):
    """A document an offer needs (P09). available is None when the data package does not track it."""

    code: str
    name: str
    available: bool | None


class OfferView(BaseModel):
    """One eligible product priced against the need. Offers come in the engine's ranking order."""

    rank: int | None  # None: dropped from the ranking by excluded_by
    product_id: str
    product_name: str
    provider: str
    is_vpbank: bool
    chosen: bool
    amount: int
    coverage: str
    rate: str
    fee_pct: str
    cost: int
    disbursement_days: int
    disbursement_date: str
    on_time: bool
    days_of_use: int
    max_tenor_days: int
    collateral: str
    tier: int
    repayment_source: RepaymentSource | None
    excluded_by: str | None
    documents: list[OfferDocument]  # P09
    risk_flags: list[str]  # P10, in the engine's order
    evidence: dict[str, str]  # rule id -> evidence id


class ProductView(BaseModel):
    """An in-scope product and the Appendix A conditions it fails, if any."""

    product_id: str
    product_name: str
    provider: str
    is_vpbank: bool
    eligible: bool
    failed_rules: list[str]
    fix_hints: list[str]
    evidence: dict[str, str]  # rule id -> evidence id


class ActionView(BaseModel):
    """A non-credit action; every one needs a counterparty to agree."""

    rule_id: str
    document: str | None
    counterparty: str | None
    amount: int
    from_date: str | None
    to_date: str | None
    cost: int | None
    need_after: int | None
    # C01 with the document moved, if the counterparty agrees (N01); None for the other rules.
    balances_after: list[int] | None
    evidence_id: str


class SkippedActionView(BaseModel):
    """An N rule that found no action, with the reason it recorded (actions.SKIP_REASONS)."""

    rule_id: str
    reason: str
    evidence_id: str


class VpbankAlternative(BaseModel):
    """Case 6.3: the closest VPBank option when the chosen product is not VPBank's."""

    product_id: str
    eligible: bool
    tier: int | None = None
    chosen_tier: int | None = None
    amount: int | None = None
    cost: int | None = None
    cost_gap: int | None = None
    blocking_rules: list[str] = []
    fix_hints: list[str] = []
    evidence_id: str


class DocumentView(BaseModel):
    code: str
    name: str
    available: bool


class BlockView(BaseModel):
    from_week: int
    to_week: int
    net: int  # inflow less outflow, spike outflows cut to the median


class StructureView(BaseModel):
    """DR-10 as the D record logged it: the block test behind a D02 conclusion, read back, not recomputed."""

    evidence_id: str  # the D record
    block_weeks: int
    spike_multiple: str  # an outflow above this many times the median is a spike, cut to the median
    median_outflow: int
    spike_weeks: list[int]
    blocks: list[BlockView]  # full blocks only; weeks after the last one are not tested
    pair: list[BlockView]  # the first two adjacent negative blocks; empty when there are none
    triggered: bool  # a negative pair exists
    repayment_source_proven: bool  # D02 needs a pair and no proven source


class EvaluationView(BaseModel):
    """The engine's tables behind the advice: what the RM compares before approving."""

    decision: DecisionView
    structure: StructureView
    offers: list[OfferView]
    products: list[ProductView]
    actions: list[ActionView]
    skipped_actions: list[SkippedActionView]
    vpbank_alternative: VpbankAlternative | None
    documents: list[DocumentView]


class CustomerAdvice(BaseModel):
    """What the customer reads once the RM has sent the approved advice: rendered text, no placeholders."""

    version: int  # which sending of advice on this case this is, 1 for the first
    outcome: str
    product_id: str | None
    product_name: str | None
    provider: str | None
    advice: str | None  # None: the RM approved the engine's tables, with no draft text
    missing_documents: list[str]
    notice: str
    # When the bank next updates the customer (H01): the RM's date, else the response ETA. None: not known yet.
    next_update: str | None
    approved_at: str  # when the RM approved the advice sent
    approved_by: str  # the RM's display name
    # The chosen offer's amount (P01) and the date its money is usable (P02); None when no offer was chosen.
    amount: Figure | None
    funds_date: Figure | None
    data_date: str  # the day P02 counts the funds date from
    lang: Language  # the language of the advice


class Figure(BaseModel):
    """A value as an engine rule recorded it, with the record to open."""

    value: int | str
    evidence_id: str


class Milestone(BaseModel):
    """A step of the case the customer can follow, without who took it: dong_y, da_duyet, da_gui or ban_giao."""

    kind: str
    at: str


class Uncertainty(BaseModel):
    """What the RM has yet to settle before the advice or the handoff stands: giay_to, eta or ban_giao."""

    kind: str
    text: str


class ProfileView(BaseModel):
    """The customer's bank relationship as the data package records it on its data date; no name or tax code."""

    data_date: str
    main_bank: str | None
    existing_debt: int | None
    total_limit: int | None
    unused_limit: int | None
    banks: list[str]  # the banks holding the customer's accounts


class DocumentEvent(BaseModel):
    """One thing done about a document, as the log holds it: a customer's mark, an RM request or check."""

    seq: int
    event: str  # mark_document, request_documents or record_verification
    role: str
    at: str
    status: str | None  # mark_document: da_co or hen_nop
    result: str | None  # record_verification: dat or khong_dat
    due: str | None  # the date a promised document will come
    note: str  # masked before it was logged


class DocumentStatus(BaseModel):
    """A document on the case's checklist: the chosen offer's (P09), then the rest of the credit file."""

    code: str
    name: str
    available: bool | None  # in the credit file of the data package; None: the data cannot tell
    status: str  # co_san, thieu, chua_kiem, hen_nop, cho_xac_minh, can_bo_sung or da_xac_minh
    due: str | None
    group: str  # phuong_an: the chosen offer needs it (P09); chung: the rest of the credit file
    history: list[DocumentEvent]  # every submission and check, oldest first; nothing is overwritten


class TaskView(BaseModel):
    """What the case waits on from the signed-in user's role (engine.workflow.AdvisoryCase.tasks)."""

    kind: str
    item: str | None  # the document code, for document tasks
    item_name: str | None
    status: str  # can_lam, da_hen, cho or xong
    due: str | None
    text: str | None  # staff tasks: one sentence from a fixed template, the H01 processing deadline in it


class Progress(BaseModel):
    done: int
    total: int


class EtaView(BaseModel):
    """H01, its latest run: the response ETA against the latest response that still pays on time."""

    evidence_id: str
    deadline: str | None  # the critical payment, as P05 counts it
    days_to_deadline: int | None  # from the data date
    # The critical obligation: the largest open supplier bill due on the critical payment date.
    critical_bill: str | None
    critical_bill_supplier: str | None
    critical_bill_amount: int | None
    bills_due_on_critical_date: int
    latest_response: str | None
    processing_deadline: str | None  # what the RM queue sorts on
    response_eta: str | None  # None: not known yet
    funds_eta: str | None  # P02's disbursement date
    funds_after_response: str | None
    # H01's inputs: latest_response is the deadline plus the days the customer bridges alone, less the
    # product's days to disburse. None when no offer was chosen.
    bridge_days: int | None
    disburse_days: int | None
    next_update: str | None
    timing: str  # khong_ap_dung, tre_han, chua_xac_dinh, xac_minh_truoc or du_phong_song_song
    note: str | None  # why the ETA is not known, as the RM logged it


class HandoffView(BaseModel):
    """H02, its latest run: the three conditions for handing the case to appraisal, and the handoff."""

    evidence_id: str
    level: int  # 2 preliminary review, 3 ready for appraisal
    ready: bool
    product: bool
    repayment_source: bool
    documents: bool
    conditions_met: int  # of the three above
    repayment_source_documented: bool  # a dated receivable, order or harvest, not cash flow coming back
    repayment_source_verification: str | None  # the RM's check: dat or khong_dat
    draws_on_existing_limit: bool  # the chosen offer draws on a line the customer already has
    existing_limit_verification: str | None  # the RM's check of that line: dat or khong_dat
    missing_documents: list[str]
    handed_off_at: str | None  # the latest handoff
    handed_off_by: str | None
    handed_off_current: bool  # that handoff stands on this H02 run


class PartnerResponseView(BaseModel):
    """A non-credit action's counterparty answer, as H03 read it, and the RM's note with it."""

    action: str  # N01 or N02
    response: str  # chua_xac_nhan, dong_y or tu_choi
    on_time: bool
    covers_need: bool
    note: str | None
    at: str | None


class PlanView(BaseModel):
    """H03, its latest run: the main plan (DR-08), the agreed non-credit action or the D rules' loan."""

    evidence_id: str
    main_plan: str  # phi_tin_dung, khoan_vay or khong_vay
    action: str | None  # the agreed action when main_plan is phi_tin_dung
    action_evidence_id: str | None
    responses: list[PartnerResponseView]


class LifecycleStep(BaseModel):
    """An accepted event that moved the case to another state."""

    seq: int
    event: str
    state: str
    actor: str
    role: str
    at: str


class RereviewView(BaseModel):
    """A rerun of H01 or H02 on a fact the RM recorded, with its conclusion before and after (BR-38)."""

    seq: int
    rule_id: str
    evidence_id: str
    previous_evidence_id: str
    conclusion: str  # the output field compared: timing for H01, level for H02
    before: Any
    after: Any
    by: str
    at: str


class ScenarioView(BaseModel):
    """A what-if the assistant ran for a question: the engine's N01 or N02 rerun on the RM's
    assumptions, in a ledger of its own. For the RM only; it changes no conclusion."""

    number: int  # S<number> in its evidence ids
    rule_id: str
    evidence_id: str
    document: str
    extension_days: int | None  # N01
    share_pct: str  # percent of the document moved
    discount_annual_pct: str | None  # N02
    need_before: Segment  # the case's C04 need
    need_after: Segment
    cost: Segment | None  # N02's discount cost


class Passage(BaseModel):
    """A passage the RM selected on the case page to ask about, and the evidence ids shown in it."""

    text: str = Field(min_length=1, max_length=1500, pattern=r"\S")
    evidence_ids: list[str] = Field(default_factory=list, max_length=20)


class AnswerView(BaseModel):
    """One RM question to the assistant and its answer, as the ask event logged them."""

    seq: int  # the ask entry in the audit log
    thread: int  # the chat it belongs to, 1 for the first
    asked_by: str
    asked_at: str
    question: str  # masked before it was logged
    lang: Language  # the language of the answer
    context: list[Passage]  # the passages the RM selected for it, masked before they were logged
    passed: bool  # every check passed, so the RM reads the answer
    text: str | None  # with its {{evidence}} placeholders; None when withheld
    segments: list[Segment]  # empty when withheld
    checks: list[CheckView]  # the answer rules it was checked with: O01, O02, O04, O06, O08, O09
    model: dict[str, Any]  # name, parameters, prompt_version and usage
    scenarios: list[ScenarioView]  # the what-ifs run for this question, shown even when the text is withheld


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=2000, pattern=r"\S")
    thread: int | None = Field(None, ge=1)  # a chat of the case to continue; None starts a new one
    context: list[Passage] = Field(default_factory=list, max_length=5)


class AskResult(BaseModel):
    answer: AnswerView
    conversation: list[AnswerView]  # every answered question of the case, oldest first


class CaseDetail(BaseModel):
    summary: CaseSummary
    state: str
    today: str  # in Vietnam; the calendar, never an engine input
    # The chosen offer's funds date (P02) is behind today, so the estimate needs the RM's update. For staff, and
    # for the customer once the advice naming that date was sent.
    funds_date_passed: bool
    allowed_events: list[str]  # events the signed-in user may fire in this state
    can_request_draft: bool  # the RM may ask the agent for a draft again
    cash: CashView | None
    evaluation: EvaluationView | None  # staff only
    draft: DraftView | None
    checks: list[CheckView]  # the O rules on the latest draft
    tables_only: bool  # drafts kept failing, so the RM reviews the engine's tables alone
    customer_advice: CustomerAdvice | None  # sent cases only
    conversation: list[AnswerView]  # the RM's questions to the assistant; staff only
    opinions: list[OpinionView]  # the appraiser's opinions on the current draft, oldest first; staff only
    level: int  # intake level: 1 until the engine has a result, then H02's
    tasks: list[TaskView]  # what the case waits on from this user's role
    progress: Progress  # of the customer's tasks
    documents: list[DocumentStatus]  # empty until the engine has a result
    document_counts: dict[str, int]  # the documents by status
    milestones: list[Milestone]  # oldest first
    uncertainties: list[Uncertainty]  # staff only
    profile: ProfileView | None  # staff only
    eta: EtaView | None  # staff only
    handoff: HandoffView | None  # staff only
    plan: PlanView | None  # staff only
    stated_need: StatedNeed | None  # the customer's latest estimate, as they logged it
    lifecycle: list[LifecycleStep]  # staff only
    rereviews: list[RereviewView]  # staff only


class OpinionView(BaseModel):
    """One appraiser opinion, as the record_opinion event logged it."""

    seq: int
    by: str
    by_name: str
    recorded_at: str
    stance: str  # dong_y, luu_y or khong_dong_y
    note: str  # masked before it was logged; may be empty when the appraiser agrees


class Opinion(BaseModel):
    stance: str
    note: str = ""


class Consent(BaseModel):
    cic: bool
    customer_data: bool
    tax_invoice: bool = False  # tax returns and e-invoices: recorded, blocks no data yet (DQ-10)
    # How the customer gave consent to the RM, giay or dien_thoai; the RM must name it, a customer leaves it out.
    channel: str | None = None


class Withdrawal(BaseModel):
    reason: str = Field("", max_length=1000)


class DocumentMark(BaseModel):
    status: str  # da_co or hen_nop
    due: str | None = None  # ISO date, for hen_nop
    note: str = Field("", max_length=1000)


class DocumentRequest(BaseModel):
    codes: list[str] = Field(min_length=1, max_length=30)
    note: str = Field("", max_length=1000)


class Verification(BaseModel):
    # A document code, nguon_tra_no for the repayment source, or han_muc_hien_huu for an offered existing line.
    item: str
    result: str  # dat or khong_dat
    note: str = Field("", max_length=1000)


class NeedStatement(BaseModel):
    amount: int = Field(gt=0, le=1_000_000_000_000)  # VND
    purpose: str  # one of engine.workflow.NEED_PURPOSES
    needed_by: str | None = None  # ISO date


class StatedNeed(BaseModel):
    """The customer's own estimate of the capital they need (BR-39): for reference beside the engine's
    need (C04), which never reads it."""

    amount: int
    purpose: str
    needed_by: str | None
    at: str


class PartnerResponse(BaseModel):
    action: str  # N01 or N02
    response: str  # dong_y or tu_choi
    note: str = Field("", max_length=1000)  # required when the counterparty declined


class EtaRecord(BaseModel):
    response_eta: str | None = None  # ISO date; None: the credit contact cannot give one yet
    next_update: str | None = None
    note: str = Field("", max_length=1000)


# How close a processing deadline is to today, for the RM's list. It reads the calendar, so it is worked out on
# each request and never logged; H01's own day count stays counted from the data date.
Urgency = Literal["qua_han", "hom_nay", "gan_han", "binh_thuong"]
DUE_SOON_DAYS = 7
VIETNAM = timezone(timedelta(hours=7))


def _today() -> date:
    return datetime.now(VIETNAM).date()


def _urgency(days_left: int) -> Urgency:
    if days_left < 0:
        return "qua_han"
    if days_left == 0:
        return "hom_nay"
    return "gan_han" if days_left <= DUE_SOON_DAYS else "binh_thuong"


class QueueItem(BaseModel):
    sme_id: str
    ten_doanh_nghiep: str
    state: str
    kind: str
    item: str | None
    text: str | None  # the task as one sentence, as TaskView.text
    processing_deadline: str | None  # H01; None when the case needs no money
    days_left: int | None  # from today to the processing deadline; negative once it has passed
    urgency: Urgency | None
    evidence_id: str | None  # the H01 run the deadline comes from
    outcome: str | None  # the D rules' conclusion; None before the engine has run
    outcome_evidence_id: str | None  # the D record the conclusion comes from


class Queue(BaseModel):
    """The signed-in staff member's tasks over every logged case, the nearest deadline first."""

    counts: dict[str, int]  # tasks by kind
    outcomes: dict[str, int]  # computed cases by the D rules' conclusion, whether or not they have tasks
    urgencies: dict[str, int]  # cases with tasks, by how close their processing deadline is
    items: list[QueueItem]
    unreadable: list[str]  # cases logged under another rule set, which refuse to replay


class HandoffPackage(BaseModel):
    """What the RM hands to appraisal (DR-05): the evidence it stood on, read back from the engine."""

    case_id: str
    rule_set_version: str
    handed_off_by: str
    handed_off_at: str
    level: int
    outcome: str
    product_id: str | None
    need: Segment
    eta: EtaView
    handoff: HandoffView
    documents: list[DocumentStatus]
    evidence_ids: list[str]


class Approval(BaseModel):
    # The RM's edit of the draft, placeholders included; omitted to approve the draft as it stands.
    text: str | None = None


class Return(BaseModel):
    comment: str


class Closure(BaseModel):
    reason: str


class Reopening(BaseModel):
    reason: str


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
    # A draft or approved text as it reads, figures filled in; empty when the entry holds no text,
    # or the case has no engine result to fill them from.
    segments: list[Segment] = []


@cache
def _summaries() -> dict[str, CaseSummary]:
    """Every case's summary. Every business name the API returns comes from here, so H4B_HIDE_NAMES acts here."""
    store = DataStore()
    try:
        rows = store.case_summaries()
        if settings().h4b_hide_names:
            rows = [{**r, "ten_doanh_nghiep": f"Doanh nghiệp {r['sme_id']}"} for r in rows]
        return {r["sme_id"]: CaseSummary(**r) for r in rows}
    finally:
        store.close()


def _plain(value: Any) -> Any:
    """Decimals and dates as strings, so no rate or amount passes through a float."""
    return json.loads(json.dumps(value, default=str))


def _evaluate(sme_id: str):
    store = DataStore()
    try:
        return evaluate_case(store, sme_id)
    finally:
        store.close()


def _open(sme_id: str, user: DemoUser) -> AdvisoryCase:
    if sme_id not in _summaries() or (user.role == "khach_hang" and user.sme_id != sme_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, ERRORS["khong_mo_duoc_ho_so"].format(case=sme_id))
    with _lock:
        if sme_id not in _cases:
            try:
                _cases[sme_id] = AdvisoryCase.replay(sme_id, case_store().entries(sme_id), lambda: _evaluate(sme_id))
            except ValueError as e:  # for example, computed under an older rule set version
                raise HTTPException(status.HTTP_409_CONFLICT, ERRORS["khong_doc_lai_duoc"].format(why=e)) from e
        return _cases[sme_id]


@contextmanager
def _changing(sme_id: str, user: DemoUser) -> Iterator[AdvisoryCase]:
    """Opens a case for events and stores the log entries they add, refused ones included."""
    with _lock:
        case = _open(sme_id, user)
        saved = len(case.log)
        try:
            yield case
        finally:
            try:
                case_store().append(list(case.log[saved:]))
            except Exception:
                _cases.pop(sme_id, None)  # the next request rebuilds it from what was stored
                raise


def _staff_only(user: DemoUser) -> None:
    if user.role == "khach_hang":
        raise HTTPException(status.HTTP_403_FORBIDDEN, ERRORS["chi_nhan_vien"])


def _detail(case: AdvisoryCase, user: DemoUser) -> CaseDetail:
    events = [e for (s, e), (role, _) in TRANSITIONS.items() if s == case.state and role == user.role]
    cash = None
    # Customers see a recommendation the RM sent only, never the working figures.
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
            negative_stretches=case.result.ledger[c.evidence["C02"]].output["negative_stretches"],
            factual_deficit=c.factual_deficit,
            buffer=c.buffer,
            need=c.need,
            recovery_week=c.recovery_week,
            evidence=c.evidence,
        )
    staff = user.role != "khach_hang"
    # Once approved, the text that counts is the approved one, which the RM may have edited.
    shown = case.approved_draft or case.draft
    draft = None
    if shown and staff:
        model = next(e.detail["model"] for e in reversed(case.log) if e.event == "submit_draft" and e.accepted)
        draft = DraftView(
            outcome=shown.outcome,
            product_id=shown.product_id,
            text=shown.text,
            lang=shown.lang,
            segments=_draft_segments(shown.text, case.result, shown.lang),
            model=_plain(model),
            from_template=model["name"] == TEMPLATE_WRITER,
            edited_by_rm=any(e.event == "approve" and e.accepted and e.detail["edited_by_rm"] for e in case.log),
            failed_attempts=case.failed_attempts,
            max_attempts=params.MAX_DRAFT_ATTEMPTS,
        )
    documents = _documents(case) if case.result else []
    counts: dict[str, int] = {}
    for doc in documents:
        counts[doc.status] = counts.get(doc.status, 0) + 1
    chosen, today = case.result.decision.chosen if case.result else None, _today()
    return CaseDetail(
        summary=_summaries()[case.case_id],
        state=case.state,
        today=today.isoformat(),
        funds_date_passed=bool(chosen and (staff or case.state == SENT) and chosen.disbursement_date < today),
        allowed_events=events,
        can_request_draft=user.role == "rm" and case.state == COMPUTED,
        cash=cash,
        evaluation=_evaluation(case.result) if case.result and staff else None,
        draft=draft,
        checks=[CheckView(rule_id=c.rule_id, passed=c.passed, detail=c.detail) for c in _checks(case)] if staff else [],
        tables_only=case.tables_only,
        customer_advice=_customer_advice(case) if case.state == SENT else None,
        conversation=_conversation(case) if staff and case.result else [],
        opinions=_opinions(case) if staff else [],
        level=case.level,
        tasks=_tasks(case, user.role),
        progress=Progress(**case.progress()),
        documents=documents,
        document_counts=counts,
        milestones=_milestones(case),
        uncertainties=_uncertainties(case, documents) if staff and case.result else [],
        profile=_profile(case) if staff and case.result else None,
        eta=_eta_view(case, *case.current("H01")) if staff and case.result else None,
        handoff=_handoff_view(case, *case.current("H02")) if staff and case.result else None,
        plan=_plan_view(case, *case.current("H03")) if staff and case.result else None,
        stated_need=StatedNeed(**case.stated_need.detail, at=case.stated_need.recorded_at)
        if case.stated_need
        else None,
        lifecycle=[
            LifecycleStep(seq=e.seq, event=e.event, state=e.to_state, actor=e.actor, role=e.role, at=e.recorded_at)
            for e in case.log
            if e.accepted and e.to_state != e.from_state
        ]
        if staff
        else [],
        rereviews=[_rereview(case, r) for r in case.rereviews()] if staff and case.result else [],
    )


# The steps a customer follows, by the event that takes each; the latest accepted one counts.
MILESTONE_EVENTS = {"dong_y": ("give_consent", "record_consent"), "da_duyet": ("approve",), "da_gui": ("send",)}


def _milestones(case: AdvisoryCase) -> list[Milestone]:
    """When the case last consented, was approved and was sent, then handed off; a step undone by a
    withdrawal or a reopening after it is left out, so the customer never sees a step that no longer holds."""
    restart = max((e.seq for e in case.log if e.accepted and e.event in ("withdraw_consent", "reopen")), default=0)
    out = []
    for kind, events in MILESTONE_EVENTS.items():
        seen = [e for e in case.log if e.accepted and e.event in events]
        # Consent survives a reopening; the approval and the sending do not.
        if seen and (kind == "dong_y" or seen[-1].seq > restart):
            out.append(Milestone(kind=kind, at=seen[-1].recorded_at))
    if case.handed_off and case.handed_off.seq > restart:
        out.append(Milestone(kind="ban_giao", at=case.handed_off.recorded_at))
    return sorted(out, key=lambda m: m.at)


def _uncertainties(case: AdvisoryCase, documents: list[DocumentStatus]) -> list[Uncertainty]:
    """What still rests on a check the RM has not made, read from the documents, H01 and H02."""
    out = [
        Uncertainty(kind="giay_to", text=f"{d.name}: khách đã báo có, chờ xác minh")
        for d in documents
        if d.status == "cho_xac_minh"
    ]
    out += [
        Uncertainty(kind="giay_to", text=f"{d.name}: khách hẹn nộp ngày {date.fromisoformat(d.due):%d/%m/%Y}")
        for d in documents
        if d.status == "hen_nop" and d.due
    ]
    for a in case.result.actions:
        if a.rule_id in case.output("H03")["pending"]:
            who = (
                TERMS["diem_can_xac_minh"]["nha_cung_cap_chua_tra_loi"]
                if a.rule_id == "N01"
                else TERMS["diem_can_xac_minh"]["nguoi_mua_chua_tra_loi"]
            )
            out.append(Uncertainty(kind="doi_tac", text=f"{who} hóa đơn {a.document}"))
    if case.output("H01")["timing"] == "chua_xac_dinh":
        out.append(
            Uncertainty(
                kind="eta",
                text=TERMS["diem_can_xac_minh"]["chua_co_ngay_phan_hoi"],
            )
        )
    h02 = case.output("H02")
    unmet = TERMS["dieu_kien_chuyen_tham_dinh"]
    out += [
        Uncertainty(kind="ban_giao", text=f"Chưa đủ điều kiện bàn giao thẩm định: {label}")
        for k, label in unmet.items()
        if not h02[k]
    ]
    return out


def _profile(case: AdvisoryCase) -> ProfileView:
    c = case.result.data.case

    def amount(column: str) -> int | None:
        return num(c, column) if c.get(column) not in (None, "") else None

    store = DataStore()
    try:
        banks = store.bank_names(case.case_id)
    finally:
        store.close()
    return ProfileView(
        data_date=c["ngay_danh_gia"],
        main_bank=c.get("ngan_hang_chinh") or None,
        existing_debt=amount("du_no_hien_huu_vnd"),
        total_limit=amount("han_muc_tong_vnd"),
        unused_limit=amount("han_muc_chua_dung_vnd"),
        banks=banks,
    )


def _documents(case: AdvisoryCase) -> list[DocumentStatus]:
    chosen = case.result.decision.chosen if case.result else None
    for_offer = {d["code"] for d in chosen.documents} if chosen else set()
    return [
        DocumentStatus(
            code=d["code"],
            name=params.DOCUMENT_NAMES.get(d["code"], d["name"]),
            available=d["available"],
            status=d["status"],
            due=d["due"],
            group="phuong_an" if d["code"] in for_offer else "chung",
            history=[
                DocumentEvent(
                    seq=e.seq,
                    event=e.event,
                    role=e.role,
                    at=e.recorded_at,
                    status=e.detail.get("status"),
                    result=e.detail.get("result"),
                    due=e.detail.get("due"),
                    note=e.detail["note"],
                )
                for e in d["history"]
            ],
        )
        for d in case.documents()
    ]


# What each staff task asks, as one sentence; {item} is the document's name. Fixed text, no model.
TASK_TEXTS = TERMS["mo_ta_viec_can_lam"]


def _checks(case: AdvisoryCase) -> list[CheckResult]:
    """The O rules as they stand now: rerun under H03's latest plan once a partner's answer has failed the text
    (DQ-12), else as logged when the draft was checked."""
    return (case.recheck() if case.stale_advice else None) or case.checks


def _tasks(case: AdvisoryCase, role: str) -> list[TaskView]:
    names = (
        {d["code"]: params.DOCUMENT_NAMES.get(d["code"], d["name"]) for d in case.checklist()} if case.result else {}
    )
    deadline = case.output("H01")["processing_deadline"] if case.result else None

    def text(t: dict) -> str | None:
        template = TASK_TEXTS.get(t["kind"]) if role != "khach_hang" else None
        if template is None:
            return None
        sentence = template.format(item=names.get(t["item"], t["item"]))
        # A task with its own date (a counterparty's answer, due by the document's date) keeps it; a
        # withdrawn case has nothing left to do by the deadline.
        by = t["due"] or deadline
        if by and t["kind"] != "thu_hoi":
            sentence += f" · Hạn {date.fromisoformat(by):%d/%m/%Y}"
        return sentence

    return [TaskView(**t, item_name=names.get(t["item"]), text=text(t)) for t in case.tasks(role)]


def _eta_view(case: AdvisoryCase, ledger: Ledger, evidence_id: str) -> EtaView:
    # The note goes with the run it was logged with; the engine's own run has none.
    note = next(
        (e.detail["note"] for e in case.log if e.event == "record_eta" and e.evidence_ids == (evidence_id,)), None
    )
    inputs = ledger[evidence_id].inputs
    return EtaView(
        evidence_id=evidence_id,
        note=note,
        bridge_days=inputs.get("working_capital_cases.so_ngay_co_the_tu_xoay"),
        disburse_days=inputs.get("financing_products.so_ngay_giai_ngan"),
        **ledger[evidence_id].output,
    )


def _handoff_view(case: AdvisoryCase, ledger: Ledger, evidence_id: str) -> HandoffView:
    o, handoff = ledger[evidence_id].output, case.handed_off
    return HandoffView(
        evidence_id=evidence_id,
        level=o["level"],
        ready=o["ready"],
        product=o["san_pham"],
        repayment_source=o["nguon_tra_no"],
        documents=o["chung_tu"],
        conditions_met=sum(bool(o[k]) for k in ("san_pham", "nguon_tra_no", "chung_tu")),
        repayment_source_documented=o["repayment_source_documented"],
        repayment_source_verification=ledger[evidence_id].inputs["verifications"].get(REPAYMENT_SOURCE),
        draws_on_existing_limit=o["draws_on_existing_limit"],
        existing_limit_verification=ledger[evidence_id].inputs["verifications"].get(EXISTING_LIMIT),
        missing_documents=o["missing_documents"],
        handed_off_at=handoff.recorded_at if handoff else None,
        handed_off_by=handoff.actor if handoff else None,
        handed_off_current=bool(handoff and handoff.detail["h02"] == evidence_id),
    )


def _plan_view(case: AdvisoryCase, ledger: Ledger, evidence_id: str) -> PlanView:
    record = ledger[evidence_id]
    answers = {e.detail["action"]: e for e in case.facts("record_partner_response")}
    return PlanView(
        evidence_id=evidence_id,
        main_plan=record.output["main_plan"],
        action=record.output["action"],
        action_evidence_id=record.output["action_evidence"],
        responses=[
            PartnerResponseView(
                action=rule,
                response=row["response"],
                on_time=row["on_time"],
                covers_need=row["covers_need"],
                note=answers[rule].detail["note"] if rule in answers else None,
                at=answers[rule].recorded_at if rule in answers else None,
            )
            for rule, row in record.inputs["actions"].items()
        ],
    )


def _rereview(case: AdvisoryCase, r: dict) -> RereviewView:
    e = case.log[r["seq"] - 1]
    return RereviewView(**r, by=e.actor, at=e.recorded_at)


def _ledgers(case: AdvisoryCase) -> list[Ledger]:
    """Every ledger of the case: the engine's, the RM's what-if scenarios and the H rule reruns."""
    if case.result is None:
        return []
    return [case.result.ledger, *(s.ledger for s in case.scenarios), *case.followups]


def _opinions(case: AdvisoryCase) -> list[OpinionView]:
    """The opinions logged since the draft was last returned or withdrawn or the case reopened: older ones were
    about a draft the RM no longer reviews."""
    out: list[OpinionView] = []
    for e in case.log:
        if not e.accepted:
            continue
        if e.event in ("return", "reopen", "withdraw_consent"):
            out = []
        elif e.event == "record_opinion":
            user = DEMO_USERS.get(e.actor)
            out.append(
                OpinionView(
                    seq=e.seq,
                    by=e.actor,
                    by_name=user.name if user else e.actor,
                    recorded_at=e.recorded_at,
                    stance=e.detail["stance"],
                    note=e.detail["note"],
                )
            )
    return out


def _conversation(case: AdvisoryCase) -> list[AnswerView]:
    """The accepted ask events; an answer that failed its checks is shown as its failed checks only."""
    out = []
    ledgers = [case.result.ledger, *(s.ledger for s in case.scenarios)] if case.result else []
    for e in case.log:
        if e.event != "ask" or not e.accepted:
            continue
        d, passed = e.detail, e.detail["passed"]
        lang = d.get("lang", "vi")
        out.append(
            AnswerView(
                seq=e.seq,
                thread=d.get("thread", 1),  # asks logged before chats existed are the first chat
                asked_by=e.actor,
                asked_at=e.recorded_at,
                question=d["question"],
                # Not validated again: masking may have lengthened a passage past what a request may send.
                context=[Passage.model_construct(**q) for q in d.get("context", [])],
                lang=lang,
                passed=passed,
                text=d["answer"] if passed else None,
                segments=_segments(d["answer"], *ledgers, lang=lang) if passed else [],
                checks=[CheckView(**c) for c in d["checks"]],
                model=_plain(d["model"]),
                scenarios=[_scenario(case, case.scenarios[n - 1], lang) for n in d["scenarios"]],
            )
        )
    return out


def _scenario(case: AdvisoryCase, s: Scenario, lang: str) -> ScenarioView:
    """A scenario as the engine computed it; the figures are its evidence, rendered."""
    c04 = case.result.cash.evidence["C04"]

    def chip(evidence_id: str, ledger: Ledger, path: str) -> Segment:
        return Segment(text=render("{{" + f"{evidence_id}.{path}" + "}}", ledger, lang), evidence_id=evidence_id)

    return ScenarioView(
        number=s.number,
        rule_id=s.rule_id,
        evidence_id=s.evidence,
        document=s.action.document,
        extension_days=s.assumptions.get("extension_days"),
        share_pct=s.assumptions["share_pct"],
        discount_annual_pct=s.assumptions.get("discount_annual_pct"),
        need_before=chip(c04, case.result.ledger, "need"),
        need_after=chip(s.evidence, s.ledger, "need_after"),
        cost=chip(s.evidence, s.ledger, "cost") if s.rule_id == "N02" else None,
    )


def _customer_advice(case: AdvisoryCase) -> CustomerAdvice:
    view = case.customer_view()
    approved = next(e for e in reversed(case.log) if e.event == "approve" and e.accepted)
    rm = DEMO_USERS.get(approved.actor)
    chosen = case.result.decision.chosen
    return CustomerAdvice(
        approved_at=approved.recorded_at,
        approved_by=rm.name if rm else approved.actor,
        amount=Figure(value=chosen.amount, evidence_id=chosen.evidence["P01"]) if chosen else None,
        funds_date=Figure(value=chosen.disbursement_date.isoformat(), evidence_id=chosen.evidence["P02"])
        if chosen
        else None,
        data_date=case.result.data.case["ngay_danh_gia"],
        version=view["version"],
        outcome=view["outcome"],
        product_id=view["product"],
        product_name=chosen.product["ten_san_pham"] if chosen else None,
        provider=chosen.product["nha_cung_cap"] if chosen else None,
        advice=view["advice"],
        lang=case.approved_draft.lang if case.approved_draft else "vi",
        missing_documents=view["missing_documents"],
        notice=view["notice"],
        next_update=case.output("H01")["next_update"],
    )


def _evaluation(r: CaseResult) -> EvaluationView:
    """The engine's results as they are: no figure is computed or reordered here."""
    d = r.decision
    # An offer's rank is its place among the offers the engine kept in the ranking.
    ranks = {o.product_id: i for i, o in enumerate((o for o in r.offers if o.excluded_by is None), 1)}

    def named(product: dict) -> dict[str, Any]:
        return {
            "product_id": product["ma_san_pham"],
            "product_name": product["ten_san_pham"],
            "provider": product["nha_cung_cap"],
            "is_vpbank": product["nha_cung_cap"] == "VPBank",
        }

    def source(s: dict | None) -> RepaymentSource | None:
        if s is None:
            return None
        return RepaymentSource(
            kind=s["kind"], document_id=s.get("id"), amount=s.get("amount"), date=s["date"], week=s.get("week")
        )

    alt = d.vpbank_alternative
    dr10 = r.ledger[d.evidence]
    blocks = [
        BlockView(from_week=b["from_week"], to_week=b["to_week"], net=int(Decimal(b["net"]).to_integral_value()))
        for b in dr10.inputs["blocks"]
    ]
    pair_from = (dr10.output["first_block_from_week"], dr10.output["second_block_from_week"])
    return EvaluationView(
        decision=DecisionView(
            rule_id=d.rule_id,
            outcome=d.outcome,
            product_id=d.chosen.product_id if d.chosen else None,
            evidence_id=d.evidence,
        ),
        structure=StructureView(
            evidence_id=d.evidence,
            block_weeks=dr10.inputs["params.STRUCTURAL_BLOCK_WEEKS"],
            spike_multiple=str(dr10.inputs["params.SPIKE_MEDIAN_MULTIPLE"]),
            median_outflow=int(Decimal(dr10.inputs["weekly_cashflow_forecast.median_outflow"]).to_integral_value()),
            spike_weeks=dr10.inputs["spike_weeks"],
            blocks=blocks,
            pair=[b for b in blocks if b.from_week in pair_from] if dr10.output["structural_trigger"] else [],
            triggered=dr10.output["structural_trigger"],
            repayment_source_proven=dr10.output["repayment_source_proven"],
        ),
        offers=[
            OfferView(
                **named(o.product),
                rank=ranks.get(o.product_id),
                chosen=o is d.chosen,
                amount=o.amount,
                coverage=str(o.coverage.quantize(Decimal("0.0001"))),
                rate=str(o.rate),
                fee_pct=o.product["phi_khoan_vay_pct"],
                cost=o.cost,
                disbursement_days=num(o.product, "so_ngay_giai_ngan"),
                disbursement_date=o.disbursement_date.isoformat(),
                on_time=o.on_time,
                days_of_use=o.days_of_use,
                max_tenor_days=num(o.product, "ky_han_toi_da_ngay"),
                collateral=o.product["yeu_cau_tsbd"],
                tier=o.tier,
                repayment_source=source(o.repayment_source),
                excluded_by=o.excluded_by,
                documents=[OfferDocument(**d) for d in o.documents],
                risk_flags=list(o.risk_flags),
                evidence=o.evidence,
            )
            for o in r.offers
        ],
        products=[
            ProductView(
                **named(e.product),
                eligible=e.eligible,
                failed_rules=list(e.failed_rules),
                fix_hints=list(e.fix_hints),
                evidence=e.evidence,
            )
            for e in r.eligibility
        ],
        actions=[
            ActionView(
                rule_id=a.rule_id,
                document=a.document,
                counterparty=a.counterparty,
                amount=a.amount,
                from_date=a.from_date.isoformat() if a.from_date else None,
                to_date=a.to_date.isoformat() if a.to_date else None,
                cost=a.cost,
                need_after=a.need_after,
                balances_after=r.ledger[a.evidence].output.get("balances_after"),
                evidence_id=a.evidence,
            )
            for a in r.actions
        ],
        skipped_actions=[
            SkippedActionView(rule_id=e.rule_id, reason=e.output["reason"], evidence_id=e.evidence_id)
            for e in r.ledger.records()
            if e.rule_id in SKIP_REASONS and not e.output["applies"]
        ],
        vpbank_alternative=VpbankAlternative(
            product_id=alt["product"],
            evidence_id=alt["evidence"],
            **{k: v for k, v in alt.items() if k not in ("product", "evidence")},
        )
        if alt
        else None,
        documents=[
            DocumentView(
                code=doc["ma_ho_so"],
                name=params.DOCUMENT_NAMES.get(doc["ma_ho_so"], doc["ten_ho_so"]),
                available=doc["trang_thai"] != "thieu",
            )
            for doc in r.data.documents
        ],
    )


def _draft_segments(text: str, result: CaseResult, lang: str = "vi") -> list[Segment]:
    """A draft as the customer will read it: figures filled in, products by name, not code."""
    segments = _segments(text, result.ledger, lang=lang)
    return [s.model_copy(update={"text": name_products(s.text, result)}) for s in segments]


def _segments(text: str, ledger: Ledger, *scenarios: Ledger, lang: str = "vi") -> list[Segment]:
    """The text in runs and placeholders; an assistant answer may also cite scenario ledgers."""
    out, pos = [], 0
    for m in PLACEHOLDER.finditer(text):
        if m.start() > pos:
            out.append(Segment(text=text[pos : m.start()]))
        try:
            source = next((s for s in scenarios if m.group(1) in s), ledger)
            out.append(Segment(text=filled(m, source, lang), evidence_id=m.group(1)))
        except KeyError:  # a draft that failed O01 can hold a placeholder with no record
            out.append(Segment(text=m.group(0)))
        pos = m.end()
    if pos < len(text):
        out.append(Segment(text=text[pos:]))
    return out


def _draft_until_reviewable(sme_id: str, user: DemoUser, lang: Language) -> CaseDetail:
    """The agent drafts, then the template once the agent's drafts keep failing, and the O rules
    check each, until the RM has a draft or the engine's tables.

    The model is called outside _lock, so a slow model holds up no other request. If the case
    changed meanwhile, another request has moved it on: its draft is dropped and the case is
    returned as it now stands."""
    while True:
        with _changing(sme_id, user) as case:
            if case.state != COMPUTED:
                return _detail(case, user)
            if case.template_due:
                draft, model = template_draft(case.result, case.output("H03"), lang)
                case.fire("submit_draft", actor="template-writer", role="agent", draft=draft, model=model)
                case.fire("run_checks", actor="output-check", role="system")
                continue
            result, attempts, logged = case.result, case.failed_attempts, len(case.log)
            plan = case.output("H03")  # the main plan the draft leads with (DR-08)
            # The redraft answers the RM's note when the case came back by return or reopen.
            last = next(e for e in reversed(case.log) if e.accepted and e.event in ("run_engine", "return", "reopen"))
            note = last.detail.get("comment") or last.detail.get("reason")
        try:
            draft, model = write_draft(
                result, rm_comment=note, plan=plan, lang=lang
            )  # the engine's result is immutable
        except AgentRunError as e:
            # The case stays computed; the RM can ask for a draft again.
            _log.warning("drafting failed on %s: %s", sme_id, e)
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, ERRORS["loi_soan_nhap"]) from e
        with _changing(sme_id, user) as now:
            if now is not case or now.state != COMPUTED or (now.failed_attempts, len(now.log)) != (attempts, logged):
                return _detail(now, user)
            now.fire("submit_draft", actor="drafting-agent", role="agent", draft=draft, model=model)
            now.fire("run_checks", actor="output-check", role="system")


@router.get("")
def list_cases(
    user: User,
    q: str = "",
    scope: str = "",
    state: str = "",
    sort: Literal["sme_id", "ten_doanh_nghiep", "ngay_chi_trong_yeu"] = "sme_id",
    descending: bool = False,
    limit: int = 50,
) -> list[CaseSummary]:
    """Cases matching the search text, and the advisory scope and workflow state when given. A case with
    nothing logged is moi_tao. Sorted before the limit cuts, with cases lacking the sorted value last."""
    rows = _summaries().values()
    if user.role == "khach_hang":
        rows = [r for r in rows if r.sme_id == user.sme_id]
    needle = q.strip().lower()
    rows = [r for r in rows if needle in r.sme_id.lower() or needle in r.ten_doanh_nghiep.lower()]
    if scope:
        rows = [r for r in rows if r.pham_vi_tu_van == scope]
    if state:
        states = {sme_id: s for sme_id, s, _ in case_store().latest()}
        rows = [r for r in rows if states.get(r.sme_id, "moi_tao") == state]
    rows = sorted(rows, key=lambda r: _sort_key(getattr(r, sort)), reverse=descending)
    rows.sort(key=lambda r: not getattr(r, sort))  # stable: a blank stays last in either direction
    return rows[:limit]


def _sort_key(text: str) -> tuple[str, str]:
    """Vietnamese order near enough: letters first without their marks, so Đ sits with D and not after Z."""
    decomposed = unicodedata.normalize("NFD", text.casefold().replace("đ", "d"))
    return "".join(c for c in decomposed if not unicodedata.combining(c)), text


@router.get("/recent")
def list_recent_cases(user: User) -> list[RecentCase]:
    """Every case with at least one logged event and the state its log ends in, for the staff sidebar.

    Not truncated: the sidebar searches and filters this list itself, which is only right on the whole of it.
    """
    _staff_only(user)
    names = _summaries()
    return [
        RecentCase(sme_id=sme_id, ten_doanh_nghiep=names[sme_id].ten_doanh_nghiep, state=state, updated_at=at)
        for sme_id, state, at in case_store().latest()
        if sme_id in names
    ]


@router.get("/queue")
def get_queue(user: User) -> Queue:
    """The tasks every logged case has for the signed-in staff member, the nearest H01 processing
    deadline first; a case without one, which needs no money, goes last."""
    _staff_only(user)
    names, items, unreadable, outcomes = _summaries(), [], [], {}
    urgencies, today = {}, _today()
    for sme_id, _, _ in case_store().latest():
        if sme_id not in names:
            continue
        try:
            case = _open(sme_id, user)
        except HTTPException:  # logged under another rule set; it refuses to replay by design
            unreadable.append(sme_id)
            continue
        ledger, h01 = case.current("H01") if case.result else (None, None)
        deadline = ledger[h01].output["processing_deadline"] if ledger else None
        decision = case.result.decision if case.result else None
        if decision:
            outcomes[decision.outcome] = outcomes.get(decision.outcome, 0) + 1
        days_left = (date.fromisoformat(deadline) - today).days if deadline else None
        urgency = None if days_left is None else _urgency(days_left)
        tasks = _tasks(case, user.role)
        if tasks and urgency:
            urgencies[urgency] = urgencies.get(urgency, 0) + 1
        items += [
            QueueItem(
                sme_id=sme_id,
                ten_doanh_nghiep=names[sme_id].ten_doanh_nghiep,
                state=case.state,
                kind=t.kind,
                item=t.item,
                text=t.text,
                processing_deadline=deadline,
                days_left=days_left,
                urgency=urgency,
                evidence_id=h01 if deadline else None,
                outcome=decision.outcome if decision else None,
                outcome_evidence_id=decision.evidence if decision else None,
            )
            for t in tasks
        ]
    items.sort(key=lambda i: (i.processing_deadline is None, i.processing_deadline or "", i.sme_id))
    counts: dict[str, int] = {}
    for i in items:
        counts[i.kind] = counts.get(i.kind, 0) + 1
    return Queue(counts=counts, outcomes=outcomes, urgencies=urgencies, items=items, unreadable=sorted(unreadable))


@router.get("/{sme_id}")
def get_case(sme_id: str, user: User) -> CaseDetail:
    return _detail(_open(sme_id, user), user)


@router.post("/{sme_id}/consent")
def record_consent(sme_id: str, body: Consent, user: User, lang: Lang) -> CaseDetail:
    """A customer with an account consents on their own; the RM records consent the customer gave on
    paper or by phone, naming the channel. The system then runs the rule engine on the case."""
    with _changing(sme_id, user) as case:
        consent = {"cic": body.cic, "customer_data": body.customer_data, "tax_invoice": body.tax_invoice}
        if user.role == "khach_hang":
            case.fire("give_consent", actor=user.id, role=user.role, **consent)
        else:
            case.fire("record_consent", actor=user.id, role=user.role, channel=body.channel or "", **consent)
        case.fire("run_engine", actor="rule-engine", role="system", result=_evaluate(sme_id))
    return _draft_until_reviewable(sme_id, user, lang)


def _masked(case: AdvisoryCase, text: str) -> str:
    """Free text masked before it is logged; with no result yet, the state machine refuses the event anyway."""
    return mask_question(text, case.result) if case.result and text.strip() else text


@router.post("/{sme_id}/withdraw-consent")
def withdraw_consent(sme_id: str, body: Withdrawal, user: User) -> CaseDetail:
    """The customer withdraws consent. The case stops and the customer stops seeing the advice; the log
    stays. Only new consent runs the engine again."""
    with _changing(sme_id, user) as case:
        case.fire("withdraw_consent", actor=user.id, role=user.role, reason=_masked(case, body.reason))
        return _detail(case, user)


@router.post("/{sme_id}/documents/{code}")
def mark_document(sme_id: str, code: str, body: DocumentMark, user: User) -> CaseDetail:
    """The customer says a document is ready for the RM, or when it will come. Nothing is uploaded (DQ-04)."""
    with _changing(sme_id, user) as case:
        note = _masked(case, body.note)
        case.fire(
            "mark_document", actor=user.id, role=user.role, code=code, status=body.status, due=body.due, note=note
        )
        return _detail(case, user)


@router.post("/{sme_id}/document-requests")
def request_documents(sme_id: str, body: DocumentRequest, user: User) -> CaseDetail:
    """The RM asks the customer for documents."""
    with _changing(sme_id, user) as case:
        case.fire("request_documents", actor=user.id, role=user.role, codes=body.codes, note=_masked(case, body.note))
        return _detail(case, user)


@router.post("/{sme_id}/verifications")
def record_verification(sme_id: str, body: Verification, user: User) -> CaseDetail:
    """The RM records what it verified: a document, or the repayment source (nguon_tra_no). The engine
    reruns H02, the handoff conditions, on it."""
    with _changing(sme_id, user) as case:
        note = _masked(case, body.note)
        case.fire("record_verification", actor=user.id, role=user.role, item=body.item, result=body.result, note=note)
        return _detail(case, user)


@router.post("/{sme_id}/stated-need")
def state_need(sme_id: str, body: NeedStatement, user: User) -> CaseDetail:
    """The customer states how much capital they think they need, for what and by when. It is shown beside
    the engine's need for reference; no rule reads it."""
    with _changing(sme_id, user) as case:
        case.fire(
            "state_need",
            actor=user.id,
            role=user.role,
            amount=body.amount,
            purpose=body.purpose,
            needed_by=body.needed_by,
        )
        return _detail(case, user)


@router.post("/{sme_id}/partner-responses")
def record_partner_response(sme_id: str, body: PartnerResponse, user: User) -> CaseDetail:
    """The RM records whether the supplier (N01) or the buyer (N02) agreed to the action. The engine
    reruns H03, the main plan (DR-08), on it."""
    with _changing(sme_id, user) as case:
        note = _masked(case, body.note)
        case.fire(
            "record_partner_response",
            actor=user.id,
            role=user.role,
            action=body.action,
            response=body.response,
            note=note,
        )
        return _detail(case, user)


@router.post("/{sme_id}/eta")
def record_eta(sme_id: str, body: EtaRecord, user: User) -> CaseDetail:
    """The RM records the response ETA the credit contact gave, or that none is known yet and why, and the
    next update. The engine reruns H01 on it against the payment deadline."""
    with _changing(sme_id, user) as case:
        case.fire(
            "record_eta",
            actor=user.id,
            role=user.role,
            response_eta=body.response_eta,
            next_update=body.next_update,
            note=_masked(case, body.note),
        )
        return _detail(case, user)


@router.post("/{sme_id}/handoff")
def hand_off(sme_id: str, user: User) -> HandoffPackage:
    """The RM hands the case to appraisal once every H02 condition holds and the customer has the advice.
    Appraisal itself is outside the product: this logs the handoff and returns its package."""
    with _changing(sme_id, user) as case:
        case.fire("hand_off", actor=user.id, role=user.role)
        return _package(case)


@router.get("/{sme_id}/handoff")
def get_handoff(sme_id: str, user: User) -> HandoffPackage:
    """The package of the latest handoff, read back from the evidence it stood on."""
    _staff_only(user)
    case = _open(sme_id, user)
    if case.handed_off is None or case.result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ERRORS["chua_ban_giao"].format(case=sme_id))
    return _package(case)


def _package(case: AdvisoryCase) -> HandoffPackage:
    e, r = case.handed_off, case.result
    ledger = {i: x for x in _ledgers(case) for i in (e.detail["h01"], e.detail["h02"]) if i in x}
    c04 = r.cash.evidence["C04"]
    return HandoffPackage(
        case_id=case.case_id,
        rule_set_version=case.rule_set_version,
        handed_off_by=e.actor,
        handed_off_at=e.recorded_at,
        level=e.detail["level"],
        outcome=r.decision.outcome,
        product_id=r.decision.chosen.product_id if r.decision.chosen else None,
        need=Segment(text=render("{{" + c04 + ".need}}", r.ledger), evidence_id=c04),
        eta=_eta_view(case, ledger[e.detail["h01"]], e.detail["h01"]),
        handoff=_handoff_view(case, ledger[e.detail["h02"]], e.detail["h02"]),
        documents=_documents(case),
        evidence_ids=list(e.evidence_ids),
    )


@router.post("/{sme_id}/draft")
def request_draft(sme_id: str, user: User, lang: Lang) -> CaseDetail:
    """The RM asks the agent again, after the drafting model failed."""
    with _lock:
        if user.role != "rm" or _open(sme_id, user).state != COMPUTED:
            state = TERMS["trang_thai_ho_so"][COMPUTED]
            raise HTTPException(status.HTTP_409_CONFLICT, ERRORS["chua_soan_duoc"].format(state=state))
    return _draft_until_reviewable(sme_id, user, lang)


# The review events below are refused by the state machine for anyone but the RM, and a
# refusal is logged before the 409 goes out.


@router.post("/{sme_id}/approve")
def approve_advice(sme_id: str, body: Approval, user: User, lang: Lang) -> CaseDetail:
    """The RM approves the advice; an edited text must pass the same O rules. The customer reads
    nothing until the RM sends it."""
    with _changing(sme_id, user) as case:
        payload = {}
        if body.text is not None and case.result and (case.draft is None or body.text != case.draft.text):
            d = case.result.decision
            product = d.chosen.product_id if d.chosen else None
            payload["draft"] = Draft(d.outcome, product, body.text, case.draft.lang if case.draft else lang)
        case.fire("approve", actor=user.id, role=user.role, **payload)
        return _detail(case, user)


@router.post("/{sme_id}/send")
def send_advice(sme_id: str, user: User) -> CaseDetail:
    """The RM sends the approved advice to the customer, who reads it from then on. Each sending
    of advice on a case takes the next version number."""
    with _changing(sme_id, user) as case:
        case.fire("send", actor=user.id, role=user.role)
        return _detail(case, user)


@router.post("/{sme_id}/return")
def return_draft(sme_id: str, body: Return, user: User) -> CaseDetail:
    """The RM sends the draft back with a comment; the case waits for a new draft."""
    with _changing(sme_id, user) as case:
        case.fire("return", actor=user.id, role=user.role, comment=_masked(case, body.comment))
        return _detail(case, user)


@router.post("/{sme_id}/close")
def close_case(sme_id: str, body: Closure, user: User) -> CaseDetail:
    """The RM closes the case with a reason; nothing reaches the customer."""
    with _changing(sme_id, user) as case:
        case.fire("close", actor=user.id, role=user.role, reason=_masked(case, body.reason))
        return _detail(case, user)


@router.post("/{sme_id}/reopen")
def reopen_case(sme_id: str, body: Reopening, user: User) -> CaseDetail:
    """The RM reopens an approved, sent or closed case with a reason; the customer stops seeing the advice
    and the case waits for a new draft."""
    with _changing(sme_id, user) as case:
        case.fire("reopen", actor=user.id, role=user.role, reason=_masked(case, body.reason))
        return _detail(case, user)


@router.post("/{sme_id}/opinion")
def record_opinion(sme_id: str, body: Opinion, user: User) -> CaseDetail:
    """The appraiser records an opinion on the draft for the RM to read before approving. The note
    is masked before it is logged; the customer never sees it."""
    with _changing(sme_id, user) as case:
        note = mask_question(body.note, case.result) if case.result else body.note
        case.fire("record_opinion", actor=user.id, role=user.role, stance=body.stance, note=note)
        return _detail(case, user)


@router.post("/{sme_id}/ask")
def ask_assistant(sme_id: str, body: Question, user: User, lang: Lang) -> AskResult:
    """The RM asks the assistant about the engine's results. The answer is logged with its checks;
    one that fails them is withheld and the RM gets the failed checks instead.

    As with drafting, the model is called outside _lock. What-if scenarios the assistant runs are
    computed by the engine on the immutable result, then logged as run_scenario events, each
    recomputed by the state machine from its assumptions, just before the ask that used them."""
    case, question, deps = _begin_ask(sme_id, body, user, lang)
    try:
        text, model = answer_question(deps, question)  # the engine's result is immutable, safe to read unlocked
    except AgentRunError as e:
        _log.warning("the assistant failed on %s: %s", sme_id, e)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, ERRORS["loi_tro_ly"]) from e
    return _finish_ask(sme_id, user, case, question, deps, text, model, body.thread)


class AskStep(BaseModel):
    type: Literal["step"] = "step"
    text: str  # what the assistant is doing; never a figure


class AskSentence(BaseModel):
    type: Literal["sentence"] = "sentence"
    segments: list[Segment]  # one sentence that passed the answer rules on its own


class AskRestart(BaseModel):
    type: Literal["restart"] = "restart"
    rules: list[str]  # the O rules the whole answer failed; the sentences sent so far are void


class AskDone(BaseModel):
    type: Literal["done"] = "done"
    result: AskResult  # as POST /ask returns it; the logged answer, shown only when it passed


class AskFailed(BaseModel):
    type: Literal["error"] = "error"
    status: int
    detail: str


AskEvent = Annotated[AskStep | AskSentence | AskRestart | AskDone | AskFailed, Field(discriminator="type")]


@router.post("/{sme_id}/ask/stream", response_class=EventSourceResponse)
async def ask_assistant_stream(sme_id: str, body: Question, user: User, lang: Lang) -> AsyncIterable[AskEvent]:
    """POST /ask as server-sent events: the assistant's steps, then each sentence of its answer once
    it passes the answer checks on its own, and last the logged result, as POST /ask returns it.

    The stream has begun by the time anything fails, so a refusal or a model failure is an error
    event with the status POST /ask would answer."""
    try:
        case, question, deps = _begin_ask(sme_id, body, user, lang)
        yield AskStep(text="Đang đọc hồ sơ")
        async for e in stream_answer(deps, question):
            if e["type"] == "step":
                yield AskStep(text=e["text"])
            elif e["type"] == "sentence":
                # A sentence may cite a scenario the assistant has just run.
                yield AskSentence(
                    segments=_segments(e["text"], deps.result.ledger, *(s.ledger for s in deps.scenarios), lang=lang)
                )
            elif e["type"] == "restart":
                yield AskRestart(rules=e["rules"])
            else:
                result = _finish_ask(sme_id, user, case, question, deps, e["text"], e["model"], body.thread)
                yield AskDone(result=result)
    except AgentRunError as e:
        _log.warning("the assistant failed on %s: %s", sme_id, e)
        yield AskFailed(status=status.HTTP_502_BAD_GATEWAY, detail=ERRORS["loi_tro_ly"])
    except HTTPException as e:
        yield AskFailed(status=e.status_code, detail=str(e.detail))
    except Rejected as e:
        yield AskFailed(status=status.HTTP_409_CONFLICT, detail=str(e))


def _begin_ask(sme_id: str, body: Question, user: DemoUser, lang: Language) -> tuple[AdvisoryCase, str, AskDeps]:
    """The case, the masked question and what the assistant reads: the chat's earlier turns and the
    masked passages the RM selected. A refused ask is logged and raised here, before any model call."""
    with _changing(sme_id, user) as case:
        allowed = TRANSITIONS.get((case.state, "ask"))
        if allowed is None or allowed[0] != user.role:
            case.fire("ask", actor=user.id, role=user.role, question="", answer="", model={})
        if body.thread is not None and body.thread >= case.next_thread:
            raise HTTPException(status.HTTP_404_NOT_FOUND, ERRORS["khong_co_hoi_thoai"].format(thread=body.thread))
        # The page reads evidence ids off the selection, which may cut one short; only ids the case
        # holds go on, so the model reads no record it does not have.
        ledgers = [case.result.ledger, *(s.ledger for s in case.scenarios)]
        context = [
            Quote(
                mask_question(p.text, case.result),
                tuple(i for i in dict.fromkeys(p.evidence_ids) if any(i in x for x in ledgers)),
            )
            for p in body.context
        ]
        history = [
            Turn(
                e.detail["question"],
                e.detail["answer"] if e.detail["passed"] else None,
                tuple(c["rule_id"] for c in e.detail["checks"] if not c["passed"]),
            )
            for e in case.log
            if e.event == "ask" and e.accepted and e.detail.get("thread", 1) == body.thread
        ]
        deps = AskDeps(case.result, list(case.scenarios), history, context, lang)
        return case, mask_question(body.question, case.result), deps


def _finish_ask(
    sme_id: str,
    user: DemoUser,
    case: AdvisoryCase,
    question: str,
    deps: AskDeps,
    text: str,
    model: dict[str, Any],
    thread: int | None,
) -> AskResult:
    """Logs the scenarios the assistant ran, then the ask with its answer, whose checks run again.
    thread None starts a new chat, numbered here so two new chats at once never share one."""
    with _changing(sme_id, user) as now:
        if now is not case or now.result is not deps.result or len(now.scenarios) != deps.held:
            raise HTTPException(status.HTTP_409_CONFLICT, ERRORS["ho_so_da_doi"])
        # Another request may have moved the case on; the state machine decides whether these still fit.
        for s in deps.new_scenarios:
            now.fire("run_scenario", actor=user.id, role=user.role, rule=s.rule_id, **s.assumptions)
        now.fire(
            "ask",
            actor=user.id,
            role=user.role,
            question=question,
            answer=text,
            model=model,
            scenarios=[s.number for s in deps.new_scenarios],
            thread=thread or now.next_thread,
            context=[{"text": q.text, "evidence_ids": q.evidence_ids} for q in deps.context],
            lang=deps.lang,
        )
        conversation = _conversation(now)
    return AskResult(answer=conversation[-1], conversation=conversation)


@router.get("/{sme_id}/evidence/{evidence_id}")
def get_evidence(sme_id: str, evidence_id: str, user: User) -> EvidenceView:
    _staff_only(user)
    case = _open(sme_id, user)
    # The case's own evidence, a what-if scenario's (staff only, like this route) or an H rule rerun's.
    ledger = next((x for x in _ledgers(case) if evidence_id in x), None)
    if ledger is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ERRORS["khong_co_can_cu"].format(id=evidence_id))
    return EvidenceView(**_plain(asdict(ledger[evidence_id])))


@router.get("/{sme_id}/audit")
def get_audit(sme_id: str, user: User) -> list[AuditEntry]:
    _staff_only(user)
    case = _open(sme_id, user)
    out = []
    lang = "vi"
    for e in case.log:
        entry = AuditEntry(**_plain(asdict(e)))
        if e.accepted and e.event == "submit_draft":
            lang = e.detail.get("lang", "vi")
        if case.result and e.accepted and e.event in ("submit_draft", "approve") and e.detail.get("text"):
            entry.segments = _draft_segments(e.detail["text"], case.result, e.detail.get("lang", lang))
        out.append(entry)
    return out
