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
from datetime import UTC, datetime
from typing import Any

from . import CaseResult, params
from .output_check import PLACEHOLDER, CheckResult, Draft, check_answer, check_draft, render
from .scenarios import Scenario, ScenarioRefused, run_scenario

CREATED, CONSENTED, COMPUTED, DRAFTED, IN_REVIEW, APPROVED, SENT, CLOSED = (
    "moi_tao",
    "da_dong_y",
    "da_tinh",
    "da_soan",
    "cho_duyet",
    "da_duyet",
    "da_gui",
    "da_dong",
)

# (state, event) -> (role allowed to fire it, target). run_checks picks its target from the
# O rules and logs itself as check_passed or check_failed.
TRANSITIONS = {
    (CREATED, "record_consent"): ("rm", CONSENTED),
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
}

# The appraiser's stances; any stance but agreement needs a note saying why.
AGREE = "dong_y"
OPINION_STANCES = (AGREE, "luu_y", "khong_dong_y")

# The model name a template draft logs: deterministic text from the engine results, which drafts
# once after the model's drafts fail the O rules MAX_DRAFT_ATTEMPTS times.
TEMPLATE_WRITER = "template"

CUSTOMER_NOTICE = (
    "Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. "
    "Ngân hàng chưa thẩm định hay phê duyệt khoản vay nào."
)


class Rejected(Exception):
    pass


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
    failed_attempts: int = 0
    tables_only: bool = False
    approved_draft: Draft | None = None
    # The RM's what-if scenarios, S1 first; for the RM only, so nothing else reads them.
    scenarios: list[Scenario] = field(default_factory=list)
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

    def fire(self, event: str, actor: str, role: str, **payload: Any) -> str:
        """Applies one event and returns the new state, or raises Rejected."""
        try:
            allowed = TRANSITIONS.get((self.state, event))
            if allowed is None:
                raise Rejected(f"{event} is not allowed in state {self.state}")
            allowed_role, target = allowed
            if role != allowed_role:
                raise Rejected(f"{event} needs role {allowed_role}, not {role}")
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
        for e in entries:
            case.clock = lambda at=e.recorded_at: datetime.fromisoformat(at)
            if not e.accepted:
                case._log.append(e)  # a refused event changed nothing but the log
                continue
            d = e.detail
            if e.event == "record_consent":
                case.fire(e.event, e.actor, e.role, cic=d["cic"], customer_data=d["customer_data"])
            elif e.event == "run_engine":
                if d["rule_set_version"] != case.rule_set_version:
                    raise ValueError(
                        f"{case_id} was computed with rule set {d['rule_set_version']}, not {case.rule_set_version}"
                    )
                case.fire(e.event, e.actor, e.role, result=evaluate())
            elif e.event == "submit_draft":
                draft = Draft(d["outcome"], d["product"], d["text"])
                case.fire(e.event, e.actor, e.role, draft=draft, model=d["model"])
            elif e.event in ("check_passed", "check_failed"):
                case.fire("run_checks", e.actor, e.role)
            elif e.event == "approve":
                decision = case.result.decision
                edited = Draft(decision.outcome, decision.chosen.product_id if decision.chosen else None, d["text"])
                case.fire(e.event, e.actor, e.role, **({"draft": edited} if d["edited_by_rm"] else {}))
            elif e.event == "send":
                case.fire(e.event, e.actor, e.role)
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
                    **{k: d[k] for k in ("thread", "context") if k in d},
                )
            else:
                raise ValueError(f"cannot replay event {e.event}")
        if [_comparable(e) for e in case.log] != [_comparable(e) for e in entries]:
            raise ValueError(f"replaying {case_id} did not reproduce its audit log")
        case.clock = cls.clock
        return case

    def customer_view(self) -> dict:
        if self.state != SENT:
            raise Rejected(f"the customer sees sent advice only; this case is {self.state}")
        r = self.result
        return {
            "case_id": self.case_id,
            "version": self.version,
            "outcome": r.decision.outcome,
            "product": r.decision.chosen.product_id if r.decision.chosen else None,
            "advice": render(self.approved_draft.text, r.ledger) if self.approved_draft else None,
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

    def _record_consent(self, target, *, cic: bool, customer_data: bool):
        if not (cic and customer_data):
            raise Rejected("consent to the CIC check and to customer data use is required")
        return "record_consent", target, {"cic": cic, "customer_data": customer_data}, ()

    def _run_engine(self, target, *, result: CaseResult):
        if result.data.case_id != self.case_id:
            raise Rejected(f"result is for {result.data.case_id}, not {self.case_id}")
        if len(result.data.weeks) != 26:
            raise Rejected(f"forecast has {len(result.data.weeks)} weeks, not 26")
        records = result.ledger.records()
        if any(e.rule_set_version != self.rule_set_version or e.case_id != self.case_id for e in records):
            raise Rejected("evidence from another rule set version or case")
        self.result = result
        detail = {"outcome": result.decision.outcome, "rule_set_version": self.rule_set_version}
        return "run_engine", target, detail, (result.decision.evidence,)

    def _submit_draft(self, target, *, draft: Draft, model: dict):
        missing = {"name", "parameters", "prompt_version"} - model.keys()
        if missing:
            raise Rejected(f"model record lacks {sorted(missing)}")
        if (model["name"] == TEMPLATE_WRITER) != self.template_due:
            raise Rejected(
                f"only the template drafts after {params.MAX_DRAFT_ATTEMPTS} failed drafts"
                if self.template_due
                else f"the template drafts only after {params.MAX_DRAFT_ATTEMPTS} failed drafts"
            )
        self.draft = draft
        detail = {"model": model, "outcome": draft.outcome, "product": draft.product_id, "text": draft.text}
        return "submit_draft", target, detail, ()

    def _run_checks(self, target):
        self.checks = check_draft(self.draft, self.result)
        failed = [c.rule_id for c in self.checks if not c.passed]
        detail = {"failed": failed, "details": {c.rule_id: c.detail for c in self.checks if not c.passed}}
        if not failed:
            return "check_passed", IN_REVIEW, detail, ()
        self.failed_attempts += 1
        if self.failed_attempts <= params.MAX_DRAFT_ATTEMPTS:  # the model again, or then the template
            return "check_failed", COMPUTED, detail, ()
        # The template failed too. The RM still gets the case, with the engine's tables and no text.
        self.draft, self.tables_only = None, True
        return "check_failed", IN_REVIEW, {**detail, "tables_only": True}, ()

    def _approve(self, target, *, draft: Draft | None = None):
        final = draft or self.draft
        if final is None:
            if not self.tables_only:
                raise Rejected("nothing to approve")
        else:
            failed = [c for c in check_draft(final, self.result) if not c.passed]
            if failed:
                raise Rejected("approved text fails " + ", ".join(f"{c.rule_id} ({c.detail})" for c in failed))
        self.approved_draft = final
        detail = {"edited_by_rm": draft is not None, "text": final.text if final else None}
        return "approve", target, detail, (self.result.decision.evidence,)

    def _send(self, target):
        # What goes out is the approved advice as it stands; the log numbers each sending.
        return "send", target, {"version": self.version + 1}, (self.result.decision.evidence,)

    def _return(self, target, *, comment: str):
        if not comment.strip():
            raise Rejected("a returned case needs a comment for the redraft")
        # The checks belonged to the draft that is now gone.
        self.draft, self.checks, self.tables_only, self.failed_attempts = None, [], False, 0
        return "return", target, {"comment": comment}, ()

    def _close(self, target, *, reason: str):
        if not reason.strip():
            raise Rejected("closing a case needs a reason")
        return "close", target, {"reason": reason}, ()

    def _reopen(self, target, *, reason: str):
        if not reason.strip():
            raise Rejected("reopening a case needs a reason")
        # The customer stops seeing the advice that was sent; the case waits for a new draft.
        self.draft, self.checks, self.tables_only, self.failed_attempts = None, [], False, 0
        self.approved_draft = None
        return "reopen", target, {"reason": reason}, ()

    def _record_opinion(self, target, *, stance: str, note: str):
        if stance not in OPINION_STANCES:
            raise Rejected(f"stance must be one of {list(OPINION_STANCES)}, not {stance!r}")
        if stance != AGREE and not note.strip():
            raise Rejected("an opinion that does not agree needs a note")
        # The note is logged as it comes, so it must arrive masked, as a question does.
        unmasked = next(c for c in check_answer(note, self.result) if c.rule_id == "O06")
        if not unmasked.passed:
            raise Rejected(f"the note holds {unmasked.detail}; mask it before recording")
        return "record_opinion", target, {"stance": stance, "note": note.strip()}, ()

    def _run_scenario(self, target, *, rule: str, **assumptions: Any):
        number = len(self.scenarios) + 1
        try:
            scenario = run_scenario(self.result, number, rule, **assumptions)
        except ScenarioRefused as e:
            raise Rejected(f"scenario refused: {e}") from e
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
    ):
        """scenarios: the numbers of the what-ifs run for this question, logged just before it.
        thread: the RM's chat the question belongs to, 1 for the first; an existing one, or the next
        number to start a new chat. context: passages the RM selected on the case page for the
        question, each {"text", "evidence_ids"}. An ask logged before chats existed has neither.
        rules: the answer rules to run, as replay passes those the entry was logged with; None runs
        them all."""
        missing = {"name", "parameters", "prompt_version"} - model.keys()
        if missing:
            raise Rejected(f"model record lacks {sorted(missing)}")
        if not question.strip():
            raise Rejected("a question needs text")
        unknown = [n for n in scenarios if not 1 <= n <= len(self.scenarios)]
        if unknown:
            raise Rejected(f"no scenarios {unknown} in this case")
        if thread is not None and not 1 <= thread <= self.next_thread:
            raise Rejected(f"no chat {thread} in this case; the next new chat is {self.next_thread}")
        # The question and the selected passages are logged as they come, so they must arrive masked.
        ledgers = [self.result.ledger, *(s.ledger for s in self.scenarios)]
        for text, what in [(question, "question"), *((q["text"], "selected passage") for q in context or ())]:
            unmasked = check_answer(text, self.result, rules=["O06"])[0]
            if not unmasked.passed:
                raise Rejected(f"the {what} holds {unmasked.detail}; mask it before asking")
        strays = [i for q in context or () for i in q["evidence_ids"] if not any(i in ledger for ledger in ledgers)]
        if strays:
            raise Rejected(f"no evidence {strays} in this case")
        # The answer is logged whole for the audit; the RM reads it only when every check passed.
        # Its figures may come from the case's ledger or from any of the RM's scenarios.
        checks = check_answer(answer, self.result, ledgers[1:], rules)
        detail = {
            "question": question,
            "answer": answer,
            "model": model,
            "scenarios": list(scenarios),
            **({} if thread is None else {"thread": thread}),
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
