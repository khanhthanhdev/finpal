"""The advisory case state machine and its append-only audit log.

TRANSITIONS is the only definition of who may do what in which state. An event outside it,
from the wrong role, or failing its guard is rejected and still logged. The model drafts in
one transition only, submit_draft, which the template takes over once the model's drafts keep
failing; its other event, ask, answers an RM question and leaves the case where it is, as does
run_scenario, a what-if the engine computes for that question in a ledger of its own. The
appraiser (tham_dinh) records an opinion on the draft while it waits for the RM, which also
leaves the case where it is. Only the rm role can approve, and only the rm role can then send
the approved advice; the customer view reads sent cases only. Nothing here lends, disburses or
signs.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Sequence
from dataclasses import asdict, dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from . import CaseResult, params
from .evidence import Ledger
from .handoff import (
    EXISTING_LIMIT,
    INTAKE,
    NON_CREDIT,
    NOT_VERIFIED,
    PARTNER_DECLINED,
    PARTNER_RESPONSES,
    REPAYMENT_SOURCE,
    UNKNOWN,
    VERIFIED,
    check_eta,
    check_handoff,
    check_plan,
)
from .output_check import (
    CHECK_EDITION,
    PLACEHOLDER,
    CheckResult,
    Draft,
    check_answer,
    check_draft,
    name_products,
    render,
)
from .scenarios import Scenario, ScenarioRefused, run_scenario
from .terms import TERMS, refusal

CREATED, CONSENTED, COMPUTED, DRAFTED, IN_REVIEW, APPROVED, SENT, CLOSED, WITHDRAWN = (
    "moi_tao",
    "da_dong_y",
    "da_tinh",
    "da_soan",
    "cho_duyet",
    "da_duyet",
    "da_gui",
    "da_dong",
    "da_thu_hoi",
)

# States where the case has an engine result and is still being worked: the customer marks
# documents, and the RM asks for more, records what it verified and the response ETA.
OPEN = (COMPUTED, IN_REVIEW, APPROVED, SENT)

# (state, event) -> (role allowed to fire it, target). run_checks picks its target from the
# O rules and logs itself as check_passed or check_failed.
TRANSITIONS = {
    # A customer with an account consents on their own. The RM records consent given outside the
    # system, on paper or by phone, and names the channel (DQ-10).
    (CREATED, "give_consent"): ("khach_hang", CONSENTED),
    (CREATED, "record_consent"): ("rm", CONSENTED),
    (WITHDRAWN, "give_consent"): ("khach_hang", CONSENTED),
    (WITHDRAWN, "record_consent"): ("rm", CONSENTED),
    # Withdrawing stops the case: the result, the draft and the sent advice are dropped, and the
    # log stays as it is. Only new consent runs the engine again.
    **{(s, "withdraw_consent"): ("khach_hang", WITHDRAWN) for s in (*OPEN, CLOSED)},
    (CONSENTED, "run_engine"): ("system", COMPUTED),
    (COMPUTED, "submit_draft"): ("agent", DRAFTED),
    (DRAFTED, "run_checks"): ("system", None),
    (IN_REVIEW, "approve"): ("rm", APPROVED),
    (IN_REVIEW, "return"): ("rm", COMPUTED),
    (IN_REVIEW, "close"): ("rm", CLOSED),
    # Approving shows the customer nothing: the RM reads the approved advice once more and sends
    # it as a step of its own. A case approved before this event existed replays as approved, so
    # its customer reads the advice again only after the RM sends it.
    (APPROVED, "send"): ("rm", SENT),
    (APPROVED, "reopen"): ("rm", COMPUTED),
    (SENT, "reopen"): ("rm", COMPUTED),
    (CLOSED, "reopen"): ("rm", COMPUTED),
    # The RM asks the assistant about the engine's results; the case stays where it is.
    (COMPUTED, "ask"): ("rm", COMPUTED),
    (IN_REVIEW, "ask"): ("rm", IN_REVIEW),
    (APPROVED, "ask"): ("rm", APPROVED),
    (SENT, "ask"): ("rm", SENT),
    # A what-if the assistant ran for the RM's question, logged before that ask. RM only, and it
    # changes nothing the customer, the draft or the decision reads.
    (COMPUTED, "run_scenario"): ("rm", COMPUTED),
    (IN_REVIEW, "run_scenario"): ("rm", IN_REVIEW),
    (APPROVED, "run_scenario"): ("rm", APPROVED),
    (SENT, "run_scenario"): ("rm", SENT),
    # The appraiser's opinion on the draft, for the RM to read before approving. It does not
    # gate the approval: cases approved before this event existed must still replay.
    (IN_REVIEW, "record_opinion"): ("tham_dinh", IN_REVIEW),
    # Documents without uploads (DQ-04): the customer says a document is ready or when it will
    # come, the RM asks for more and records what it verified. The RM also records the response
    # ETA. A verification or an ETA reruns the H rule that reads it (BR-38); none moves the case.
    **{(s, "mark_document"): ("khach_hang", s) for s in OPEN},
    **{(s, "request_documents"): ("rm", s) for s in OPEN},
    **{(s, "record_verification"): ("rm", s) for s in OPEN},
    **{(s, "record_eta"): ("rm", s) for s in OPEN},
    # The customer's own estimate of the capital they need, for reference: no rule reads it (BR-39).
    **{(s, "state_need"): ("khach_hang", s) for s in (CREATED, *OPEN)},
    # A counterparty's answer to a non-credit action (DR-08), which reruns H03.
    **{(s, "record_partner_response"): ("rm", s) for s in OPEN},
    # The handoff to appraisal is a package the RM exports once H02 holds, after the customer has
    # the advice (DQ-03). Appraisal itself stays outside the product (BR-26).
    (SENT, "hand_off"): ("rm", SENT),
}

CONSENT_CHANNELS = ("giay", "dien_thoai")
# What the customer says the money is for, when they state their own need (BR-39). A fixed list,
# so no free text about the business is logged.
NEED_PURPOSES = ("tra_nha_cung_cap", "nhap_hang", "tra_luong", "thuc_hien_don_hang", "khac")
# The RM task each non-credit action raises until its counterparty answers.
PARTNER_TASKS = {"N01": "xac_nhan_gia_han", "N02": "xac_nhan_thu_som"}
# A customer's mark on a document: they have it, or they will send it by a date.
HAVE, PROMISED = "da_co", "hen_nop"
DOCUMENT_MARKS = (HAVE, PROMISED)

# The appraiser's stances; any stance but agreement needs a note saying why.
AGREE = "dong_y"
OPINION_STANCES = (AGREE, "luu_y", "khong_dong_y")

# The model name a template draft logs: deterministic text from the engine results, which drafts
# once after the model's drafts fail the O rules MAX_DRAFT_ATTEMPTS times.
TEMPLATE_WRITER = "template"

CUSTOMER_NOTICE = TERMS["loi_nhac_phap_ly"]


class Rejected(Exception):
    pass


def _unmasked(detail: str) -> str:
    """O06 names what it found in English, as check results are logged and replayed; say it in Vietnamese."""
    return ", ".join(TERMS["du_lieu_can_che"].get(d, d) for d in detail.split("; "))


def _comparable(e: LogEntry) -> str:
    """A log entry as stored: JSON turns tuples into lists and dates into strings."""
    return json.dumps(asdict(e), sort_keys=True, default=str)


@dataclass(frozen=True)
class LogEntry:
    seq: int
    case_id: str
    event: str
    actor: str
    role: str
    from_state: str
    to_state: str
    accepted: bool
    detail: dict[str, Any]
    evidence_ids: tuple[str, ...]
    recorded_at: str


@dataclass
class AdvisoryCase:
    case_id: str
    clock: Callable[[], datetime] = lambda: datetime.now(UTC)
    rule_set_version: str = params.RULE_SET_VERSION
    state: str = CREATED
    result: CaseResult | None = None
    draft: Draft | None = None
    checks: list[CheckResult] = field(default_factory=list)
    # The edition of the draft checks the current draft was checked with; its approval is held to the same one.
    check_edition: int = CHECK_EDITION
    failed_attempts: int = 0
    tables_only: bool = False
    approved_draft: Draft | None = None
    # The RM's what-if scenarios, S1 first; for the RM only, so nothing else reads them.
    scenarios: list[Scenario] = field(default_factory=list)
    # Reruns of H01 or H02 on a fact the RM recorded, F1 first, one rule each (BR-38).
    followups: list[Ledger] = field(default_factory=list)
    # How many of them new consent after a withdrawal expired: kept for the audit log and the numbering, read by no rule.
    expired_followups: int = 0
    _log: list[LogEntry] = field(default_factory=list)

    @property
    def log(self) -> tuple[LogEntry, ...]:
        return tuple(self._log)

    @property
    def next_thread(self) -> int:
        """The number a new chat with the assistant takes; an ask logged before chats is in chat 1."""
        asks = [e.detail.get("thread", 1) for e in self._log if e.event == "ask" and e.accepted]
        return max(asks, default=0) + 1

    @property
    def version(self) -> int:
        """How many times advice on this case was sent to the customer; the latest sending is this version."""
        return sum(e.event == "send" and e.accepted for e in self._log)

    @property
    def template_due(self) -> bool:
        """The model has used its drafts; the next draft must come from the template."""
        return self.failed_attempts >= params.MAX_DRAFT_ATTEMPTS

    def _accepted(self, *events: str) -> list[LogEntry]:
        return [e for e in self._log if e.accepted and e.event in events]

    def facts(self, *events: str) -> list[LogEntry]:
        """The accepted events that still count: those since consent was last given again (DQ-13)."""
        consents = self._accepted("give_consent", "record_consent")
        start = max((e.seq for e in consents if e.detail.get("facts_expired")), default=0)
        return [e for e in self._accepted(*events) if e.seq > start]

    @property
    def verifications(self) -> dict[str, str]:
        """What the RM verified, item -> dat or khong_dat; an item's latest record counts."""
        return {e.detail["item"]: e.detail["result"] for e in self.facts("record_verification")}

    @property
    def stated_need(self) -> LogEntry | None:
        """The customer's latest estimate of their own need; the engine's need (C04) never reads it."""
        return next(reversed(self._accepted("state_need")), None)

    @property
    def partner_responses(self) -> dict[str, str]:
        """What each counterparty answered, N rule -> dong_y or tu_choi; a rule's latest record counts."""
        return {e.detail["action"]: e.detail["response"] for e in self.facts("record_partner_response")}

    def current(self, rule: str) -> tuple[Ledger, str]:
        """The latest run of H01, H02 or H03, as (ledger, evidence id): its last rerun, else the engine's own."""
        for ledger in reversed(self.followups[self.expired_followups :]):
            found = [rec.evidence_id for rec in ledger.records() if rec.rule_id == rule]
            if found:
                return ledger, found[0]
        return self.result.ledger, {"H01": self.result.eta, "H02": self.result.handoff, "H03": self.result.plan}[rule]

    def output(self, rule: str) -> dict:
        ledger, evidence_id = self.current(rule)
        return ledger[evidence_id].output

    def recheck(self) -> list[CheckResult] | None:
        """The O rules on the draft waiting for the RM, or the advice approved or sent, under H03's latest main
        plan; None when there is no such text."""
        advice = {IN_REVIEW: self.draft, APPROVED: self.approved_draft, SENT: self.approved_draft}.get(self.state)
        return None if advice is None else self._check(advice)

    def _check(self, draft: Draft) -> list[CheckResult]:
        return check_draft(draft, self.result, self.output("H03"), self.check_edition)

    @property
    def stale_advice(self) -> bool:
        """That text no longer passes the O rules: a counterparty agreed after it was written (DR-08), so the
        main plan moved and the text needs redrafting. The engine's tables alone tell the customer D's
        conclusion, so they are stale once the main plan is a non-credit action."""
        checks = self.recheck()
        if checks is None:
            return self.state in (IN_REVIEW, APPROVED, SENT) and self.output("H03")["main_plan"] == NON_CREDIT
        return not all(c.passed for c in checks)

    @property
    def level(self) -> int:
        """The intake level (DR-01, DR-02, DR-05): 1 until the engine has a result, then H02's."""
        return INTAKE if self.result is None else self.output("H02")["level"]

    @property
    def handed_off(self) -> LogEntry | None:
        """The latest handoff to appraisal, if any."""
        return next(reversed(self.facts("hand_off")), None)

    def checklist(self) -> list[dict]:
        """The documents asked of the customer: the chosen offer's (P09), then the rest of the case's
        credit file. Each is {code, name, available}; available is None when the data cannot tell."""
        chosen = self.result.decision.chosen
        items = [dict(d) for d in chosen.documents] if chosen else []
        seen = {d["code"] for d in items}
        return items + [
            {"code": d["ma_ho_so"], "name": d["ten_ho_so"], "available": d["trang_thai"] != "thieu"}
            for d in self.result.data.documents
            if d["ma_ho_so"] not in seen
        ]

    def documents(self) -> list[dict]:
        """Each checklist document with its status, set by the last event about it, and those events.

        Status: co_san (on file in the data), thieu (missing from it), chua_kiem (the data cannot
        tell), hen_nop (the customer will send it by `due`), cho_xac_minh (the customer has it and
        the RM has not checked it), can_bo_sung (the RM asked for it, or found it wanting) or
        da_xac_minh (the RM verified it)."""
        about = self.facts("mark_document", "request_documents", "record_verification")
        out = []
        for d in self.checklist():
            code = d["code"]
            history = [
                e for e in about if code in (e.detail.get("code"), e.detail.get("item"), *e.detail.get("codes", ()))
            ]
            status, due = {True: "co_san", False: "thieu", None: "chua_kiem"}[d["available"]], None
            if history:
                last = history[-1]
                if last.event == "mark_document":
                    status = PROMISED if last.detail["status"] == PROMISED else "cho_xac_minh"
                    due = last.detail["due"]
                elif last.event == "record_verification":
                    status = "da_xac_minh" if last.detail["result"] == VERIFIED else "can_bo_sung"
                else:
                    status = "can_bo_sung"
            out.append({**d, "status": status, "due": due, "history": history})
        return out

    def tasks(self, role: str) -> list[dict]:
        """What the case waits on, for one role, each {kind, item, status, due}.

        Staff get their open tasks. The customer gets the whole list, done ones included, so the page
        shows progress; status is can_lam (theirs to do), da_hen (they set a date), cho (waiting on the
        bank) or xong (done). Every task comes from the state, the log and H01 or H02, never from a
        figure the client works out."""

        def task(kind, item=None, status="can_lam", due=None):
            return {"kind": kind, "item": item, "status": status, "due": due}

        if role == "khach_hang":
            out = [task("dong_y", status="can_lam" if self.state in (CREATED, WITHDRAWN) else "xong")]
            if self.result is None:
                return out
            for d in self.documents():
                status = {"co_san": None, "hen_nop": "da_hen", "cho_xac_minh": "cho", "da_xac_minh": "xong"}.get(
                    d["status"], "can_lam"
                )
                if status:
                    out.append(task("nop_giay_to", d["code"], status, d["due"]))
            if self.state != CLOSED:
                out.append(task("nhan_khuyen_nghi", status="xong" if self.state == SENT else "cho"))
            return out
        if role == "tham_dinh":
            # An opinion is due on the draft now waiting for the RM, unless one is already logged for it.
            arrived = max(
                (e.seq for e in self._log if e.accepted and e.to_state == IN_REVIEW != e.from_state), default=0
            )
            opined = any(e.seq > arrived for e in self._accepted("record_opinion"))
            return [task("y_kien")] if self.state == IN_REVIEW and not opined else []
        if role != "rm":
            return []
        if self.state == WITHDRAWN:
            return [task("thu_hoi")]
        # Advice written before a counterparty agreed is redrafted (return or reopen), not approved or sent.
        stale = self.stale_advice
        out = [
            task(kind)
            for state, kind in ((COMPUTED, "soan"), (IN_REVIEW, "duyet"), (APPROVED, "gui"))
            if self.state == state and not stale
        ]
        if stale:
            out.append(task("soan_lai"))
        if self.state not in OPEN:
            return out
        out += [task("xac_minh", d["code"]) for d in self.documents() if d["status"] == "cho_xac_minh"]
        # A non-credit action waits on its counterparty until the RM records the answer (DR-08).
        pending = self.output("H03")["pending"]
        # Due when the action must take effect: before the bill falls due (N01), or by the day the buyer's
        # money is wanted (N02).
        out += [
            task(
                PARTNER_TASKS[a.rule_id], a.document, due=(a.from_date if a.rule_id == "N01" else a.to_date).isoformat()
            )
            for a in self.result.actions
            if a.rule_id in pending
        ]
        if self.output("H01")["timing"] == UNKNOWN:
            out.append(task("nhap_eta"))
        handoff, h02 = self.handed_off, self.current("H02")[1]
        if handoff and handoff.detail["h02"] != h02 and not self.output("H02")["ready"]:
            out.append(task("ra_lai"))  # a fact changed after the handoff, and the conditions no longer hold
        elif self.state == SENT and self.output("H02")["ready"] and not (handoff and handoff.detail["h02"] == h02):
            out.append(task("ban_giao"))
        return out

    def progress(self) -> dict[str, int]:
        """How many of the customer's tasks are done, of how many."""
        tasks = self.tasks("khach_hang")
        return {"done": sum(t["status"] == "xong" for t in tasks), "total": len(tasks)}

    def rereviews(self) -> list[dict]:
        """Each rerun of H01 or H02 on a recorded fact, with the conclusion before and after it (BR-38).
        The earlier evidence stays in its ledger; nothing of C to V reruns, so the advice stays as sent."""
        conclusion = {"H01": "timing", "H02": "level", "H03": "main_plan"}
        r = self.result
        before = {rule: (i, r.ledger[i].output) for rule, i in (("H01", r.eta), ("H02", r.handoff), ("H03", r.plan))}
        out = []
        for e in self.facts("record_eta", "record_verification", "record_partner_response"):
            rule, d = e.detail["rule"], e.detail
            previous, earlier = before[rule]
            key = conclusion[rule]
            out.append(
                {
                    "seq": e.seq,
                    "rule_id": rule,
                    "evidence_id": d["evidence_id"],
                    "previous_evidence_id": previous,
                    "conclusion": key,
                    "before": earlier[key],
                    "after": d["output"][key],
                }
            )
            before[rule] = (d["evidence_id"], d["output"])
        return out

    def fire(self, event: str, actor: str, role: str, **payload: Any) -> str:
        """Applies one event and returns the new state, or raises Rejected."""
        try:
            allowed = TRANSITIONS.get((self.state, event))
            if allowed is None:
                name = TERMS["su_kien_nhat_ky"].get(event, event)
                state = TERMS["trang_thai_ho_so"][self.state]
                raise Rejected(refusal("sai_trang_thai", event=name, state=state))
            allowed_role, target = allowed
            if role != allowed_role:
                roles = TERMS["vai_tro"]
                name = TERMS["su_kien_nhat_ky"].get(event, event)
                needed, got = roles.get(allowed_role, allowed_role), roles.get(role, role)
                raise Rejected(refusal("sai_vai_tro", event=name, needed=needed, role=got))
            logged_event, target, detail, evidence = getattr(self, f"_{event}")(target, **payload)
        except Rejected as e:
            self._append(event, actor, role, self.state, False, {"reason": str(e)}, ())
            raise
        previous, self.state = self.state, target
        self._append(logged_event, actor, role, previous, True, detail, evidence, to_state=target)
        return target

    @classmethod
    def replay(cls, case_id: str, entries: Sequence[LogEntry], evaluate: Callable[[], CaseResult]) -> AdvisoryCase:
        """Rebuilds a case from its stored audit log by firing each accepted event again.

        The engine result is recomputed with evaluate(), which gives the same evidence for the same
        data and rule set version. The rebuilt log must equal the stored one, so a case never
        comes back in a state its log does not show.
        """
        case = cls(case_id)
        # Before anything replays: entries logged under another rule set may lack what this one reads.
        for e in entries:
            if e.accepted and e.event == "run_engine" and e.detail["rule_set_version"] != case.rule_set_version:
                raise ValueError(
                    f"{case_id} was computed with rule set {e.detail['rule_set_version']}, not {case.rule_set_version}"
                )
        for e in entries:
            case.clock = lambda at=e.recorded_at: datetime.fromisoformat(at)
            if not e.accepted:
                case._log.append(e)  # a refused event changed nothing but the log
                continue
            d = e.detail
            if e.event in ("record_consent", "give_consent"):
                fields = ("cic", "customer_data", "tax_invoice", *(("channel",) if e.event == "record_consent" else ()))
                # New consent logged before DQ-13 expired no fact, and later entries were computed on them.
                expire = d.get("facts_expired", False)
                case.fire(e.event, e.actor, e.role, expire=expire, **{k: d[k] for k in fields})
            elif e.event == "withdraw_consent":
                case.fire(e.event, e.actor, e.role, reason=d["reason"])
            elif e.event == "mark_document":
                case.fire(e.event, e.actor, e.role, code=d["code"], status=d["status"], due=d["due"], note=d["note"])
            elif e.event == "request_documents":
                case.fire(e.event, e.actor, e.role, codes=d["codes"], note=d["note"])
            elif e.event == "record_verification":
                # Reruns H02 on the verifications so far; its evidence must come out the same.
                case.fire(e.event, e.actor, e.role, item=d["item"], result=d["result"], note=d["note"])
            elif e.event == "record_eta":
                case.fire(
                    e.event,
                    e.actor,
                    e.role,
                    response_eta=d["response_eta"],
                    next_update=d["next_update"],
                    note=d["note"],
                )
            elif e.event == "state_need":
                case.fire(e.event, e.actor, e.role, amount=d["amount"], needed_by=d["needed_by"], purpose=d["purpose"])
            elif e.event == "record_partner_response":
                case.fire(e.event, e.actor, e.role, action=d["action"], response=d["response"], note=d["note"])
            elif e.event == "hand_off":
                case.fire(e.event, e.actor, e.role)
            elif e.event == "run_engine":
                case.fire(e.event, e.actor, e.role, result=evaluate())
            elif e.event == "submit_draft":
                draft = Draft(d["outcome"], d["product"], d["text"], d.get("lang", "vi"))
                case.fire(e.event, e.actor, e.role, draft=draft, model=d["model"])
            elif e.event in ("check_passed", "check_failed"):
                # Checks logged before editions were the first.
                case.fire("run_checks", e.actor, e.role, edition=d.get("edition", 1))
            elif e.event == "approve":
                decision = case.result.decision
                product = decision.chosen.product_id if decision.chosen else None
                edited = Draft(decision.outcome, product, d["text"], d.get("lang", "vi"))
                case.fire(e.event, e.actor, e.role, logged=True, **({"draft": edited} if d["edited_by_rm"] else {}))
            elif e.event == "send":
                case.fire(e.event, e.actor, e.role, logged=True)
            elif e.event == "return":
                case.fire(e.event, e.actor, e.role, comment=d["comment"])
            elif e.event in ("close", "reopen"):
                case.fire(e.event, e.actor, e.role, reason=d["reason"])
            elif e.event == "record_opinion":
                case.fire(e.event, e.actor, e.role, stance=d["stance"], note=d["note"])
            elif e.event == "run_scenario":
                # Recomputed from the logged assumptions; its output must come out the same.
                case.fire(e.event, e.actor, e.role, rule=d["rule"], **d["assumptions"])
            elif e.event == "ask":
                # The logged answer, not a new one; the checks it was logged with run again and must
                # come out the same. Chat and selected passages exist only in asks logged since chats.
                case.fire(
                    e.event,
                    e.actor,
                    e.role,
                    question=d["question"],
                    answer=d["answer"],
                    model=d["model"],
                    scenarios=d["scenarios"],
                    rules=[c["rule_id"] for c in d["checks"]],
                    edition=d.get("edition", 2),
                    **{k: d[k] for k in ("thread", "context", "lang") if k in d},
                )
            else:
                raise ValueError(f"cannot replay event {e.event}")
        if [_comparable(e) for e in case.log] != [_comparable(e) for e in entries]:
            raise ValueError(f"replaying {case_id} did not reproduce its audit log")
        case.clock = cls.clock
        return case

    def customer_view(self) -> dict:
        if self.state != SENT:
            raise Rejected(refusal("chi_ban_da_gui", state=TERMS["trang_thai_ho_so"][self.state]))
        r = self.result
        return {
            "case_id": self.case_id,
            "version": self.version,
            "outcome": r.decision.outcome,
            "product": r.decision.chosen.product_id if r.decision.chosen else None,
            "advice": name_products(render(self.approved_draft.text, r.ledger, self.approved_draft.lang), r)
            if self.approved_draft
            else None,
            "missing_documents": [d["ten_ho_so"] for d in r.missing_documents],
            "notice": CUSTOMER_NOTICE,
        }

    def _append(self, event, actor, role, from_state, accepted, detail, evidence, to_state=None):
        self._log.append(
            LogEntry(
                seq=len(self._log) + 1,
                case_id=self.case_id,
                event=event,
                actor=actor,
                role=role,
                from_state=from_state,
                to_state=to_state or from_state,
                accepted=accepted,
                detail=detail,
                evidence_ids=tuple(evidence),
                recorded_at=self.clock().isoformat(),
            )
        )

    # Handlers check their guard and return (logged event, target, detail, evidence ids).

    def _require_masked(self, text: str, what: str) -> str:
        """Free text is logged as it comes, so it must arrive masked, as a question does."""
        unmasked = check_answer(text, self.result, rules=["O06"])[0]
        if not unmasked.passed:
            raise Rejected(refusal("chua_che_du_lieu", what=what, found=_unmasked(unmasked.detail)))
        return text.strip()

    def _date(self, value: str | None, what: str) -> date | None:
        """A date the RM or the customer gives, which may not lie before the data's evaluation date."""
        if value is None:
            return None
        try:
            day = date.fromisoformat(value)
        except ValueError as e:
            raise Rejected(refusal("ngay_khong_hop_le", what=what, value=value)) from e
        if day < self.result.data.evaluation_date:
            evaluated = self.result.data.evaluation_date
            raise Rejected(refusal("ngay_truoc_ngay_chot", what=what, value=value, date=evaluated))
        return day

    def _consent(self, cic: bool, customer_data: bool, tax_invoice: bool, expire: bool) -> dict:
        # The third item, tax returns and e-invoices, is recorded only: no data waits on it yet (DQ-10).
        if not (cic and customer_data):
            raise Rejected(refusal("thieu_dong_y"))
        detail = {"cic": cic, "customer_data": customer_data, "tax_invoice": tax_invoice}
        if self.state != WITHDRAWN or not expire:
            return detail
        # What was recorded under the withdrawn consent stops counting, so the case starts over (DQ-13).
        self.expired_followups = len(self.followups)
        return {**detail, "facts_expired": True}

    def _record_consent(
        self,
        target,
        *,
        cic: bool,
        customer_data: bool,
        channel: str,
        tax_invoice: bool = False,
        expire: bool = True,
    ):
        """Consent the customer gave the RM outside the system; the RM names the channel (DQ-10)."""
        # Checked first: _consent expires the earlier facts, and a refused event must change nothing.
        if cic and customer_data and channel not in CONSENT_CHANNELS:
            raise Rejected(refusal("thieu_kenh_dong_y", channels=", ".join(CONSENT_CHANNELS)))
        detail = self._consent(cic, customer_data, tax_invoice, expire)
        return "record_consent", target, {**detail, "channel": channel}, ()

    def _give_consent(self, target, *, cic: bool, customer_data: bool, tax_invoice: bool = False, expire: bool = True):
        return "give_consent", target, self._consent(cic, customer_data, tax_invoice, expire), ()

    def _withdraw_consent(self, target, *, reason: str = ""):
        reason = self._require_masked(reason, "Lý do")
        # The case stops: nothing computed from the customer's data stays readable, and the customer
        # no longer sees the advice. The log keeps every earlier entry.
        self.result, self.draft, self.approved_draft, self.checks = None, None, None, []
        self.tables_only, self.failed_attempts = False, 0
        return "withdraw_consent", target, {"reason": reason}, ()

    def _mark_document(self, target, *, code: str, status: str, due: str | None = None, note: str = ""):
        if code not in {d["code"] for d in self.checklist()}:
            raise Rejected(refusal("giay_to_ngoai_danh_sach", code=code))
        if status not in DOCUMENT_MARKS:
            raise Rejected(refusal("trang_thai_khong_hop_le", allowed=", ".join(DOCUMENT_MARKS), value=status))
        if status == PROMISED and due is None:
            raise Rejected(refusal("hen_nop_thieu_ngay"))
        day = self._date(due, "Ngày hẹn nộp") if status == PROMISED else None
        detail = {"code": code, "status": status, "due": day.isoformat() if day else None}
        return "mark_document", target, {**detail, "note": self._require_masked(note, "Ghi chú")}, ()

    def _request_documents(self, target, *, codes: Sequence[str], note: str = ""):
        codes = list(dict.fromkeys(codes))
        unknown = sorted(set(codes) - {d["code"] for d in self.checklist()})
        if not codes or unknown:
            raise Rejected(refusal("giay_to_la", codes=", ".join(unknown)) if unknown else refusal("chua_chon_giay_to"))
        return "request_documents", target, {"codes": codes, "note": self._require_masked(note, "Ghi chú")}, ()

    def _rerun(self, check, **facts) -> tuple[str, dict]:
        """Runs one H rule again in a ledger of its own, F<n>; returns its evidence id and output."""
        r = self.result
        ledger = Ledger(self.case_id, r.ledger.data_date, scope=f"F{len(self.followups) + 1}")
        if check is check_eta:
            evidence_id = check_eta(r.data, r.cash, r.decision, ledger, **facts)
        elif check is check_plan:
            evidence_id = check_plan(r.data, r.decision, r.actions, ledger, **facts)
        else:
            evidence_id = check_handoff(r.data, r.decision, ledger, **facts)
        self.followups.append(ledger)
        return evidence_id, ledger[evidence_id].output

    def _record_verification(self, target, *, item: str, result: str, note: str = ""):
        """The RM's check of a document, of the repayment source (DR-04), or of the existing line an offer
        draws on; H02 reruns on it."""
        items = {REPAYMENT_SOURCE, *(d["code"] for d in self.checklist())}
        if any(o.product["nguon_tai_san"] == EXISTING_LIMIT for o in self.result.offers):
            items.add(EXISTING_LIMIT)
        if item not in items:
            raise Rejected(refusal("muc_xac_minh_la", item=item, source=REPAYMENT_SOURCE))
        if result not in (VERIFIED, NOT_VERIFIED):
            raise Rejected(refusal("ket_qua_khong_hop_le", verified=VERIFIED, not_verified=NOT_VERIFIED, value=result))
        note = self._require_masked(note, "Ghi chú")
        if result == NOT_VERIFIED and not note:
            raise Rejected(refusal("khong_dat_thieu_ghi_chu"))
        evidence_id, output = self._rerun(check_handoff, verifications={**self.verifications, item: result})
        detail = {"item": item, "result": result, "note": note, "rule": "H02"}
        return "record_verification", target, {**detail, "evidence_id": evidence_id, "output": output}, (evidence_id,)

    def _record_eta(self, target, *, response_eta: str | None = None, next_update: str | None = None, note: str = ""):
        """The response ETA the credit contact gave and the next update; H01 reruns on them (DR-03).
        An ETA nobody can give yet is recorded as unknown, with the reason."""
        eta, update = (
            self._date(response_eta, "Ngày phản hồi dự kiến"),
            self._date(next_update, "Ngày cập nhật tiếp theo"),
        )
        note = self._require_masked(note, "Ghi chú")
        if eta is None and not note:
            raise Rejected(refusal("eta_thieu_ghi_chu"))
        evidence_id, output = self._rerun(check_eta, response_eta=eta, next_update=update)
        detail = {"response_eta": eta and eta.isoformat(), "next_update": update and update.isoformat(), "note": note}
        detail["rule"] = "H01"
        return "record_eta", target, {**detail, "evidence_id": evidence_id, "output": output}, (evidence_id,)

    def _state_need(self, target, *, amount: int, purpose: str, needed_by: str | None = None):
        """The customer's estimate: how much, for what and by when (DR-01). It stays theirs, shown beside
        the engine's need for reference; no rule reads it, so it changes no figure or conclusion."""
        if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
            raise Rejected(refusal("so_tien_khong_hop_le", value=amount))
        if purpose not in NEED_PURPOSES:
            raise Rejected(refusal("muc_dich_khong_hop_le", allowed=", ".join(NEED_PURPOSES), value=purpose))
        day = None
        if needed_by is not None:
            try:
                day = date.fromisoformat(needed_by)
            except ValueError as e:
                raise Rejected(refusal("ngay_khong_hop_le", what="Ngày cần vốn", value=needed_by)) from e
        detail = {"amount": amount, "purpose": purpose, "needed_by": day.isoformat() if day else None}
        return "state_need", target, detail, ()

    def _record_partner_response(self, target, *, action: str, response: str, note: str = ""):
        """What the supplier or buyer answered to a non-credit action (DR-08); H03 reruns on it."""
        if action not in {a.rule_id for a in self.result.actions if a.counterparty}:
            raise Rejected(refusal("khong_co_bien_phap", action=action))
        if response not in PARTNER_RESPONSES:
            raise Rejected(refusal("phan_hoi_khong_hop_le", allowed=", ".join(PARTNER_RESPONSES), value=response))
        note = self._require_masked(note, "Ghi chú")
        if response == PARTNER_DECLINED and not note:
            raise Rejected(refusal("tu_choi_thieu_ghi_chu"))
        evidence_id, output = self._rerun(check_plan, responses={**self.partner_responses, action: response})
        detail = {"action": action, "response": response, "note": note, "rule": "H03"}
        return (
            "record_partner_response",
            target,
            {**detail, "evidence_id": evidence_id, "output": output},
            (evidence_id,),
        )

    def _hand_off(self, target):
        """The RM confirms the case for appraisal once all three H02 conditions hold (DR-05)."""
        h02 = self.current("H02")[1]
        output = self.output("H02")
        if not output["ready"]:
            labels = TERMS["dieu_kien_chuyen_tham_dinh"]
            missing = ", ".join(labels[k] for k in ("san_pham", "nguon_tra_no", "chung_tu") if not output[k])
            raise Rejected(refusal("chua_du_dieu_kien_chuyen", missing=missing))
        if self.handed_off and self.handed_off.detail["h02"] == h02:
            raise Rejected(refusal("da_chuyen_tham_dinh"))
        h01 = self.current("H01")[1]
        detail = {"level": output["level"], "h01": h01, "h02": h02}
        return "hand_off", target, detail, (h02, h01, self.result.decision.evidence)

    def _run_engine(self, target, *, result: CaseResult):
        if result.data.case_id != self.case_id:
            raise Rejected(refusal("ket_qua_cua_ho_so_khac", other=result.data.case_id, case=self.case_id))
        if len(result.data.weeks) != 26:
            raise Rejected(refusal("du_bao_sai_so_tuan", weeks=len(result.data.weeks)))
        records = result.ledger.records()
        if any(e.rule_set_version != self.rule_set_version or e.case_id != self.case_id for e in records):
            raise Rejected(refusal("bang_chung_lech"))
        self.result = result
        detail = {"outcome": result.decision.outcome, "rule_set_version": self.rule_set_version}
        return "run_engine", target, detail, (result.decision.evidence,)

    def _submit_draft(self, target, *, draft: Draft, model: dict):
        missing = {"name", "parameters", "prompt_version"} - model.keys()
        if missing:
            raise Rejected(refusal("thieu_thong_tin_mo_hinh", missing=", ".join(sorted(missing))))
        if (model["name"] == TEMPLATE_WRITER) != self.template_due:
            key = "chi_van_ban_mau" if self.template_due else "van_ban_mau_qua_som"
            raise Rejected(refusal(key, attempts=params.MAX_DRAFT_ATTEMPTS))
        self.draft = draft
        detail = {"model": model, "outcome": draft.outcome, "product": draft.product_id, "text": draft.text}
        # Vietnamese goes unnamed, as every draft did before there was a choice.
        if draft.lang != "vi":
            detail["lang"] = draft.lang
        return "submit_draft", target, detail, ()

    def _run_checks(self, target, *, edition: int = CHECK_EDITION):
        self.check_edition = edition
        self.checks = self._check(self.draft)
        failed = [c.rule_id for c in self.checks if not c.passed]
        detail = {"failed": failed, "details": {c.rule_id: c.detail for c in self.checks if not c.passed}}
        if edition > 1:  # the first edition was logged without a number
            detail["edition"] = edition
        if not failed:
            return "check_passed", IN_REVIEW, detail, ()
        self.failed_attempts += 1
        if self.failed_attempts <= params.MAX_DRAFT_ATTEMPTS:  # the model again, or then the template
            return "check_failed", COMPUTED, detail, ()
        # The template failed too. The RM still gets the case, with the engine's tables and no text.
        self.draft, self.tables_only = None, True
        return "check_failed", IN_REVIEW, {**detail, "tables_only": True}, ()

    def _approve(self, target, *, draft: Draft | None = None, logged: bool = False):
        """logged: replaying an approval that was accepted, maybe before stale tables were refused."""
        final = draft or self.draft
        if final is None:
            if not self.tables_only:
                raise Rejected(refusal("khong_co_gi_de_duyet"))
            if self.stale_advice and not logged:
                raise Rejected(refusal("bang_so_da_doi"))
        else:
            failed = [c for c in self._check(final) if not c.passed]
            if failed:
                labels = TERMS["kiem_tra_ban_nhap"]
                named = ", ".join(f"{c.rule_id} {labels.get(c.rule_id, '')} ({c.detail})" for c in failed)
                raise Rejected(refusal("noi_dung_duyet_khong_dat", failed=named))
        self.approved_draft = final
        detail = {"edited_by_rm": draft is not None, "text": final.text if final else None}
        # Replay needs the language of a text the RM wrote where there was no draft to take it from.
        if draft and draft.lang != "vi":
            detail["lang"] = draft.lang
        return "approve", target, detail, (self.result.decision.evidence,)

    def _send(self, target, *, logged: bool = False):
        """logged: replaying a sending that was accepted, maybe before stale tables were refused."""
        if self.stale_advice and not (logged and self.approved_draft is None):
            raise Rejected(refusal("phuong_an_da_doi"))
        # What goes out is the approved advice as it stands; the log numbers each sending.
        return "send", target, {"version": self.version + 1}, (self.result.decision.evidence,)

    def _return(self, target, *, comment: str):
        if not comment.strip():
            raise Rejected(refusal("tra_lai_thieu_nhan_xet"))
        # The checks belonged to the draft that is now gone.
        self.draft, self.checks, self.tables_only, self.failed_attempts = None, [], False, 0
        return "return", target, {"comment": comment}, ()

    def _close(self, target, *, reason: str):
        if not reason.strip():
            raise Rejected(refusal("dong_thieu_ly_do"))
        return "close", target, {"reason": reason}, ()

    def _reopen(self, target, *, reason: str):
        if not reason.strip():
            raise Rejected(refusal("mo_lai_thieu_ly_do"))
        # The customer stops seeing the advice that was sent; the case waits for a new draft.
        self.draft, self.checks, self.tables_only, self.failed_attempts = None, [], False, 0
        self.approved_draft = None
        return "reopen", target, {"reason": reason}, ()

    def _record_opinion(self, target, *, stance: str, note: str):
        if stance not in OPINION_STANCES:
            raise Rejected(refusal("y_kien_khong_hop_le", allowed=", ".join(OPINION_STANCES), value=stance))
        if stance != AGREE and not note.strip():
            raise Rejected(refusal("y_kien_thieu_ghi_chu"))
        # The note is logged as it comes, so it must arrive masked, as a question does.
        unmasked = next(c for c in check_answer(note, self.result) if c.rule_id == "O06")
        if not unmasked.passed:
            raise Rejected(refusal("chua_che_du_lieu", what="Ghi chú", found=_unmasked(unmasked.detail)))
        return "record_opinion", target, {"stance": stance, "note": note.strip()}, ()

    def _run_scenario(self, target, *, rule: str, **assumptions: Any):
        number = len(self.scenarios) + 1
        try:
            scenario = run_scenario(self.result, number, rule, **assumptions)
        except ScenarioRefused as e:
            raise Rejected(refusal("tu_choi_kich_ban", why=e)) from e
        self.scenarios.append(scenario)
        detail = {
            "scenario": number,
            "rule": rule,
            "assumptions": scenario.assumptions,
            "evidence_id": scenario.evidence,
            "output": scenario.ledger[scenario.evidence].output,
        }
        return "run_scenario", target, detail, (scenario.evidence,)

    def _ask(
        self,
        target,
        *,
        question: str,
        answer: str,
        model: dict,
        scenarios: Sequence[int] = (),
        thread: int | None = None,
        context: Sequence[dict] | None = None,
        rules: Sequence[str] | None = None,
        lang: str = "vi",
        edition: int = CHECK_EDITION,
    ):
        """scenarios: the numbers of the what-ifs run for this question, logged just before it.
        thread: the RM's chat the question belongs to, 1 for the first; an existing one, or the next
        number to start a new chat. context: passages the RM selected on the case page for the
        question, each {"text", "evidence_ids"}. An ask logged before chats existed has neither.
        rules: the answer rules to run, as replay passes those the entry was logged with; None runs
        them all. lang: the language the answer is written in. edition: the edition of the checks, as
        replay passes the one the entry was logged with."""
        missing = {"name", "parameters", "prompt_version"} - model.keys()
        if missing:
            raise Rejected(refusal("thieu_thong_tin_mo_hinh", missing=", ".join(sorted(missing))))
        if not question.strip():
            raise Rejected(refusal("cau_hoi_trong"))
        unknown = [n for n in scenarios if not 1 <= n <= len(self.scenarios)]
        if unknown:
            raise Rejected(refusal("khong_co_kich_ban", numbers=", ".join(map(str, unknown))))
        if thread is not None and not 1 <= thread <= self.next_thread:
            raise Rejected(refusal("khong_co_hoi_thoai", thread=thread, next=self.next_thread))
        # The question and the selected passages are logged as they come, so they must arrive masked.
        ledgers = [self.result.ledger, *(s.ledger for s in self.scenarios)]
        for text, what in [(question, "Câu hỏi"), *((q["text"], "Đoạn được chọn") for q in context or ())]:
            unmasked = check_answer(text, self.result, rules=["O06"])[0]
            if not unmasked.passed:
                raise Rejected(refusal("chua_che_truoc_khi_hoi", what=what, found=_unmasked(unmasked.detail)))
        strays = [i for q in context or () for i in q["evidence_ids"] if not any(i in ledger for ledger in ledgers)]
        if strays:
            raise Rejected(refusal("bang_chung_la", ids=", ".join(strays)))
        # The answer is logged whole for the audit; the RM reads it only when every check passed.
        # Its figures may come from the case's ledger or from any of the RM's scenarios.
        checks = check_answer(answer, self.result, ledgers[1:], rules, lang, edition)
        detail = {
            "question": question,
            "answer": answer,
            "model": model,
            "scenarios": list(scenarios),
            **({} if thread is None else {"thread": thread}),
            **({} if lang == "vi" else {"lang": lang}),
            # An answer logged before edition 3 names none.
            **({"edition": edition} if edition >= 3 else {}),
            **(
                {}
                if context is None
                else {"context": [{"text": q["text"], "evidence_ids": list(q["evidence_ids"])} for q in context]}
            ),
            "checks": [asdict(c) for c in checks],
            "passed": all(c.passed for c in checks),
        }
        cited = dict.fromkeys(
            m.group(1) for m in PLACEHOLDER.finditer(answer) if any(m.group(1) in ledger for ledger in ledgers)
        )
        return "ask", target, detail, tuple(cited)
