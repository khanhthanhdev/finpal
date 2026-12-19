"""The case state machine: the only path to the customer is checks passed, then an RM approval."""

import json
from dataclasses import asdict, replace
from datetime import UTC, datetime

import pytest
from engine import DataStore, evaluate_case
from engine.workflow import (
    APPROVED,
    CLOSED,
    COMPUTED,
    CONSENTED,
    CREATED,
    IN_REVIEW,
    SENT,
    TEMPLATE_WRITER,
    AdvisoryCase,
    LogEntry,
    Rejected,
)
from test_output_check import SME1091_DRAFT

MODEL = {"name": "example-model", "parameters": {"temperature": 0}, "prompt_version": "test"}
TEMPLATE = {"name": TEMPLATE_WRITER, "parameters": {}, "prompt_version": "test"}
BAD_DRAFT = replace(SME1091_DRAFT, text=SME1091_DRAFT.text + " Khoản vay đã được duyệt.")


@pytest.fixture(scope="module")
def store():
    s = DataStore()
    yield s
    s.close()


@pytest.fixture(scope="module")
def sme1091(store):
    return evaluate_case(store, "SME1091")


def computed_case(result) -> AdvisoryCase:
    case = AdvisoryCase("SME1091", clock=lambda: datetime(2026, 12, 10, tzinfo=UTC))
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True)
    case.fire("run_engine", "engine", "system", result=result)
    return case


def submit(case, draft):
    case.fire("submit_draft", "agent", "agent", draft=draft, model=MODEL)
    return case.fire("run_checks", "engine", "system")


def test_approved_advice_reaches_the_customer_only_once_the_rm_sends_it(sme1091):
    case = computed_case(sme1091)
    assert submit(case, SME1091_DRAFT) == IN_REVIEW
    with pytest.raises(Rejected, match="not allowed in state cho_duyet"):
        case.fire("send", "rm-01", "rm")
    assert case.fire("approve", "rm-01", "rm") == APPROVED
    # Approved is not sent: the customer reads nothing yet, and only the RM sends.
    with pytest.raises(Rejected, match="sent advice only"):
        case.customer_view()
    for role in ("tham_dinh", "khach_hang", "agent", "system"):
        with pytest.raises(Rejected, match="needs role rm"):
            case.fire("send", "someone", role)
    assert case.fire("send", "rm-01", "rm") == SENT
    view = case.customer_view()
    assert "116.097.452" in view["advice"] and "{{" not in view["advice"]
    assert view["product"] == "P-VPB-FACT" and "không phải quyết định cấp tín dụng" in view["notice"]
    assert view["version"] == 1 and case.log[-1].detail == {"version": 1}
    assert [(e.event, e.to_state) for e in case.log if e.accepted] == [
        ("record_consent", CONSENTED),
        ("run_engine", COMPUTED),
        ("submit_draft", "da_soan"),
        ("check_passed", IN_REVIEW),
        ("approve", APPROVED),
        ("send", SENT),
    ]
    assert case.log[2].detail["model"] == MODEL and case.log[2].detail["text"] == SME1091_DRAFT.text


def test_customer_sees_nothing_before_approval(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    with pytest.raises(Rejected):
        case.customer_view()


@pytest.mark.parametrize(
    "event, role, payload",
    [
        ("approve", "agent", {}),  # wrong role
        ("approve", "system", {}),
        ("check_passed", "system", {}),  # internal outcome of run_checks, never fired directly
        ("record_consent", "rm", {"cic": True, "customer_data": True}),  # not allowed in this state
    ],
)
def test_events_outside_the_table_are_rejected_and_logged(sme1091, event, role, payload):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    with pytest.raises(Rejected):
        case.fire(event, "someone", role, **payload)
    assert case.state == IN_REVIEW
    assert (case.log[-1].event, case.log[-1].accepted) == (event, False)


def test_nothing_is_read_without_consent(sme1091):
    case = AdvisoryCase("SME1091")
    with pytest.raises(Rejected):
        case.fire("record_consent", "rm-01", "rm", cic=False, customer_data=True)
    with pytest.raises(Rejected):
        case.fire("run_engine", "engine", "system", result=sme1091)
    assert case.state == CREATED and case.result is None


def test_engine_result_of_another_customer_is_rejected(store):
    case = AdvisoryCase("SME1091")
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True)
    with pytest.raises(Rejected):
        case.fire("run_engine", "engine", "system", result=evaluate_case(store, "SME0009"))
    assert case.state == CONSENTED


def test_draft_needs_its_model_record(sme1091):
    case = computed_case(sme1091)
    with pytest.raises(Rejected):
        case.fire("submit_draft", "agent", "agent", draft=SME1091_DRAFT, model={"name": "x"})


def submit_template(case, draft):
    case.fire("submit_draft", "template-writer", "agent", draft=draft, model=TEMPLATE)
    return case.fire("run_checks", "engine", "system")


def test_two_failed_drafts_hand_over_to_the_template(sme1091):
    case = computed_case(sme1091)
    with pytest.raises(Rejected, match="template drafts only after"):
        submit_template(case, SME1091_DRAFT)
    assert submit(case, BAD_DRAFT) == COMPUTED
    assert case.log[-1].detail["failed"] == ["O04"]
    assert submit(case, BAD_DRAFT) == COMPUTED
    # The model has used its drafts.
    with pytest.raises(Rejected, match="only the template"):
        submit(case, SME1091_DRAFT)
    assert submit_template(case, SME1091_DRAFT) == IN_REVIEW
    assert not case.tables_only and case.draft == SME1091_DRAFT
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    assert "116.097.452" in case.customer_view()["advice"]


def test_a_failed_template_leaves_the_engine_tables(sme1091):
    case = computed_case(sme1091)
    submit(case, BAD_DRAFT)
    submit(case, BAD_DRAFT)
    assert submit_template(case, BAD_DRAFT) == IN_REVIEW
    assert case.tables_only and case.draft is None
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    assert case.customer_view()["advice"] is None


def test_rm_edit_must_pass_the_same_checks(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    with pytest.raises(Rejected, match="O04"):
        case.fire("approve", "rm-01", "rm", draft=BAD_DRAFT)
    assert case.state == IN_REVIEW
    case.fire("approve", "rm-01", "rm", draft=replace(SME1091_DRAFT, text=SME1091_DRAFT.text + " Đã sửa."))
    assert case.log[-1].detail["edited_by_rm"] is True


def test_return_needs_a_comment_and_resets_the_draft(sme1091):
    case = computed_case(sme1091)
    submit(case, BAD_DRAFT)
    submit(case, BAD_DRAFT)
    submit_template(case, BAD_DRAFT)
    with pytest.raises(Rejected):
        case.fire("return", "rm-01", "rm", comment=" ")
    assert case.fire("return", "rm-01", "rm", comment="Nêu rõ rủi ro khách hàng trả chậm.") == COMPUTED
    assert (case.draft, case.tables_only, case.failed_attempts) == (None, False, 0)
    assert submit(case, SME1091_DRAFT) == IN_REVIEW


def stored(log):
    """The log as a database returns it: JSON, so tuples come back as lists."""
    return [LogEntry(**json.loads(json.dumps(asdict(e), default=str))) for e in log]


def test_replaying_the_stored_log_rebuilds_the_case(sme1091):
    case = computed_case(sme1091)
    submit(case, BAD_DRAFT)
    submit(case, BAD_DRAFT)
    submit_template(case, BAD_DRAFT)  # falls back to tables
    with pytest.raises(Rejected):
        case.fire("approve", "td-01", "tham_dinh")
    case.fire("return", "rm-01", "rm", comment="Nêu rõ rủi ro khách hàng trả chậm.")
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm", draft=replace(SME1091_DRAFT, text=SME1091_DRAFT.text + " Đã sửa."))
    # A log that ends at the approval, as every log did before send existed, rebuilds as approved.
    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == APPROVED and rebuilt.version == 0
    case.fire("send", "rm-01", "rm")

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    assert rebuilt.customer_view() == case.customer_view()


def test_replay_refuses_a_log_it_cannot_reproduce(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    log = stored(case.log)
    # The stored check says it failed, but the same draft passes today.
    log[3] = replace(log[3], event="check_failed", to_state=COMPUTED)
    with pytest.raises(ValueError, match="did not reproduce"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)
    log = stored(case.log)
    log[1] = replace(log[1], detail={**log[1].detail, "rule_set_version": "0.0.9"})
    with pytest.raises(ValueError, match="rule set 0.0.9"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_only_the_rm_reopens_a_sent_approved_or_closed_case_and_the_replay_keeps_it(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    with pytest.raises(Rejected):
        case.fire("reopen", "td-01", "tham_dinh", reason="Khách hàng có hóa đơn mới.")
    with pytest.raises(Rejected):
        case.fire("reopen", "rm-01", "rm", reason=" ")
    assert case.fire("reopen", "rm-01", "rm", reason="Khách hàng có hóa đơn mới.") == COMPUTED
    # The customer no longer reads the advice the RM took back.
    with pytest.raises(Rejected):
        case.customer_view()
    assert (case.draft, case.approved_draft, case.checks) == (None, None, [])

    submit(case, SME1091_DRAFT)
    case.fire("close", "rm-01", "rm", reason="Khách hàng rút yêu cầu.")
    case.fire("reopen", "rm-01", "rm", reason="Khách hàng quay lại.")
    assert submit(case, SME1091_DRAFT) == IN_REVIEW
    case.fire("approve", "rm-01", "rm")
    # The RM may take approved advice back before sending it.
    assert case.fire("reopen", "rm-01", "rm", reason="Sửa lại trước khi gửi.") == COMPUTED
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    # The second sending is version 2, whatever happened to the case in between.
    assert case.customer_view()["version"] == 2

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    assert rebuilt.customer_view()["version"] == 2
    assert [e.from_state for e in rebuilt.log if e.event == "reopen" and e.accepted] == [SENT, CLOSED, APPROVED]


def test_closed_case_never_reaches_the_customer(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("close", "rm-01", "rm", reason="Khách hàng tự thu xếp vốn chủ.")
    assert case.state == CLOSED
    with pytest.raises(Rejected):
        case.fire("approve", "rm-01", "rm")
    with pytest.raises(Rejected):
        case.customer_view()


ASSISTANT = {"name": "example-assistant", "parameters": {"temperature": 0}, "prompt_version": "assistant-test"}


def test_the_rm_asks_without_moving_the_case_and_the_replay_rechecks_the_logged_answer(sme1091):
    case = computed_case(sme1091)
    need = "{{" + sme1091.cash.evidence["C04"] + ".need}}"
    good, bad = f"Nhu cầu vốn là {need} đồng.", "Khoản vay đã được duyệt."
    assert case.fire("ask", "rm-01", "rm", question="Vì sao cần vay?", answer=good, model=ASSISTANT) == COMPUTED
    submit(case, SME1091_DRAFT)
    assert case.fire("ask", "rm-01", "rm", question="Đã duyệt chưa?", answer=bad, model=ASSISTANT) == IN_REVIEW
    asked = [e for e in case.log if e.event == "ask"]
    assert asked[0].detail["passed"] and asked[0].evidence_ids == (sme1091.cash.evidence["C04"],)
    assert not asked[1].detail["passed"]
    assert [c["rule_id"] for c in asked[1].detail["checks"] if not c["passed"]] == ["O04"]
    # The draft and its checks are untouched by a question.
    assert case.draft == SME1091_DRAFT and all(c.passed for c in case.checks)
    for role in ("tham_dinh", "khach_hang", "agent"):
        with pytest.raises(Rejected, match="needs role rm"):
            case.fire("ask", "someone", role, question="?", answer=good, model=ASSISTANT)
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="business name"):
        case.fire("ask", "rm-01", "rm", question=f"{name} cần bao nhiêu?", answer=good, model=ASSISTANT)
    case.fire("approve", "rm-01", "rm")
    case.fire("ask", "rm-01", "rm", question="Tóm tắt lại?", answer=good, model=ASSISTANT)
    case.fire("send", "rm-01", "rm")
    assert case.fire("ask", "rm-01", "rm", question="Khách đã nhận gì?", answer=good, model=ASSISTANT) == SENT

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    # A logged answer whose checks would come out differently today does not replay.
    log = stored(case.log)
    i = next(n for n, e in enumerate(log) if e.event == "ask" and e.accepted)
    log[i] = replace(log[i], detail={**log[i].detail, "answer": bad})
    with pytest.raises(ValueError, match="did not reproduce"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_a_scenario_is_logged_before_its_ask_and_the_replay_recomputes_it(sme1091):
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    assert case.fire("run_scenario", "rm-01", "rm", rule="N01", extension_days=60) == IN_REVIEW
    answer = (
        "Nếu được gia hạn {{EV-SME1091-S1-N01.extension_days}} ngày, nhu cầu vốn đi từ "
        "{{EV-SME1091-C04.need}} còn {{EV-SME1091-S1-N01.need_after}} đồng."
    )
    case.fire("ask", "rm-01", "rm", question="Nếu gia hạn?", answer=answer, model=ASSISTANT, scenarios=[1])
    run, asked = case.log[-2], case.log[-1]
    assert run.event == "run_scenario" and run.evidence_ids == ("EV-SME1091-S1-N01",)
    assert run.detail["assumptions"] == {"extension_days": 60, "share_pct": "100"}
    assert asked.detail["passed"] and asked.detail["scenarios"] == [1]
    assert asked.evidence_ids == ("EV-SME1091-S1-N01", "EV-SME1091-C04")
    # The draft, its checks and what the customer reads are untouched.
    assert case.draft == SME1091_DRAFT and all(c.passed for c in case.checks)
    for role in ("tham_dinh", "khach_hang", "agent"):
        with pytest.raises(Rejected, match="needs role rm"):
            case.fire("run_scenario", "someone", role, rule="N01", extension_days=60)
    with pytest.raises(Rejected, match="between 1 and 90"):
        case.fire("run_scenario", "rm-01", "rm", rule="N01", extension_days=120)
    with pytest.raises(Rejected, match="no scenarios"):
        case.fire("ask", "rm-01", "rm", question="?", answer=answer, model=ASSISTANT, scenarios=[2])
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    assert case.fire("run_scenario", "rm-01", "rm", rule="N01", extension_days=30) == SENT
    assert "S1" not in json.dumps(case.customer_view()) and "S2" not in json.dumps(case.customer_view())

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.scenarios[0].evidence == "EV-SME1091-S1-N01"
    # A stored scenario output the engine no longer computes does not replay.
    log = stored(case.log)
    i = next(n for n, e in enumerate(log) if e.event == "run_scenario" and e.accepted)
    log[i] = replace(log[i], detail={**log[i].detail, "output": {**log[i].detail["output"], "need_after": 1}})
    with pytest.raises(ValueError, match="did not reproduce"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)
    # Without its run_scenario entry, the ask names a scenario the case does not hold.
    log = [e for e in stored(case.log) if e.event != "run_scenario"]
    with pytest.raises(Rejected, match="no scenarios"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_asks_keep_their_chat_and_passages_and_an_older_ask_replays_under_its_own_rules(sme1091):
    case = computed_case(sme1091)
    c04 = sme1091.cash.evidence["C04"]
    good = "Nhu cầu vốn là {{" + c04 + ".need}} đồng."
    passage = {"text": "Nhu cầu vốn 3.300.000.000 ₫", "evidence_ids": [c04]}

    def ask(question="Đoạn này là gì?", answer=good, **kw):
        return case.fire("ask", "rm-01", "rm", question=question, answer=answer, model=ASSISTANT, **kw)

    # An ask logged before chats: no chat number, no passages, and the four answer rules of then.
    # Its answer cites D02, which never ran here: O09 would withhold it today, but not on replay.
    ask(answer=good + " Hồ sơ không rơi vào D02.", rules=["O01", "O04", "O06", "O08"])
    old = case.log[-1].detail
    assert "thread" not in old and "context" not in old and old["passed"] and len(old["checks"]) == 4
    assert case.next_thread == 2  # it counts as chat 1
    ask(thread=1, context=[passage])
    with pytest.raises(Rejected, match="no chat 4"):
        ask(thread=4)
    ask(thread=2, context=[])
    ask(thread=1)
    asks = [e.detail for e in case.log if e.event == "ask" and e.accepted]
    assert [d.get("thread") for d in asks] == [None, 1, 2, 1] and case.next_thread == 3
    assert asks[1]["context"] == [passage] and asks[1]["passed"] and len(asks[1]["checks"]) == 6
    with pytest.raises(Rejected, match="no evidence"):
        ask(thread=1, context=[{"text": "x", "evidence_ids": ["EV-SME1091-C09"]}])
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="selected passage holds business name"):
        ask(thread=1, context=[{"text": f"{name} thiếu vốn", "evidence_ids": []}])

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.next_thread == 3


def test_the_appraiser_records_an_opinion_only_while_the_draft_waits_for_the_rm(sme1091):
    case = computed_case(sme1091)
    with pytest.raises(Rejected, match="not allowed in state da_tinh"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="")
    submit(case, SME1091_DRAFT)
    assert case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="") == IN_REVIEW
    for role in ("rm", "khach_hang", "agent"):
        with pytest.raises(Rejected, match="needs role tham_dinh"):
            case.fire("record_opinion", "someone", role, stance="dong_y", note="")
    with pytest.raises(Rejected, match="needs a note"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=" ")
    with pytest.raises(Rejected, match="stance must be"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="duyet", note="x")
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="business name"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=f"{name} trả chậm.")
    case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=" Cần xác minh hóa đơn tuần 6. ")
    assert case.log[-1].detail == {"stance": "luu_y", "note": "Cần xác minh hóa đơn tuần 6."}
    # An opinion changes nothing the RM approves or the customer reads.
    assert case.draft == SME1091_DRAFT and all(c.passed for c in case.checks)
    case.fire("approve", "rm-01", "rm")
    with pytest.raises(Rejected, match="not allowed in state da_duyet"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="")
    case.fire("send", "rm-01", "rm")
    assert "xác minh" not in json.dumps(case.customer_view(), ensure_ascii=False)

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    # A stored opinion the guard would refuse today does not replay.
    log = stored(case.log)
    i = next(n for n, e in enumerate(log) if e.event == "record_opinion" and e.accepted)
    log[i] = replace(log[i], detail={"stance": "khong_dong_y", "note": ""})
    with pytest.raises(Rejected, match="needs a note"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_no_question_is_asked_before_the_engine_ran_or_after_closing(sme1091):
    case = AdvisoryCase("SME1091")
    with pytest.raises(Rejected, match="not allowed"):
        case.fire("ask", "rm-01", "rm", question="?", answer="", model=ASSISTANT)
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("close", "rm-01", "rm", reason="Khách hàng rút yêu cầu.")
    with pytest.raises(Rejected, match="not allowed"):
        case.fire("ask", "rm-01", "rm", question="?", answer="", model=ASSISTANT)
