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
    TRANSITIONS,
    WITHDRAWN,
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
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="giay")
    case.fire("run_engine", "engine", "system", result=result)
    return case


def submit(case, draft):
    case.fire("submit_draft", "agent", "agent", draft=draft, model=MODEL)
    return case.fire("run_checks", "engine", "system")


def test_approved_advice_reaches_the_customer_only_once_the_rm_sends_it(sme1091):
    case = computed_case(sme1091)
    assert submit(case, SME1091_DRAFT) == IN_REVIEW
    with pytest.raises(Rejected, match="trạng thái “Bản tư vấn chờ duyệt”"):
        case.fire("send", "rm-01", "rm")
    assert case.fire("approve", "rm-01", "rm") == APPROVED
    # Approved is not sent: the customer reads nothing yet, and only the RM sends.
    with pytest.raises(Rejected, match="chỉ xem bản tư vấn đã gửi"):
        case.customer_view()
    for role in ("tham_dinh", "khach_hang", "agent", "system"):
        with pytest.raises(Rejected, match="cần vai trò Quản lý quan hệ khách hàng"):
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
        ("record_consent", "rm", {"cic": True, "customer_data": True, "channel": "giay"}),  # not allowed in this state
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
        case.fire("record_consent", "rm-01", "rm", cic=False, customer_data=True, channel="giay")
    with pytest.raises(Rejected):
        case.fire("run_engine", "engine", "system", result=sme1091)
    assert case.state == CREATED and case.result is None


def test_engine_result_of_another_customer_is_rejected(store):
    case = AdvisoryCase("SME1091")
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="giay")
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
    with pytest.raises(Rejected, match="Văn bản mẫu chỉ được dùng sau"):
        submit_template(case, SME1091_DRAFT)
    assert submit(case, BAD_DRAFT) == COMPUTED
    assert case.log[-1].detail["failed"] == ["O04"]
    assert submit(case, BAD_DRAFT) == COMPUTED
    # The model has used its drafts.
    with pytest.raises(Rejected, match="chỉ văn bản mẫu được soạn"):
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
        with pytest.raises(Rejected, match="cần vai trò Quản lý quan hệ khách hàng"):
            case.fire("ask", "someone", role, question="?", answer=good, model=ASSISTANT)
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="tên doanh nghiệp"):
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
        with pytest.raises(Rejected, match="cần vai trò Quản lý quan hệ khách hàng"):
            case.fire("run_scenario", "someone", role, rule="N01", extension_days=60)
    with pytest.raises(Rejected, match="từ 1 đến 90"):
        case.fire("run_scenario", "rm-01", "rm", rule="N01", extension_days=120)
    with pytest.raises(Rejected, match="không có kịch bản"):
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
    with pytest.raises(Rejected, match="không có kịch bản"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_a_draft_checked_under_the_first_edition_still_opens_and_can_be_approved(sme1091):
    # Sent before the checks asked for the loan's risks: its log names no edition.
    old = replace(SME1091_DRAFT, text=SME1091_DRAFT.text.replace(" Rủi ro: hóa đơn về chậm thì chi phí tăng.", ""))
    case = computed_case(sme1091)
    case.fire("submit_draft", "agent", "agent", draft=old, model=MODEL)
    assert case.fire("run_checks", "engine", "system", edition=1) == IN_REVIEW
    assert "edition" not in case.log[-1].detail

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and not rebuilt.stale_advice
    assert rebuilt.fire("approve", "rm-01", "rm") == APPROVED
    rebuilt.fire("send", "rm-01", "rm")
    again = AdvisoryCase.replay("SME1091", stored(rebuilt.log), lambda: sme1091)
    assert again.state == SENT and not again.stale_advice
    # A new draft of the same case is held to today's checks.
    again.fire("reopen", "rm-01", "rm", reason="Khách đổi đơn hàng")
    assert submit(again, old) == COMPUTED and again.log[-1].detail["failed"] == ["O03"]
    assert submit(again, SME1091_DRAFT) == IN_REVIEW and again.log[-1].detail["edition"] == 3
    final = AdvisoryCase.replay("SME1091", stored(again.log), lambda: sme1091)
    assert stored(final.log) == stored(again.log)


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
    with pytest.raises(Rejected, match="không có cuộc trao đổi 4"):
        ask(thread=4)
    ask(thread=2, context=[])
    ask(thread=1)
    asks = [e.detail for e in case.log if e.event == "ask" and e.accepted]
    assert [d.get("thread") for d in asks] == [None, 1, 2, 1] and case.next_thread == 3
    assert asks[1]["context"] == [passage] and asks[1]["passed"] and len(asks[1]["checks"]) == 6
    with pytest.raises(Rejected, match="không có căn cứ EV-SME1091-C09"):
        ask(thread=1, context=[{"text": "x", "evidence_ids": ["EV-SME1091-C09"]}])
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="Đoạn được chọn còn chứa tên doanh nghiệp"):
        ask(thread=1, context=[{"text": f"{name} thiếu vốn", "evidence_ids": []}])

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.next_thread == 3


def test_the_appraiser_records_an_opinion_only_while_the_draft_waits_for_the_rm(sme1091):
    case = computed_case(sme1091)
    with pytest.raises(Rejected, match="trạng thái “Đã lập dự báo dòng tiền”"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="")
    submit(case, SME1091_DRAFT)
    assert case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="") == IN_REVIEW
    for role in ("rm", "khach_hang", "agent"):
        with pytest.raises(Rejected, match="cần vai trò Thẩm định"):
            case.fire("record_opinion", "someone", role, stance="dong_y", note="")
    with pytest.raises(Rejected, match="cần ghi chú"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=" ")
    with pytest.raises(Rejected, match="Ý kiến phải là một trong"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="duyet", note="x")
    name = sme1091.data.case["ten_doanh_nghiep"]
    with pytest.raises(Rejected, match="tên doanh nghiệp"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=f"{name} trả chậm.")
    case.fire("record_opinion", "td-01", "tham_dinh", stance="luu_y", note=" Cần xác minh hóa đơn tuần 6. ")
    assert case.log[-1].detail == {"stance": "luu_y", "note": "Cần xác minh hóa đơn tuần 6."}
    # An opinion changes nothing the RM approves or the customer reads.
    assert case.draft == SME1091_DRAFT and all(c.passed for c in case.checks)
    case.fire("approve", "rm-01", "rm")
    with pytest.raises(Rejected, match="trạng thái “Bản tư vấn chờ gửi”"):
        case.fire("record_opinion", "td-01", "tham_dinh", stance="dong_y", note="")
    case.fire("send", "rm-01", "rm")
    assert "xác minh" not in json.dumps(case.customer_view(), ensure_ascii=False)

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    # A stored opinion the guard would refuse today does not replay.
    log = stored(case.log)
    i = next(n for n, e in enumerate(log) if e.event == "record_opinion" and e.accepted)
    log[i] = replace(log[i], detail={"stance": "khong_dong_y", "note": ""})
    with pytest.raises(Rejected, match="cần ghi chú"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def test_no_question_is_asked_before_the_engine_ran_or_after_closing(sme1091):
    case = AdvisoryCase("SME1091")
    with pytest.raises(Rejected, match="Không thể thực hiện"):
        case.fire("ask", "rm-01", "rm", question="?", answer="", model=ASSISTANT)
    case = computed_case(sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("close", "rm-01", "rm", reason="Khách hàng rút yêu cầu.")
    with pytest.raises(Rejected, match="Không thể thực hiện"):
        case.fire("ask", "rm-01", "rm", question="?", answer="", model=ASSISTANT)


def sent_case(result) -> AdvisoryCase:
    case = computed_case(result)
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    return case


def test_the_customer_consents_on_their_own_the_rm_names_the_channel_and_withdrawing_stops_the_case(sme1091):
    case = AdvisoryCase("SME1091")
    with pytest.raises(Rejected, match="phải nêu kênh"):
        case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="email")
    with pytest.raises(Rejected, match="cần vai trò Khách hàng"):
        case.fire("give_consent", "rm-01", "rm", cic=True, customer_data=True)
    assert case.fire("give_consent", "kh-sme1091", "khach_hang", cic=True, customer_data=True) == CONSENTED
    assert case.log[-1].detail == {"cic": True, "customer_data": True, "tax_invoice": False}
    case.fire("run_engine", "engine", "system", result=sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    assert case.tasks("khach_hang")[0] == {"kind": "dong_y", "item": None, "status": "xong", "due": None}
    # Only the customer withdraws; the case stops, the customer stops seeing the advice, the log stays.
    with pytest.raises(Rejected, match="cần vai trò Khách hàng"):
        case.fire("withdraw_consent", "rm-01", "rm", reason="")
    logged = len(case.log)
    assert case.fire("withdraw_consent", "kh-sme1091", "khach_hang", reason="Không muốn chia sẻ dữ liệu") == WITHDRAWN
    assert case.result is None and case.approved_draft is None and len(case.log) == logged + 1
    with pytest.raises(Rejected):
        case.customer_view()
    assert case.tasks("rm") == [{"kind": "thu_hoi", "item": None, "status": "can_lam", "due": None}]
    assert case.tasks("khach_hang") == [{"kind": "dong_y", "item": None, "status": "can_lam", "due": None}]
    for event in ("mark_document", "record_eta", "ask", "reopen"):
        assert (WITHDRAWN, event) not in TRANSITIONS
    # Consent given again, here on paper through the RM, runs the engine again from the start.
    assert case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="giay", tax_invoice=True)
    given = {"cic": True, "customer_data": True, "tax_invoice": True, "channel": "giay"}
    assert case.log[-1].detail == given | {"facts_expired": True}
    assert case.fire("run_engine", "engine", "system", result=sme1091) == COMPUTED

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == COMPUTED and stored(rebuilt.log) == stored(case.log)


def test_documents_are_promised_marked_asked_for_and_verified_without_uploads(sme1091):
    case = computed_case(sme1091)
    status = lambda code: next(d for d in case.documents() if d["code"] == code)["status"]
    # The chosen offer's P09 documents come first, then the rest of the credit file.
    p09 = [d["code"] for d in sme1091.decision.chosen.documents]
    assert [d["code"] for d in case.checklist()][: len(p09)] == p09
    assert status("dk_kd") == "thieu" and status("bctc") == "co_san" and status("hoa_don_ban_hang") == "chua_kiem"
    with pytest.raises(Rejected, match="cần ngày sẽ nộp"):
        case.fire("mark_document", "kh-sme1091", "khach_hang", code="dk_kd", status="hen_nop")
    with pytest.raises(Rejected, match="trước ngày chốt dữ liệu"):
        case.fire("mark_document", "kh-sme1091", "khach_hang", code="dk_kd", status="hen_nop", due="2026-12-02")
    with pytest.raises(Rejected, match="không có trong danh sách giấy tờ"):
        case.fire("mark_document", "kh-sme1091", "khach_hang", code="ho_so_tsbd", status="da_co")
    with pytest.raises(Rejected, match="cần vai trò Khách hàng"):
        case.fire("mark_document", "rm-01", "rm", code="dk_kd", status="da_co")
    case.fire("mark_document", "kh-sme1091", "khach_hang", code="dk_kd", status="hen_nop", due="2026-12-08")
    assert status("dk_kd") == "hen_nop"
    case.fire("mark_document", "kh-sme1091", "khach_hang", code="dk_kd", status="da_co", note="Bản sao công chứng")
    assert status("dk_kd") == "cho_xac_minh"
    assert {"kind": "xac_minh", "item": "dk_kd", "status": "can_lam", "due": None} in case.tasks("rm")
    # Found wanting, the document goes back to the customer; every submission stays in its history.
    with pytest.raises(Rejected, match="cần ghi chú"):
        case.fire("record_verification", "rm-01", "rm", item="dk_kd", result="khong_dat")
    case.fire("record_verification", "rm-01", "rm", item="dk_kd", result="khong_dat", note="Hết hạn")
    assert status("dk_kd") == "can_bo_sung"
    case.fire("mark_document", "kh-sme1091", "khach_hang", code="dk_kd", status="da_co")
    case.fire("record_verification", "rm-01", "rm", item="dk_kd", result="dat")
    assert status("dk_kd") == "da_xac_minh"
    dk_kd = next(d for d in case.documents() if d["code"] == "dk_kd")
    assert [e.event for e in dk_kd["history"]] == ["mark_document"] * 2 + ["record_verification", "mark_document"] + [
        "record_verification"
    ]
    case.fire("request_documents", "rm-01", "rm", codes=["sao_ke", "to_khai_thue"], note="Bản 12 tháng")
    assert status("sao_ke") == "can_bo_sung"
    with pytest.raises(Rejected, match="Danh sách giấy tờ của hồ sơ không có"):
        case.fire("request_documents", "rm-01", "rm", codes=["ho_so_tsbd"])
    # The customer's list: consent done, dk_kd done, the rest to do, and the advice not sent yet.
    tasks = case.tasks("khach_hang")
    assert tasks[0]["status"] == "xong" and tasks[-1] == {
        "kind": "nhan_khuyen_nghi",
        "item": None,
        "status": "cho",
        "due": None,
    }
    assert case.progress() == {"done": sum(t["status"] == "xong" for t in tasks), "total": len(tasks)}
    assert case.progress()["done"] == 2

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.documents() == case.documents()


@pytest.mark.parametrize(
    ("sme_id", "days", "bill", "supplier", "amount", "due"),
    [
        # Data date 03/12, payment 19/12; one open bill falls due that day.
        ("SME1091", 16, "AP-SME1091-0036", "NCC-SME1091-01", 4_797_033_000, 1),
        # Two open bills due 21/12 (209,621,000 and 1,027,766,000): the larger, though it sorts second.
        ("SME0014", 18, "AP-SME0014-0036", "NCC-SME0014-01", 1_027_766_000, 2),
        # No critical payment date: no obligation to name.
        ("SME0007", None, None, None, None, 0),
    ],
)
def test_h01_counts_the_days_to_the_deadline_and_names_the_critical_bill(
    store, sme_id, days, bill, supplier, amount, due
):
    r = evaluate_case(store, sme_id)
    out = r.ledger[f"EV-{sme_id}-H01"].output
    got = (out["critical_bill"], out["critical_bill_supplier"], out["critical_bill_amount"])
    assert got == (bill, supplier, amount) and out["bills_due_on_critical_date"] == due
    if days is not None:
        assert out["days_to_deadline"] == days


def test_h01_compares_the_response_eta_with_the_latest_response_that_still_pays_on_time(sme1091):
    case = computed_case(sme1091)
    # SME1091 pays on 19/12, can bridge 7 days alone and its offer disburses in 4: answer by 22/12.
    h01 = case.output("H01")
    assert (h01["deadline"], h01["latest_response"], h01["timing"]) == ("2026-12-19", "2026-12-22", "chua_xac_dinh")
    assert h01["processing_deadline"] == "2026-12-22" and h01["funds_eta"] == "2026-12-07"
    assert {"kind": "nhap_eta", "item": None, "status": "can_lam", "due": None} in case.tasks("rm")
    with pytest.raises(Rejected, match="cần ghi chú"):
        case.fire("record_eta", "rm-01", "rm")
    case.fire("record_eta", "rm-01", "rm", next_update="2026-12-05", note="Đầu mối chưa nhận hồ sơ")
    assert case.output("H01")["timing"] == "chua_xac_dinh" and case.output("H01")["next_update"] == "2026-12-05"
    case.fire("record_eta", "rm-01", "rm", response_eta="2026-12-22")  # on the last day: still in time
    assert case.output("H01")["timing"] == "xac_minh_truoc"
    assert case.output("H01")["funds_after_response"] == "2026-12-26"
    assert not any(t["kind"] == "nhap_eta" for t in case.tasks("rm"))
    case.fire("record_eta", "rm-01", "rm", response_eta="2026-12-23")  # one day later: prepare a fallback
    assert case.output("H01")["timing"] == "du_phong_song_song"
    assert case.current("H01")[1] == "EV-SME1091-F3-H01" and case.log[-1].evidence_ids == ("EV-SME1091-F3-H01",)
    # Each rerun keeps the conclusion before it; the engine's own H01 stays in its ledger.
    chain = [(r["previous_evidence_id"], r["before"], r["after"]) for r in case.rereviews()]
    assert chain == [
        (sme1091.eta, "chua_xac_dinh", "chua_xac_dinh"),
        ("EV-SME1091-F1-H01", "chua_xac_dinh", "xac_minh_truoc"),
        ("EV-SME1091-F2-H01", "xac_minh_truoc", "du_phong_song_song"),
    ]
    assert sme1091.ledger[sme1091.eta].output["timing"] == "chua_xac_dinh"
    with pytest.raises(Rejected, match="cần vai trò Quản lý quan hệ khách hàng"):
        case.fire("record_eta", "td-01", "tham_dinh", response_eta="2026-12-10")

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.output("H01") == case.output("H01")
    log = stored(case.log)
    i = max(n for n, e in enumerate(log) if e.event == "record_eta" and e.accepted)
    log[i] = replace(log[i], detail={**log[i].detail, "output": {**log[i].detail["output"], "timing": "x"}})
    with pytest.raises(ValueError, match="did not reproduce"):
        AdvisoryCase.replay("SME1091", log, lambda: sme1091)


def verify_all(case, result):
    for code in result.ledger[result.handoff].output["missing_documents"]:
        case.fire("record_verification", "rm-01", "rm", item=code, result="dat")


def test_the_handoff_needs_all_three_h02_conditions_and_a_later_change_sends_it_back_for_review(sme1091):
    case = computed_case(sme1091)
    assert case.level == 2 and not case.output("H02")["ready"]
    verify_all(case, sme1091)
    # Documents verified, repayment source not yet: still level 2, and the handoff is refused.
    assert case.output("H02") | {"missing_documents": []} == case.output("H02")
    assert (case.output("H02")["chung_tu"], case.output("H02")["nguon_tra_no"], case.level) == (True, False, 2)
    case.fire("record_verification", "rm-01", "rm", item="nguon_tra_no", result="dat")
    assert case.level == 3
    # Ready, but the customer has no advice yet: the handoff waits for the sending (DQ-03).
    assert (COMPUTED, "hand_off") not in TRANSITIONS
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    assert {"kind": "ban_giao", "item": None, "status": "can_lam", "due": None} in case.tasks("rm")
    case.fire("hand_off", "rm-01", "rm")
    handed = case.log[-1]
    assert handed.detail == {"level": 3, "h01": sme1091.eta, "h02": case.current("H02")[1]}
    assert not any(t["kind"] in ("ban_giao", "ra_lai") for t in case.tasks("rm"))
    with pytest.raises(Rejected, match="đã được bàn giao"):
        case.fire("hand_off", "rm-01", "rm")
    # The repayment source falls through after the handoff: back to level 2, and the RM reviews again.
    case.fire("record_verification", "rm-01", "rm", item="nguon_tra_no", result="khong_dat", note="Bên mua hủy đơn")
    assert case.level == 2 and {"kind": "ra_lai", "item": None, "status": "can_lam", "due": None} in case.tasks("rm")
    assert case.rereviews()[-1] | {"before": 3, "after": 2} == case.rereviews()[-1]
    with pytest.raises(Rejected, match="còn thiếu: nguồn trả nợ"):
        case.fire("hand_off", "rm-01", "rm")

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.level == 2


@pytest.mark.parametrize("left_out", ["documents", "repayment source"])
def test_each_h02_condition_alone_keeps_the_case_at_level_2(sme1091, left_out):
    case = sent_case(sme1091)
    if left_out != "documents":
        verify_all(case, sme1091)
    if left_out != "repayment source":
        case.fire("record_verification", "rm-01", "rm", item="nguon_tra_no", result="dat")
    out = case.output("H02")
    assert case.level == 2 and not out["ready"]
    assert (out["chung_tu"], out["nguon_tra_no"]) == (left_out != "documents", left_out != "repayment source")
    with pytest.raises(Rejected, match="còn thiếu"):
        case.fire("hand_off", "rm-01", "rm")


def consented(result) -> AdvisoryCase:
    case = AdvisoryCase(result.data.case_id, clock=lambda: datetime(2026, 12, 10, tzinfo=UTC))
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="giay")
    case.fire("run_engine", "engine", "system", result=result)
    return case


def test_an_agreed_action_that_covers_the_need_becomes_the_main_plan(store, sme1091):
    # SME0026: D lends on the existing line (P-EXIST); deferring bill AP-SME0026-0037 by 30 days
    # would close the whole need (N01 need_after 0), so once the supplier agrees it is the plan (DR-08).
    r = evaluate_case(store, "SME0026")
    case = consented(r)
    assert case.output("H03") | {"main_plan": "khoan_vay", "pending": ["N01"]} == case.output("H03")
    task = {"kind": "xac_nhan_gia_han", "item": "AP-SME0026-0037", "status": "can_lam", "due": "2026-12-19"}
    assert task in case.tasks("rm")
    with pytest.raises(Rejected, match="cần ghi chú"):
        case.fire("record_partner_response", "rm-01", "rm", action="N01", response="tu_choi")
    with pytest.raises(Rejected, match="không có biện pháp N02"):
        case.fire("record_partner_response", "rm-01", "rm", action="N02", response="dong_y")
    with pytest.raises(Rejected, match="cần vai trò Quản lý quan hệ khách hàng"):
        case.fire("record_partner_response", "kh", "khach_hang", action="N01", response="dong_y")
    case.fire("record_partner_response", "rm-01", "rm", action="N01", response="dong_y")
    out = case.output("H03")
    assert (out["main_plan"], out["action"], out["action_evidence"], out["pending"]) == (
        "phi_tin_dung",
        "N01",
        "EV-SME0026-N01",
        [],
    )
    assert task not in case.tasks("rm")
    # The D conclusion stays: the loan is now the fallback, and the engine's own H03 is kept.
    assert case.result.decision.rule_id == "D05" and r.ledger[r.plan].output["main_plan"] == "khoan_vay"
    case.fire("record_partner_response", "rm-01", "rm", action="N01", response="tu_choi", note="NCC không đồng ý")
    assert case.output("H03")["main_plan"] == "khoan_vay"
    assert [(x["before"], x["after"]) for x in case.rereviews()] == [
        ("khoan_vay", "phi_tin_dung"),
        ("phi_tin_dung", "khoan_vay"),
    ]
    rebuilt = AdvisoryCase.replay("SME0026", stored(case.log), lambda: r)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.output("H03") == case.output("H03")

    # An agreement that does not close the whole need leaves the loan as the plan: SME1091's
    # deferral still leaves a need, so its supplier's yes changes nothing.
    other = computed_case(sme1091)
    other.fire("record_partner_response", "rm-01", "rm", action="N01", response="dong_y")
    assert other.output("H03") | {"main_plan": "khoan_vay", "agreed": ["N01"]} == other.output("H03")


def test_the_customer_states_their_own_need_for_reference_only(sme1091):
    case = AdvisoryCase("SME1091", clock=lambda: datetime(2026, 12, 10, tzinfo=UTC))
    # Before consent too: it is the customer's own figure, not data the bank reads.
    case.fire(
        "state_need", "kh", "khach_hang", amount=3_000_000_000, purpose="tra_nha_cung_cap", needed_by="2026-12-18"
    )
    with pytest.raises(Rejected, match="cần vai trò Khách hàng"):
        case.fire("state_need", "rm-01", "rm", amount=1, purpose="khac")
    with pytest.raises(Rejected, match="Mục đích phải là một trong"):
        case.fire("state_need", "kh", "khach_hang", amount=1, purpose="mua nhà")
    with pytest.raises(Rejected, match="lớn hơn 0"):
        case.fire("state_need", "kh", "khach_hang", amount=0, purpose="khac")
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="giay")
    case.fire("run_engine", "engine", "system", result=sme1091)
    case.fire("state_need", "kh", "khach_hang", amount=4_500_000_000, purpose="nhap_hang")
    assert case.stated_need.detail == {"amount": 4_500_000_000, "purpose": "nhap_hang", "needed_by": None}
    # The engine's need is its own (C04): the customer's figure is never an input.
    assert case.result.cash.need == 4_035_000_000
    assert not any("4500000000" in json.dumps(asdict(e)) for e in case.result.ledger.records())
    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.stated_need == case.stated_need


def test_an_existing_line_found_short_takes_the_product_condition_away(store):
    r = evaluate_case(store, "SME0026")
    case = consented(r)
    assert case.output("H02")["draws_on_existing_limit"] and case.output("H02")["san_pham"]
    case.fire("record_verification", "rm-01", "rm", item="han_muc_hien_huu", result="khong_dat", note="Hạn mức đã dùng")
    assert not case.output("H02")["san_pham"]
    case.fire("record_verification", "rm-01", "rm", item="han_muc_hien_huu", result="dat")
    assert case.output("H02")["san_pham"]
    # A case offered no existing line has no such item to verify: SME0003 needs no money, so no offer.
    with pytest.raises(Rejected, match="không có trong danh sách giấy tờ"):
        consented(evaluate_case(store, "SME0003")).fire(
            "record_verification", "rm-01", "rm", item="han_muc_hien_huu", result="dat"
        )


def test_a_case_without_a_dated_repayment_document_or_without_a_product_never_reaches_level_3(store):
    # SME0009's offer is repaid from cash flow coming back, not a document: an exception for credit (DR-04).
    sme0009 = evaluate_case(store, "SME0009")
    case = AdvisoryCase("SME0009")
    case.fire("record_consent", "rm-01", "rm", cic=True, customer_data=True, channel="dien_thoai")
    case.fire("run_engine", "engine", "system", result=sme0009)
    verify_all(case, sme0009)
    case.fire("record_verification", "rm-01", "rm", item="nguon_tra_no", result="dat")
    out = case.output("H02")
    assert (out["san_pham"], out["chung_tu"], out["repayment_source_documented"], case.level) == (True, True, False, 2)
    # SME0007's decision picks no product: no condition can hold, and H01 has no money to wait for.
    sme0007 = evaluate_case(store, "SME0007")
    h02, h01 = sme0007.ledger[sme0007.handoff].output, sme0007.ledger[sme0007.eta].output
    assert (h02["san_pham"], h02["level"], h01["timing"], h01["latest_response"]) == (False, 2, "khong_ap_dung", None)
    assert h01["processing_deadline"] == h01["deadline"]


def verify_for_handoff(case, result):
    verify_all(case, result)
    case.fire("record_verification", "rm-01", "rm", item="nguon_tra_no", result="dat")


def test_new_consent_after_a_withdrawal_starts_over_without_the_earlier_facts(sme1091):
    case = computed_case(sme1091)
    verify_for_handoff(case, sme1091)
    code = case.checklist()[0]["code"]
    case.fire("record_eta", "rm-01", "rm", response_eta="2026-12-15")
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    case.fire("hand_off", "rm-01", "rm")
    case.fire("record_partner_response", "rm-01", "rm", action="N02", response="dong_y")
    assert (case.level, case.output("H03")["main_plan"]) == (3, "phi_tin_dung")
    earlier = {e.detail["evidence_id"] for e in case.log if "evidence_id" in e.detail}

    case.fire("withdraw_consent", "kh-sme1091", "khach_hang", reason="")
    # The withdrawal is logged as before DQ-13, so a case withdrawn back then starts over as well.
    assert case.log[-1].detail == {"reason": ""}
    case = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    case.fire("give_consent", "kh-sme1091", "khach_hang", cic=True, customer_data=True)
    case.fire("run_engine", "engine", "system", result=sme1091)
    # As the engine left it: no answer, verification, ETA, document history or handoff counts.
    assert (case.level, case.output("H03")["main_plan"]) == (2, "khoan_vay")
    assert set(case.output("H03")["pending"]) == {"N01", "N02"}
    assert case.output("H01")["timing"] == "chua_xac_dinh"
    assert case.handed_off is None and case.rereviews() == []
    assert not any(d["history"] for d in case.documents())
    # One new verification does not bring the others back, and its evidence takes a number of its own.
    case.fire("record_verification", "rm-01", "rm", item=code, result="dat")
    assert case.level == 2 and case.log[-1].detail["evidence_id"] not in earlier
    # The new round can be handed off on its own facts.
    verify_for_handoff(case, sme1091)
    submit(case, SME1091_DRAFT)
    case.fire("approve", "rm-01", "rm")
    case.fire("send", "rm-01", "rm")
    case.fire("hand_off", "rm-01", "rm")

    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log) and rebuilt.level == 3


def test_new_consent_logged_before_facts_expired_replays_with_them(sme1091):
    case = computed_case(sme1091)
    case.fire("record_partner_response", "rm-01", "rm", action="N02", response="dong_y")
    case.fire("withdraw_consent", "kh-sme1091", "khach_hang", reason="")
    case.fire("give_consent", "kh-sme1091", "khach_hang", cic=True, customer_data=True, expire=False)
    assert "facts_expired" not in case.log[-1].detail  # as those logs have it
    case.fire("run_engine", "engine", "system", result=sme1091)
    case.fire("record_partner_response", "rm-01", "rm", action="N01", response="tu_choi", note="NCC từ chối")
    assert case.log[-1].detail["output"]["agreed"] == ["N02"]
    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert stored(rebuilt.log) == stored(case.log)


def tables_case(result) -> AdvisoryCase:
    case = computed_case(result)
    submit(case, BAD_DRAFT)
    submit(case, BAD_DRAFT)
    submit_template(case, BAD_DRAFT)
    assert case.tables_only
    return case


def test_tables_alone_are_neither_approved_nor_sent_once_a_partner_agreed(sme1091):
    # The tables tell the customer D's conclusion, the loan, while H03's main plan is now the early payment (DQ-12).
    agree = {"action": "N02", "response": "dong_y"}
    waiting = tables_case(sme1091)
    waiting.fire("record_partner_response", "rm-01", "rm", **agree)
    kinds = [t["kind"] for t in waiting.tasks("rm")]
    assert "soan_lai" in kinds and "duyet" not in kinds
    with pytest.raises(Rejected, match="chỉ có bảng số liệu"):
        waiting.fire("approve", "rm-01", "rm")

    approved = tables_case(sme1091)
    approved.fire("approve", "rm-01", "rm")
    approved.fire("record_partner_response", "rm-01", "rm", **agree)
    kinds = [t["kind"] for t in approved.tasks("rm")]
    assert "soan_lai" in kinds and "gui" not in kinds
    with pytest.raises(Rejected, match="không còn khớp phương án đề xuất"):
        approved.fire("send", "rm-01", "rm")
    # The buyer changes its mind: the loan is the plan again, and the tables say so.
    approved.fire("record_partner_response", "rm-01", "rm", action="N02", response="tu_choi", note="Đổi ý")
    assert approved.fire("send", "rm-01", "rm") == SENT


def test_stale_tables_sent_before_they_were_refused_still_open(sme1091):
    case = tables_case(sme1091)
    case.fire("record_partner_response", "rm-01", "rm", action="N02", response="dong_y")
    case.fire("approve", "rm-01", "rm", logged=True)
    case.fire("send", "rm-01", "rm", logged=True)
    rebuilt = AdvisoryCase.replay("SME1091", stored(case.log), lambda: sme1091)
    assert rebuilt.state == SENT and stored(rebuilt.log) == stored(case.log)
    assert "soan_lai" in [t["kind"] for t in rebuilt.tasks("rm")]


def test_an_answer_replays_under_the_edition_of_the_checks_it_was_logged_with(sme1091):
    case = computed_case(sme1091)
    asked = {"question": "Khi nào có tiền?", "answer": "We will disburse the money next week.", "model": MODEL}
    # As logged before edition 3: the answer passed and the entry names no edition.
    case.fire("ask", "rm-01", "rm", edition=2, **asked)
    case.fire("ask", "rm-01", "rm", **asked)
    old, new = case.log[-2:]
    assert old.detail["passed"] and "edition" not in old.detail
    assert not new.detail["passed"] and new.detail["edition"] == 3
    replayed = AdvisoryCase.replay("SME1091", case.log, lambda: sme1091)
    assert replayed.log == case.log
