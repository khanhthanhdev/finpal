import json
import sqlite3
import threading
from contextlib import closing
from datetime import date
from xml.etree import ElementTree

import pytest
from api import agent, assistant, cases, seed
from api.main import app
from api.settings import settings
from api.store import SCHEMA, CaseStore
from engine import DataStore, evaluate_case
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pydantic_ai import ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel

CONSENT = {"cic": True, "customer_data": True, "channel": "giay"}
# What the RM records about a case it works on, in every state from computed to sent.
FACTS = ["request_documents", "record_verification", "record_eta", "record_partner_response"]


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(cases, "case_store", lambda: store)
    store = CaseStore(tmp_path / "app.sqlite")
    cases._cases.clear()
    with TestClient(app) as c:
        yield c


def restart():
    """What an API restart loses: every case held in memory."""
    cases._cases.clear()


def sign_in(client, user_id):
    assert client.post("/api/session", json={"user_id": user_id}).status_code == 200


def events(client, sme_id):
    return [(e["event"], e["role"], e["to_state"]) for e in client.get(f"/api/cases/{sme_id}/audit").json()]


def test_routes_need_a_session(client):
    assert client.get("/api/cases/SME0009").status_code == 401


def test_without_an_access_code_set_anyone_signs_in(client):
    assert client.get("/api/sign-in-options").json() == {"access_code_required": False}
    assert client.post("/api/session", json={"user_id": "rm-01", "access_code": "anything"}).status_code == 200


def test_with_an_access_code_set_signing_in_needs_it(client, monkeypatch):
    monkeypatch.setattr(settings(), "demo_access_code", SecretStr("a long shared phrase"))
    assert client.get("/api/sign-in-options").json() == {"access_code_required": True}
    for body in ({"user_id": "rm-01"}, {"user_id": "rm-01", "access_code": "a long shared phras"}):
        r = client.post("/api/session", json=body)
        assert r.status_code == 401 and r.json()["detail"] == "Mã truy cập chưa đúng hoặc còn trống."
    assert client.get("/api/me").status_code == 401
    r = client.post("/api/session", json={"user_id": "rm-01", "access_code": "a long shared phrase"})
    assert r.status_code == 200
    assert client.get("/api/me").json()["id"] == "rm-01"


def test_customer_opens_only_their_own_case_and_sees_no_figures(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    sign_in(client, "kh-sme0009")
    own = client.get("/api/cases/SME0009").json()
    assert own["state"] == "cho_duyet" and sorted(own["allowed_events"]) == [
        "mark_document",
        "state_need",
        "withdraw_consent",
    ]
    assert own["cash"] is None and own["draft"] is None and own["checks"] == []
    assert (own["eta"], own["handoff"], own["lifecycle"], own["rereviews"]) == (None, None, [], [])
    assert client.get("/api/cases/SME1091").status_code == 404
    assert [c["sme_id"] for c in client.get("/api/cases").json()] == ["SME0009"]
    assert client.get("/api/cases/SME0009/audit").status_code == 403


def test_only_the_rm_records_consent_and_a_refusal_is_logged(client):
    sign_in(client, "td-01")
    r = client.post("/api/cases/SME0009/consent", json=CONSENT)
    assert r.status_code == 409 and "cần vai trò Quản lý quan hệ khách hàng" in r.json()["detail"]
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "moi_tao" and case["allowed_events"] == []
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["role"], e["accepted"]) for e in log] == [("record_consent", "tham_dinh", False)]


@pytest.mark.parametrize(
    "consent",
    [
        {"cic": False, "customer_data": True, "channel": "giay"},
        {"cic": True, "customer_data": False, "channel": "giay"},
    ],
)
def test_without_consent_the_engine_and_the_agent_never_run(client, consent, monkeypatch):
    drafted = []
    monkeypatch.setattr(cases, "write_draft", lambda r, **_: drafted.append(r))
    sign_in(client, "rm-01")
    r = client.post("/api/cases/SME0009/consent", json=consent)
    assert r.status_code == 409 and "đồng ý" in r.json()["detail"]
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "moi_tao" and case["allowed_events"] == ["record_consent"]
    assert case["cash"] is None and case["evaluation"] is None and case["draft"] is None and case["checks"] == []
    assert drafted == []
    evidence_id = evaluate_case(DataStore(), "SME0009").cash.evidence["C02"]
    assert client.get(f"/api/cases/SME0009/evidence/{evidence_id}").status_code == 404
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["role"], e["accepted"], e["evidence_ids"]) for e in log] == [
        ("record_consent", "rm", False, [])
    ]
    restart()
    assert client.get("/api/cases/SME0009").json()["state"] == "moi_tao"


def test_consent_runs_the_engine_and_figures_trace_to_evidence(client):
    sign_in(client, "rm-01")
    assert client.get("/api/cases/SME0009").json()["allowed_events"] == ["record_consent"]
    case = client.post("/api/cases/SME0009/consent", json=CONSENT).json()
    expected = evaluate_case(DataStore(), "SME0009").cash
    cash = case["cash"]
    assert (cash["factual_deficit"], cash["need"], cash["buffer"]) == (
        expected.factual_deficit,
        expected.need,
        expected.buffer,
    )
    assert [w["balance"] for w in cash["weeks"]] == list(expected.balances)
    evidence = client.get(f"/api/cases/SME0009/evidence/{cash['evidence']['C02']}").json()
    assert evidence["output"]["factual_deficit"] == expected.factual_deficit


# SME0334 has two stretches that both recover; SME1328 has three, the last still negative at week 26.
@pytest.mark.parametrize("sme_id", ["SME0334", "SME1328"])
def test_the_rm_sees_each_negative_stretch_as_c02_reports_it(client, sme_id):
    sign_in(client, "rm-01")
    cash = client.post(f"/api/cases/{sme_id}/consent", json=CONSENT).json()["cash"]
    result = evaluate_case(DataStore(), sme_id)
    expected = result.ledger[result.cash.evidence["C02"]].output["negative_stretches"]
    assert cash["negative_stretches"] == expected and len(expected) > 1
    assert expected[-1]["open_at_end"] == (sme_id == "SME1328")


def test_the_case_shows_the_block_test_behind_a_paused_loan(client):
    # SME0007 (D02): week 4's outflow is cut to the median; blocks 1-4 and 5-8 net negative, nothing repays.
    sign_in(client, "rm-01")
    s = client.post("/api/cases/SME0007/consent", json=CONSENT).json()["evaluation"]["structure"]
    assert (s["evidence_id"], s["spike_weeks"], s["triggered"], s["repayment_source_proven"]) == (
        "EV-SME0007-D02",
        [4],
        True,
        False,
    )
    assert s["pair"] == [
        {"from_week": 1, "to_week": 4, "net": -108_768_000},
        {"from_week": 5, "to_week": 8, "net": -40_567_000},
    ]
    assert s["blocks"][:2] == s["pair"] and s["median_outflow"] == 556_591_000


@pytest.mark.parametrize("sme_id", ["SME0009", "SME1091", "SME0007", "SME1320"])
def test_the_agent_drafts_and_the_draft_reaches_rm_review(client, sme_id):
    sign_in(client, "rm-01")
    case = client.post(f"/api/cases/{sme_id}/consent", json=CONSENT).json()
    assert case["state"] == "cho_duyet" and case["allowed_events"] == [
        "approve",
        "return",
        "close",
        "ask",
        "run_scenario",
        *FACTS,
    ]
    assert case["checks"] and all(c["passed"] for c in case["checks"]) and not case["tables_only"]
    draft = case["draft"]
    result = evaluate_case(DataStore(), sme_id)
    assert draft["outcome"] == result.decision.outcome
    assert draft["model"]["name"] == "mock-writer" and draft["model"]["prompt_version"] == agent.PROMPT_VERSION
    # Every figure the RM reads is a chip that opens its evidence record.
    chips = [s for s in draft["segments"] if s["evidence_id"]]
    assert chips and all(s["evidence_id"] in result.ledger for s in chips)
    assert events(client, sme_id)[2:] == [("submit_draft", "agent", "da_soan"), ("check_passed", "system", "cho_duyet")]


BAD_TEXT = "Cần vay 5 tỷ đồng, đã được duyệt."


@pytest.fixture
def stubborn_model(monkeypatch):
    """A model whose every draft fails the O rules; returns its call count."""
    calls = []

    def stubborn(messages, info):
        calls.append(1)
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {"text": BAD_TEXT})])

    monkeypatch.setattr(
        cases, "write_draft", lambda r, **kw: agent.write_draft(r, FunctionModel(stubborn, model_name="stubborn"), **kw)
    )
    return calls


def test_after_two_failed_drafts_the_template_writes_the_advice(client, stubborn_model):
    sign_in(client, "rm-01")
    case = client.post("/api/cases/SME0009/consent", json=CONSENT).json()
    assert case["state"] == "cho_duyet" and not case["tables_only"]
    assert all(c["passed"] for c in case["checks"])
    draft = case["draft"]
    assert draft["from_template"] and draft["model"]["prompt_version"] == agent.TEMPLATE_VERSION
    assert draft["text"] == agent.template_text(agent._plain(agent.brief(evaluate_case(DataStore(), "SME0009"))))
    # Each agent run lets the model correct itself once; the workflow then allows two runs.
    assert len(stubborn_model) == 4
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["actor"], e["to_state"]) for e in log[2:]] == [
        ("submit_draft", "drafting-agent", "da_soan"),
        ("check_failed", "output-check", "da_tinh"),
        ("submit_draft", "drafting-agent", "da_soan"),
        ("check_failed", "output-check", "da_tinh"),
        ("submit_draft", "template-writer", "da_soan"),
        ("check_passed", "output-check", "cho_duyet"),
    ]
    restart()
    assert client.get("/api/cases/SME0009").json() == case


def test_when_the_template_fails_too_the_rm_has_the_engine_tables(client, stubborn_model, monkeypatch):
    monkeypatch.setattr(cases, "template_draft", lambda r, *_: (agent._draft(r, BAD_TEXT), agent.template_draft(r)[1]))
    sign_in(client, "rm-01")
    case = client.post("/api/cases/SME0009/consent", json=CONSENT).json()
    assert case["state"] == "cho_duyet" and case["tables_only"] and case["draft"] is None
    assert {"O01", "O04"} <= {c["rule_id"] for c in case["checks"] if not c["passed"]}
    assert [e[2] for e in events(client, "SME0009")[2:]] == [
        "da_soan",
        "da_tinh",
        "da_soan",
        "da_tinh",
        "da_soan",
        "cho_duyet",
    ]


def test_tables_alone_are_redrafted_once_a_partner_agreed(client, stubborn_model, monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(cases, "template_draft", lambda r, *_: (agent._draft(r, BAD_TEXT), agent.template_draft(r)[1]))
        sign_in(client, "rm-01")
        assert client.post("/api/cases/SME1091/consent", json=CONSENT).json()["tables_only"]
    # The early payment covers SME1091's whole need, so the loan the tables show is no longer the plan.
    agreed = client.post("/api/cases/SME1091/partner-responses", json={"action": "N02", "response": "dong_y"}).json()
    assert agreed["tables_only"] and "soan_lai" in [t["kind"] for t in agreed["tasks"]]
    r = client.post("/api/cases/SME1091/approve", json={})
    assert r.status_code == 409 and "chỉ có bảng số liệu" in r.json()["detail"]
    # Returned, the case is drafted again under the new plan.
    client.post("/api/cases/SME1091/return", json={"comment": "Soạn theo phương án mới"})
    case = client.post("/api/cases/SME1091/draft").json()
    assert case["state"] == "cho_duyet" and "## Kế hoạch chính" in case["draft"]["text"]


def in_thread(request):
    """Sends a request from another thread; join the thread, then read out["response"]."""
    out = {}
    thread = threading.Thread(target=lambda: out.update(response=request()), daemon=True)
    thread.start()
    return thread, out


def test_other_requests_are_served_while_the_model_drafts(client, monkeypatch):
    drafting, release = threading.Event(), threading.Event()

    def slow(result, **_):
        drafting.set()
        release.wait(10)
        return agent.write_draft(result)

    monkeypatch.setattr(cases, "write_draft", slow)
    sign_in(client, "rm-01")
    consent, drafted = in_thread(lambda: client.post("/api/cases/SME0009/consent", json=CONSENT))
    try:
        assert drafting.wait(10)
        other, read = in_thread(lambda: client.get("/api/cases/SME1091"))
        other.join(5)
        assert not other.is_alive() and read["response"].status_code == 200
    finally:
        release.set()
        consent.join(10)
    assert drafted["response"].json()["state"] == "cho_duyet"


def test_a_draft_written_while_the_case_moved_on_is_dropped(client, monkeypatch):
    drafting, release = threading.Event(), threading.Event()
    calls = []

    def outage_then_slow_then_fast(result, **_):
        calls.append(1)
        if len(calls) == 1:
            raise ModelHTTPError(status_code=503, model_name="remote")
        if len(calls) == 2:
            drafting.set()
            release.wait(10)
        return agent.write_draft(result)

    monkeypatch.setattr(cases, "write_draft", outage_then_slow_then_fast)
    sign_in(client, "rm-01")
    assert client.post("/api/cases/SME0009/consent", json=CONSENT).status_code == 502
    slow, stale = in_thread(lambda: client.post("/api/cases/SME0009/draft"))
    try:
        assert drafting.wait(10)
        # A second request drafts while the first waits on the model, and moves the case on.
        assert client.post("/api/cases/SME0009/draft").json()["state"] == "cho_duyet"
    finally:
        release.set()
        slow.join(10)
    case = stale["response"].json()
    assert stale["response"].status_code == 200 and case["state"] == "cho_duyet"
    assert len(calls) == 3
    assert events(client, "SME0009")[2:] == [
        ("submit_draft", "agent", "da_soan"),
        ("check_passed", "system", "cho_duyet"),
    ]


def test_a_model_outage_keeps_the_case_computed_until_the_rm_asks_again(client, monkeypatch):
    def outage(result, **_):
        raise ModelHTTPError(status_code=503, model_name="remote")

    monkeypatch.setattr(cases, "write_draft", outage)
    sign_in(client, "rm-01")
    r = client.post("/api/cases/SME0009/consent", json=CONSENT)
    assert r.status_code == 502
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "da_tinh" and case["can_request_draft"] and case["cash"] is not None
    monkeypatch.setattr(cases, "write_draft", agent.write_draft)  # the model is back
    assert client.post("/api/cases/SME0009/draft").json()["state"] == "cho_duyet"


def test_the_rm_sees_the_engine_tables_behind_the_advice(client):
    sign_in(client, "rm-01")
    ev = client.post("/api/cases/SME0071/consent", json=CONSENT).json()["evaluation"]
    result = evaluate_case(DataStore(), "SME0071")
    d = result.decision
    assert ev["decision"] == {
        "rule_id": d.rule_id,
        "outcome": d.outcome,
        "product_id": d.chosen.product_id,
        "evidence_id": d.evidence,
    }
    # Offers keep the engine's order; one dropped by P07 has no rank and is never the chosen one.
    offers = ev["offers"]
    assert [o["product_id"] for o in offers] == [o.product_id for o in result.offers]
    assert [(o["amount"], o["cost"], o["rate"], o["tier"]) for o in offers] == [
        (o.amount, o.cost, str(o.rate), o.tier) for o in result.offers
    ]
    assert [o["rank"] for o in offers] == [1, 2, 3, 4, 5, None] and offers[-1]["excluded_by"] == "P07"
    assert [o["product_id"] for o in offers if o["chosen"]] == [d.chosen.product_id]
    assert offers[0]["repayment_source"] == {
        "kind": "dong_tien_hoi_phuc",
        "document_id": None,
        "amount": None,
        "date": d.chosen.repayment_source["date"],
        "week": result.cash.recovery_week,
    }
    # Section 6.3: the chosen product is not VPBank's, so the closest VPBank offer is compared with it.
    alt = ev["vpbank_alternative"]
    assert alt["product_id"] == "P-VPB-REV" and alt["eligible"] and alt["blocking_rules"] == []
    assert alt["cost_gap"] == alt["cost"] - offers[0]["cost"] > 0
    # A product that fails Appendix A names the rule, and the rule's evidence record shows it failed.
    blocked = {p["product_id"]: p for p in ev["products"] if not p["eligible"]}
    assert blocked["P-CTG-SCF"]["failed_rules"] == ["E07", "E09a"] and blocked["P-CTG-SCF"]["fix_hints"]
    evidence = client.get(f"/api/cases/SME0071/evidence/{blocked['P-CTG-SCF']['evidence']['E07']}").json()
    assert evidence["passed"] is False
    assert [(a["rule_id"], a["need_after"]) for a in ev["actions"]] == [
        (a.rule_id, a.need_after) for a in result.actions
    ]
    assert [doc["available"] for doc in ev["documents"]] == [
        doc["trang_thai"] != "thieu" for doc in result.data.documents
    ]
    # The demo customer of this case opens it, without the tables.
    sign_in(client, "kh-sme0071")
    own = client.get("/api/cases/SME0071").json()
    assert own["state"] == "cho_duyet" and own["evaluation"] is None


def test_a_vpbank_case_compares_vpbank_products_only(client):
    sign_in(client, "rm-01")
    ev = client.post("/api/cases/SME1091/consent", json=CONSENT).json()["evaluation"]
    assert ev["products"] and all(p["is_vpbank"] for p in ev["products"])
    assert ev["offers"] and all(o["is_vpbank"] for o in ev["offers"])
    assert ev["vpbank_alternative"] is None
    assert ev["offers"][0]["repayment_source"]["document_id"] == "AR-SME1091-0061"


def test_advice_written_before_a_partner_agreed_is_redrafted_to_lead_with_the_agreed_action(client):
    # SME0026: deferring bill AP-SME0026-0037 closes the whole need, so the supplier's yes makes it the
    # main plan (H03, DR-08) and the loan the fallback.
    sign_in(client, "rm-01")
    drafted = client.post("/api/cases/SME0026/consent", json=CONSENT).json()
    assert drafted["state"] == "cho_duyet" and "## Kế hoạch chính" not in drafted["draft"]["text"]
    agreed = client.post("/api/cases/SME0026/partner-responses", json={"action": "N01", "response": "dong_y"}).json()
    kinds = [t["kind"] for t in agreed["tasks"]]
    assert "soan_lai" in kinds and "duyet" not in kinds
    # The checks show the draft as it stands under the new plan, not as it passed before the answer.
    assert {c["rule_id"] for c in agreed["checks"] if not c["passed"]} == {"O10", "O11"}
    r = client.post("/api/cases/SME0026/approve", json={})
    assert r.status_code == 409 and "O10" in r.json()["detail"] and "O11" in r.json()["detail"]

    returned = client.post("/api/cases/SME0026/return", json={"comment": "Nhà cung cấp đã đồng ý gia hạn"}).json()
    assert returned["state"] == "da_tinh" and returned["tasks"][0]["kind"] == "soan"
    returned = client.post("/api/cases/SME0026/draft").json()
    text = returned["draft"]["text"]
    assert returned["state"] == "cho_duyet" and "soan_lai" not in [t["kind"] for t in returned["tasks"]]
    assert text.index("## Kế hoạch chính") < text.index("## Khoản vay dự phòng")
    assert "{{EV-SME0026-N01." in text.split("## Kế hoạch chính")[1].split("##")[0]
    client.post("/api/cases/SME0026/approve", json={})
    assert client.post("/api/cases/SME0026/send").json()["state"] == "da_gui"

    # The supplier goes back on it after the advice went out: what the customer reads no longer
    # follows the plan, so the RM reopens the case to redraft it.
    note = {"action": "N01", "response": "tu_choi", "note": "Nhà cung cấp rút lại"}
    declined = client.post("/api/cases/SME0026/partner-responses", json=note).json()
    assert "soan_lai" in [t["kind"] for t in declined["tasks"]]
    restart()
    assert client.get("/api/cases/SME0026").json()["tasks"] == declined["tasks"]


def test_the_customer_reads_the_advice_only_after_the_rm_approves_and_sends_it(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    sign_in(client, "kh-sme0009")
    waiting = client.get("/api/cases/SME0009").json()
    assert waiting["customer_advice"] is None and waiting["evaluation"] is None
    r = client.post("/api/cases/SME0009/approve", json={})
    assert r.status_code == 409 and "cần vai trò Quản lý quan hệ khách hàng" in r.json()["detail"]

    sign_in(client, "td-01")
    assert client.post("/api/cases/SME0009/approve", json={}).status_code == 409
    sign_in(client, "rm-01")
    assert client.post("/api/cases/SME0009/send").status_code == 409  # nothing is approved yet
    approved = client.post("/api/cases/SME0009/approve", json={}).json()
    assert approved["state"] == "da_duyet"
    assert approved["allowed_events"] == ["send", "reopen", "ask", "run_scenario", *FACTS]
    assert approved["draft"]["edited_by_rm"] is False and approved["customer_advice"] is None

    # Approved but not sent: the customer still waits, and cannot send it to themselves.
    sign_in(client, "kh-sme0009")
    assert client.get("/api/cases/SME0009").json()["customer_advice"] is None
    r = client.post("/api/cases/SME0009/send")
    assert r.status_code == 409 and "cần vai trò Quản lý quan hệ khách hàng" in r.json()["detail"]
    sign_in(client, "rm-01")
    sent = client.post("/api/cases/SME0009/send").json()
    assert sent["state"] == "da_gui" and sent["allowed_events"] == ["reopen", "ask", "run_scenario", *FACTS, "hand_off"]
    assert sent["customer_advice"]["version"] == 1
    # The log keeps the text as written, and also hands it over as it reads.
    for entry in client.get("/api/cases/SME0009/audit").json():
        if entry["accepted"] and entry["event"] in ("submit_draft", "approve"):
            assert "{{" in entry["detail"]["text"]
            assert entry["segments"] == sent["draft"]["segments"]

    sign_in(client, "kh-sme0009")
    own = client.get("/api/cases/SME0009").json()
    advice = own["customer_advice"]
    result = evaluate_case(DataStore(), "SME0009")
    assert advice["version"] == 1 and advice["product_id"] == result.decision.chosen.product_id
    # Figures are rendered from the ledger: no placeholder is left, and the need reads as an amount.
    assert "{{" not in advice["advice"] and f"{result.cash.need:,}".replace(",", ".") in advice["advice"]
    assert "không phải quyết định cấp tín dụng" in advice["notice"]
    assert advice["missing_documents"] == [d["ten_ho_so"] for d in result.missing_documents]
    # Who approved it and when, and the chosen offer's amount and funds date, each with its record.
    chosen = result.decision.chosen
    assert advice["amount"] == {"value": chosen.amount, "evidence_id": chosen.evidence["P01"]}
    assert advice["funds_date"] == {
        "value": chosen.disbursement_date.isoformat(),
        "evidence_id": chosen.evidence["P02"],
    }
    steps = {m["kind"]: m["at"] for m in own["milestones"]}
    assert list(steps) == ["dong_y", "da_duyet", "da_gui"]
    assert (advice["approved_by"], advice["approved_at"]) == ("RM Chi nhánh 01", steps["da_duyet"])
    # The working figures, the checks and the audit log stay with the staff.
    assert own["cash"] is None and own["evaluation"] is None and own["draft"] is None and own["checks"] == []
    assert own["uncertainties"] == [] and own["profile"] is None

    sign_in(client, "rm-01")
    assert [(e["event"], e["role"], e["accepted"]) for e in client.get("/api/cases/SME0009/audit").json()][-6:] == [
        ("approve", "khach_hang", False),
        ("approve", "tham_dinh", False),
        ("send", "rm", False),
        ("approve", "rm", True),
        ("send", "khach_hang", False),
        ("send", "rm", True),
    ]
    # Reopening takes the approval and the sending back from the customer's steps; the consent stands.
    client.post("/api/cases/SME0009/reopen", json={"reason": "Khách đổi đơn hàng"})
    sign_in(client, "kh-sme0009")
    assert [m["kind"] for m in client.get("/api/cases/SME0009").json()["milestones"]] == ["dong_y"]


def test_an_rm_edit_must_pass_the_output_checks_before_it_is_approved(client):
    sign_in(client, "rm-01")
    text = client.post("/api/cases/SME1091/consent", json=CONSENT).json()["draft"]["text"]
    r = client.post("/api/cases/SME1091/approve", json={"text": text + " Khoản vay đã được duyệt."})
    assert r.status_code == 409 and "O04" in r.json()["detail"]
    assert client.get("/api/cases/SME1091").json()["state"] == "cho_duyet"
    # A figure typed by hand has no evidence behind it.
    r = client.post("/api/cases/SME1091/approve", json={"text": text + " Nên vay thêm 500 triệu đồng."})
    assert r.status_code == 409 and "O01" in r.json()["detail"]

    edited = text + " RM đã trao đổi với kế toán trưởng."
    approved = client.post("/api/cases/SME1091/approve", json={"text": edited}).json()
    assert approved["state"] == "da_duyet"
    assert approved["draft"]["text"] == edited and approved["draft"]["edited_by_rm"] is True
    restart()
    assert client.get("/api/cases/SME1091").json() == approved
    sent = client.post("/api/cases/SME1091/send").json()
    restart()
    assert client.get("/api/cases/SME1091").json() == sent
    sign_in(client, "kh-sme1091")
    assert client.get("/api/cases/SME1091").json()["customer_advice"]["advice"].endswith("kế toán trưởng.")


def test_the_rms_return_close_and_reopen_notes_are_masked_before_the_model_and_the_log(client, monkeypatch):
    prompts = []

    def capturing(messages, info):
        prompts.append(next(p.content for m in messages for p in m.parts if p.part_kind == "user-prompt"))
        return agent.mock_writer(messages, info)

    monkeypatch.setattr(
        cases, "write_draft", lambda r, **kw: agent.write_draft(r, FunctionModel(capturing, model_name="c"), **kw)
    )
    name = cases._summaries()["SME0007"].ten_doanh_nghiep
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0007/consent", json=CONSENT)
    assert "rm_comment" not in prompts[-1]
    client.post("/api/cases/SME0007/return", json={"comment": f"Nêu rõ việc {name} cần cắt chi phí nào, như SME1091."})
    redrafted = client.post("/api/cases/SME0007/draft").json()
    assert "cần cắt chi phí nào" in prompts[-1] and "[TEN_DOANH_NGHIEP]" in prompts[-1]
    assert redrafted["draft"]["model"]["rm_comment"] is True
    for event in ("close", "reopen"):
        r = client.post(f"/api/cases/SME0007/{event}", json={"reason": f"{name} đổi ý, như SME1091 ({event})."})
        assert r.status_code == 200
    rows = repr(cases.case_store()._con.execute("SELECT * FROM audit_log").fetchall())
    assert "(close)" in rows and "(reopen)" in rows
    for where, text in (("model", "\n".join(prompts)), ("audit table", rows)):
        leaked = [s for s in (name, "SME1091") if s.casefold() in text.casefold()]
        assert not leaked, f"{where} holds {leaked}"


def test_a_returned_draft_is_written_again_and_a_closed_case_reaches_nobody(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0007/consent", json=CONSENT)
    assert client.post("/api/cases/SME0007/return", json={"comment": " "}).status_code == 409
    returned = client.post("/api/cases/SME0007/return", json={"comment": "Nêu rõ hơn việc cần làm thay cho vay."})
    assert returned.json()["state"] == "da_tinh" and returned.json()["draft"] is None
    # No draft is left, so no check result of the returned one is shown as if it still held.
    assert returned.json()["checks"] == [] and returned.json()["can_request_draft"]
    assert client.post("/api/cases/SME0007/draft").json()["state"] == "cho_duyet"

    assert client.post("/api/cases/SME0007/close", json={"reason": ""}).status_code == 409
    closed = client.post("/api/cases/SME0007/close", json={"reason": "Khách hàng rút yêu cầu."}).json()
    assert closed["state"] == "da_dong" and closed["allowed_events"] == ["reopen"] and closed["customer_advice"] is None
    assert client.post("/api/cases/SME0007/approve", json={}).status_code == 409
    sign_in(client, "kh-sme0007")
    assert client.get("/api/cases/SME0007").json()["customer_advice"] is None


def test_the_customer_reads_products_by_name(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    preview = client.post("/api/cases/SME0009/approve", json={}).json()["draft"]
    client.post("/api/cases/SME0009/send")
    sign_in(client, "kh-sme0009")
    advice = client.get("/api/cases/SME0009").json()["customer_advice"]
    assert (advice["product_name"], advice["provider"]) == ("Vay vốn lưu động ngắn hạn có bảo đảm", "MB")
    assert "“Vay vốn lưu động ngắn hạn có bảo đảm” (MB)" in advice["advice"]
    assert "P-MB" not in advice["advice"] and "P-VPB" not in advice["advice"]
    # The RM previews the words the customer reads.
    assert "".join(s["text"] for s in preview["segments"]) == advice["advice"]


def test_with_names_hidden_no_response_shows_a_business_name(client, monkeypatch):
    names = {c["sme_id"]: c["ten_doanh_nghiep"] for c in DataStore().case_summaries()}
    monkeypatch.setattr(settings(), "h4b_hide_names", True)
    cases._summaries.cache_clear()
    try:
        sign_in(client, "rm-01")
        shown = [client.post(f"/api/cases/{i}/consent", json=CONSENT).text for i in ("SME0009", "SME0007")]
        shown += [client.get(f"/api/cases{p}").text for p in ("", "/recent", "/queue", "/SME0009", "/SME0009/audit")]
        assert "Doanh nghiệp SME0009" in shown[0]
        for text in shown:
            assert not [i for i in ("SME0009", "SME0007") if names[i].casefold() in text.casefold()]
    finally:
        cases._summaries.cache_clear()


def test_the_rm_reopens_a_sent_case_and_the_customer_stops_seeing_it(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    client.post("/api/cases/SME0009/approve", json={})
    client.post("/api/cases/SME0009/send")
    sign_in(client, "kh-sme0009")
    assert client.post("/api/cases/SME0009/reopen", json={"reason": "x"}).status_code == 409
    assert client.get("/api/cases/SME0009").json()["customer_advice"] is not None

    sign_in(client, "rm-01")
    assert client.post("/api/cases/SME0009/reopen", json={"reason": " "}).status_code == 409
    reopened = client.post("/api/cases/SME0009/reopen", json={"reason": "Khách hàng gửi hóa đơn mới."}).json()
    assert reopened["state"] == "da_tinh" and reopened["draft"] is None and reopened["can_request_draft"]
    restart()
    assert client.get("/api/cases/SME0009").json() == reopened
    assert events(client, "SME0009")[-1] == ("reopen", "rm", "da_tinh")
    sign_in(client, "kh-sme0009")
    assert client.get("/api/cases/SME0009").json()["customer_advice"] is None


def test_a_restart_rebuilds_each_case_from_its_stored_log(client):
    sign_in(client, "td-01")
    client.post("/api/cases/SME1091/consent", json=CONSENT)  # refused, and logged
    sign_in(client, "rm-01")
    before = client.post("/api/cases/SME1091/consent", json=CONSENT).json()
    log_before = client.get("/api/cases/SME1091/audit").json()
    restart()
    after = client.get("/api/cases/SME1091").json()
    assert after == before and after["state"] == "cho_duyet"
    assert client.get("/api/cases/SME1091/audit").json() == log_before
    assert [e["accepted"] for e in log_before][:2] == [False, True]


def test_staff_see_each_logged_case_in_the_state_its_log_ends_in(client):
    sign_in(client, "rm-01")
    assert client.get("/api/cases/recent").json() == []
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    client.post("/api/cases/SME1091/consent", json={"cic": False, "customer_data": True, "channel": "giay"})
    sign_in(client, "td-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)  # refused: the case stays where it was
    recent = {c["sme_id"]: c["state"] for c in client.get("/api/cases/recent").json()}
    assert recent == {
        "SME0009": client.get("/api/cases/SME0009").json()["state"],
        "SME1091": client.get("/api/cases/SME1091").json()["state"],
    }
    assert recent["SME0009"] == "cho_duyet" and recent["SME1091"] != "cho_duyet"
    sign_in(client, "kh-sme0009")
    assert client.get("/api/cases/recent").status_code == 403


def test_the_stored_log_cannot_be_edited_or_deleted(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    con = cases.case_store()._con
    for sql in ("UPDATE audit_log SET actor = 'x'", "DELETE FROM audit_log"):
        with pytest.raises(sqlite3.IntegrityError, match="append-only"):
            con.execute(sql)


def test_the_prompt_masks_the_business_name_but_keeps_every_figure():
    result = evaluate_case(DataStore(), "SME0045")  # holds amounts that start like an account number
    prompt = agent.case_prompt(result)
    assert result.data.case["ten_doanh_nghiep"].casefold() not in prompt.casefold()
    sent = json.loads(prompt.split("```json\n", 1)[1].rsplit("\n```", 1)[0])
    assert sent == agent._plain(agent.brief(result))


def test_no_business_name_tax_code_or_account_number_reaches_the_model_or_the_log(client, monkeypatch):
    sme_id = "SME0009"
    data = DataStore()
    name = next(c["ten_doanh_nghiep"] for c in data.case_summaries() if c["sme_id"] == sme_id)
    tax_code = data.load_case(sme_id).case["ma_so_thue_gia_lap"]
    accounts = [
        r[0] for r in data._con.execute("SELECT so_tai_khoan_gia_lap FROM bank_accounts WHERE sme_id = ?", (sme_id,))
    ]
    secrets = [name, tax_code, *accounts]
    assert name and tax_code and accounts
    decision_evidence = evaluate_case(data, sme_id).decision.evidence
    sent = []

    def capturing(messages, info):
        """Reads one evidence record through the tool, then writes as the mock model does."""
        sent.append(repr(messages))
        if not any(getattr(p, "part_kind", None) == "tool-return" for m in messages for p in m.parts):
            return ModelResponse(parts=[ToolCallPart("get_evidence", {"evidence_id": decision_evidence})])
        return agent.mock_writer(messages, info)

    monkeypatch.setattr(
        cases,
        "write_draft",
        lambda r, **kw: agent.write_draft(r, FunctionModel(capturing, model_name="capturing"), **kw),
    )
    sign_in(client, "rm-01")
    assert client.post(f"/api/cases/{sme_id}/consent", json=CONSENT).json()["state"] == "cho_duyet"
    assert client.post(f"/api/cases/{sme_id}/approve", json={}).json()["state"] == "da_duyet"
    assert len(sent) == 2 and "ToolReturnPart(tool_name='get_evidence'" in sent[1] and decision_evidence in sent[1]

    audit = json.dumps(client.get(f"/api/cases/{sme_id}/audit").json(), ensure_ascii=False)
    rows = repr(cases.case_store()._con.execute("SELECT * FROM audit_log").fetchall())
    assert "approve" in audit and sme_id in rows
    for where, text in (("model", "\n".join(sent)), ("audit API", audit), ("audit table", rows)):
        leaked = [s for s in secrets if s.casefold() in text.casefold()]
        assert not leaked, f"{where} holds {leaked}"


def test_robots_txt_points_crawlers_at_a_sitemap_of_public_pages_only(client, monkeypatch):
    robots = client.get("/robots.txt")
    assert robots.status_code == 200 and robots.headers["content-type"].startswith("text/plain")
    assert "Sitemap: http://testserver/sitemap.xml" in robots.text and "Disallow: /api/" in robots.text
    sitemap = client.get("/sitemap.xml")
    assert sitemap.status_code == 200 and sitemap.headers["content-type"].startswith("application/xml")
    urls = [
        loc.text
        for loc in ElementTree.fromstring(sitemap.content).iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")
    ]
    assert urls == ["http://testserver/login"]  # no case page, which needs a session
    monkeypatch.setattr(settings(), "h4b_public_url", "https://advisory.example.com/")
    assert "Sitemap: https://advisory.example.com/sitemap.xml" in client.get("/robots.txt").text
    assert "<loc>https://advisory.example.com/login</loc>" in client.get("/sitemap.xml").text


def test_homepage_links_agents_to_the_api_catalog_and_docs(client):
    links = client.get("/").headers.get_list("link")
    assert '</.well-known/api-catalog>; rel="api-catalog"' in links
    assert '</openapi.json>; rel="service-desc"; type="application/json"' in links
    assert "link" not in client.get("/login").headers
    catalog = client.get("/.well-known/api-catalog")
    assert catalog.headers["content-type"].startswith("application/linkset+json")
    [api] = catalog.json()["linkset"]
    assert api["service-desc"][0]["href"] == "http://testserver/openapi.json"
    assert client.get("/openapi.json").status_code == 200 and client.get("/docs").status_code == 200


def test_public_pages_return_markdown_only_to_clients_that_ask_for_it(client):
    md = client.get("/", headers={"Accept": "text/markdown"})
    assert md.status_code == 200 and md.headers["content-type"].startswith("text/markdown")
    assert md.text.startswith("# Finpal: Your Finance Partner") and "(http://testserver/login)" in md.text
    assert md.headers["x-markdown-tokens"] == str(-(-len(md.text) // 4))
    assert md.headers["vary"] == "Accept" and '</docs>; rel="service-doc"; type="text/html"' in md.headers.get_list(
        "link"
    )
    assert client.get("/login", headers={"Accept": "text/markdown, text/html;q=0.5"}).text.startswith("# Đăng nhập")
    # A browser, a wildcard, an explicit ranking for HTML and no header at all keep the default.
    for accept in (
        "text/html,application/xhtml+xml,*/*;q=0.8",
        "*/*",
        "text/html, text/markdown;q=0.5",
        "text/markdown;q=0",
    ):
        assert (
            not client.get("/login", headers={"Accept": accept})
            .headers.get("content-type", "")
            .startswith("text/markdown")
        )
    assert client.get("/login").headers["vary"] == "Accept"
    # Private pages never answer in Markdown.
    assert (
        not client.get("/cases/SME0009", headers={"Accept": "text/markdown"})
        .headers.get("content-type", "")
        .startswith("text/markdown")
    )


def test_the_rm_asks_the_assistant_and_every_figure_in_the_answer_resolves(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    r = client.post("/api/cases/SME0009/ask", json={"question": "Vì sao khách hàng cần vay?"})
    assert r.status_code == 200
    answer = r.json()["answer"]
    result = evaluate_case(DataStore(), "SME0009")
    assert answer["passed"] and all(c["passed"] for c in answer["checks"])
    assert [c["rule_id"] for c in answer["checks"]] == ["O01", "O02", "O04", "O06", "O08", "O09"]
    assert answer["asked_by"] == "rm-01" and answer["model"]["name"] == "mock-assistant"
    assert answer["model"]["prompt_version"] == assistant.ASSISTANT_PROMPT_VERSION
    chips = [s for s in answer["segments"] if s["evidence_id"]]
    assert result.cash.evidence["C04"] in {s["evidence_id"] for s in chips}
    assert all(s["evidence_id"] in result.ledger for s in chips)
    assert f"{result.cash.need:,}".replace(",", ".") in "".join(s["text"] for s in answer["segments"])
    second = client.post("/api/cases/SME0009/ask", json={"question": "Mức đệm an toàn là gì?"}).json()
    assert [a["question"] for a in second["conversation"]] == ["Vì sao khách hàng cần vay?", "Mức đệm an toàn là gì?"]
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "cho_duyet" and case["conversation"] == second["conversation"]
    assert events(client, "SME0009")[-2:] == [("ask", "rm", "cho_duyet")] * 2
    # The first question the page suggests, word for word: the shortfall it asks about is in the answer.
    starter = {"question": "Vì sao nhu cầu vốn dự kiến cao hơn mức thiếu hụt?"}
    answer = client.post("/api/cases/SME0009/ask", json=starter).json()["answer"]
    assert {result.cash.evidence[c] for c in ("C02", "C04")} <= {s["evidence_id"] for s in answer["segments"]}


def test_the_rm_continues_a_chat_or_starts_one_and_a_selected_passage_reaches_the_model_masked(client, monkeypatch):
    prompts = []

    def recording(deps, question):
        prompts.append(assistant.question_prompt(deps, question))
        return assistant.answer_question(deps, question)

    monkeypatch.setattr(cases, "answer_question", recording)
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    result = evaluate_case(DataStore(), "SME0009")
    name, c03 = result.data.case["ten_doanh_nghiep"], result.cash.evidence["C03"]

    def ask(body):
        return client.post("/api/cases/SME0009/ask", json=body)

    first = ask({"question": "Vì sao cần vay?"}).json()["answer"]
    assert first["thread"] == 1 and first["context"] == []
    passage = {"text": f"{name}: Mức đệm an toàn 30.000.000 ₫ {c03}", "evidence_ids": [c03]}
    follow = ask({"question": "Giải thích đoạn này?", "thread": 1, "context": [passage]}).json()["answer"]
    assert follow["thread"] == 1
    assert follow["context"] == [{**passage, "text": passage["text"].replace(name, "[TEN_DOANH_NGHIEP]")}]
    # The model read the chat's first turn, as logged, and the passage with the evidence shown in it.
    history, selected = prompts[1].split(assistant.HISTORY_HEADING)[1].split(assistant.CONTEXT_HEADING)
    assert "Vì sao cần vay?" in history and first["text"] in history
    assert c03 in selected and name not in prompts[1]
    # "This" is the buffer the RM selected, so the answer cites C03.
    assert c03 in {s["evidence_id"] for s in follow["segments"]}
    fresh = ask({"question": "Vì sao cần vay?"}).json()["answer"]
    assert fresh["thread"] == 2 and assistant.HISTORY_HEADING not in prompts[2]
    # A chat that does not exist never reaches the model.
    assert ask({"question": "?", "thread": 3}).status_code == 404
    assert len(prompts) == 3
    # An evidence id the selection cut short, or one the case does not hold, is dropped.
    cut = {"text": "Mức đệm EV-SME0009-C0", "evidence_ids": ["EV-SME0009-C0", c03]}
    kept = ask({"question": "Đoạn này?", "thread": 2, "context": [cut]}).json()["answer"]["context"]
    assert kept == [{**cut, "evidence_ids": [c03]}]
    assert f'"{c03}"' in prompts[3] and '"EV-SME0009-C0"' not in prompts[3]
    conversation = client.get("/api/cases/SME0009").json()["conversation"]
    assert [a["thread"] for a in conversation] == [1, 1, 2, 2]


def test_only_the_rm_asks_and_the_customer_never_sees_the_conversation(client, monkeypatch):
    asked = []

    def recording(result, question):
        asked.append(question)
        return assistant.answer_question(result, question)

    monkeypatch.setattr(cases, "answer_question", recording)
    sign_in(client, "rm-01")
    r = client.post("/api/cases/SME0009/ask", json={"question": "Trước khi đồng ý?"})
    assert r.status_code == 409 and "trạng thái “Hồ sơ mới”" in r.json()["detail"]
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    client.post("/api/cases/SME0009/ask", json={"question": "Vì sao cần vay?"})
    for user in ("td-01", "kh-sme0009"):
        sign_in(client, user)
        r = client.post("/api/cases/SME0009/ask", json={"question": "Vì sao cần vay?"})
        assert r.status_code == 409 and "cần vai trò Quản lý quan hệ khách hàng" in r.json()["detail"]
    assert asked == ["Vì sao cần vay?"]  # no refused question reached the model
    assert client.get("/api/cases/SME0009").json()["conversation"] == []
    sign_in(client, "td-01")
    assert len(client.get("/api/cases/SME0009").json()["conversation"]) == 1
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["role"], e["accepted"]) for e in log if e["event"] == "ask"] == [
        ("rm", False),
        ("rm", True),
        ("tham_dinh", False),
        ("khach_hang", False),
    ]


def test_an_answer_that_still_fails_after_one_retry_is_withheld(client, monkeypatch):
    calls = []

    def approving(messages, info):
        calls.append(1)
        out = {"parts": [{"text": "Khoản vay đã được duyệt."}]}
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])

    monkeypatch.setattr(
        cases,
        "answer_question",
        lambda r, q: assistant.answer_question(r, q, FunctionModel(approving, model_name="approving")),
    )
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    answer = client.post("/api/cases/SME0009/ask", json={"question": "Đã duyệt chưa?"}).json()["answer"]
    assert len(calls) == 2  # the model corrected itself once, and failed again
    assert not answer["passed"] and answer["text"] is None and answer["segments"] == []
    assert [c["rule_id"] for c in answer["checks"] if not c["passed"]] == ["O04"]
    # The audit log keeps the withheld text, for review.
    log = client.get("/api/cases/SME0009/audit").json()
    assert log[-1]["event"] == "ask" and log[-1]["detail"]["answer"] == "Khoản vay đã được duyệt."


def stream_events(response):
    return [json.loads(line[5:]) for line in response.text.splitlines() if line.startswith("data:")]


def test_the_streamed_answer_sends_only_sentences_that_pass_and_logs_the_final_answer(client, monkeypatch):
    calls = []

    def approving_first(messages, info):
        calls.append(1)
        answer = assistant.mock_assistant(messages, info)
        if len(calls) > 1 or not info.output_tools:
            return answer
        # A first sentence that passes, then one that claims approval: only the first may be sent.
        good = answer.parts[0].args["parts"]
        bad = [{"text": " Khoản vay đã được duyệt rồi."}]
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {"parts": good[:3] + bad})])

    model = FunctionModel(stream_function=assistant.streaming(approving_first), model_name="approving-first")
    monkeypatch.setattr(cases, "stream_answer", lambda d, q: assistant.stream_answer(d, q, model))
    sign_in(client, "rm-01")
    refused = stream_events(client.post("/api/cases/SME0009/ask/stream", json={"question": "Vì sao cần vay?"}))
    assert [(e["type"], e["status"]) for e in refused] == [("error", 409)]
    client.post("/api/cases/SME0009/consent", json=CONSENT)

    r = client.post("/api/cases/SME0009/ask/stream", json={"question": "Vì sao khách hàng cần vay?"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/event-stream")
    sent = stream_events(r)
    kinds = [e["type"] for e in sent]
    assert kinds[0] == "step" and kinds[-1] == "done" and kinds.count("restart") == 1
    restart_at = kinds.index("restart")
    assert sent[restart_at]["rules"] == ["O04"]
    text = lambda e: "".join(s["text"] for s in e["segments"])
    before = [text(e) for e in sent[:restart_at] if e["type"] == "sentence"]
    after = [text(e) for e in sent[restart_at:] if e["type"] == "sentence"]
    need = f"{evaluate_case(DataStore(), 'SME0009').cash.need:,}".replace(",", ".")
    # The first attempt's passing sentence went out, rendered; its approval claim never did.
    assert len(before) == 1 and need in before[0] and "duyệt rồi" not in before[0]
    answer = sent[-1]["result"]["answer"]
    assert answer["passed"] and answer["model"]["name"] == "approving-first"
    assert text(answer) == " ".join(after)
    assert client.get("/api/cases/SME0009").json()["conversation"] == sent[-1]["result"]["conversation"]
    assert events(client, "SME0009")[-1] == ("ask", "rm", "cho_duyet")


def test_the_business_name_in_a_question_is_masked_before_the_model_and_the_log(client, monkeypatch):
    data = DataStore()
    name = next(c["ten_doanh_nghiep"] for c in data.case_summaries() if c["sme_id"] == "SME0009")
    tax_code = data.load_case("SME0009").case["ma_so_thue_gia_lap"]
    sent = []

    def capturing(messages, info):
        sent.append(repr(messages))
        return assistant.mock_assistant(messages, info)

    monkeypatch.setattr(
        cases,
        "answer_question",
        lambda r, q: assistant.answer_question(r, q, FunctionModel(capturing, model_name="capturing")),
    )
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    question = f"{name.upper()} (mã số thuế {tax_code}) so với SME1091 thì sao?"
    answer = client.post("/api/cases/SME0009/ask", json={"question": question}).json()["answer"]
    assert answer["passed"]
    assert answer["question"] == "[TEN_DOANH_NGHIEP] (mã số thuế [MA_SO_THUE]) so với [MA_KHACH_HANG_KHAC] thì sao?"
    rows = repr(cases.case_store()._con.execute("SELECT * FROM audit_log").fetchall())
    for where, text in (("model", "\n".join(sent)), ("audit table", rows)):
        leaked = [s for s in (name, tax_code, "SME1091") if s.casefold() in text.casefold()]
        assert not leaked, f"{where} holds {leaked}"


def test_the_appraiser_records_an_opinion_the_rm_reads_and_the_customer_never_sees(client):
    name = next(c["ten_doanh_nghiep"] for c in DataStore().case_summaries() if c["sme_id"] == "SME0009")
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    assert "record_opinion" not in client.get("/api/cases/SME0009").json()["allowed_events"]
    assert client.post("/api/cases/SME0009/opinion", json={"stance": "dong_y"}).status_code == 409

    sign_in(client, "td-01")
    assert client.get("/api/cases/SME0009").json()["allowed_events"] == ["record_opinion"]
    assert client.post("/api/cases/SME0009/opinion", json={"stance": "luu_y", "note": " "}).status_code == 409
    r = client.post("/api/cases/SME0009/opinion", json={"stance": "luu_y", "note": f"{name} cần thêm hóa đơn."})
    assert r.status_code == 200
    [opinion] = r.json()["opinions"]
    assert opinion["by_name"] == "Chuyên viên thẩm định 01" and opinion["stance"] == "luu_y"
    assert opinion["note"] == "[TEN_DOANH_NGHIEP] cần thêm hóa đơn." and r.json()["state"] == "cho_duyet"

    sign_in(client, "rm-01")
    assert client.get("/api/cases/SME0009").json()["opinions"] == r.json()["opinions"]
    client.post("/api/cases/SME0009/approve", json={})
    restart()
    assert client.get("/api/cases/SME0009").json()["opinions"] == r.json()["opinions"]
    sign_in(client, "kh-sme0009")
    customer = client.get("/api/cases/SME0009").json()
    assert customer["opinions"] == [] and "hóa đơn." not in json.dumps(customer, ensure_ascii=False)
    sign_in(client, "rm-01")
    # A reopened case waits for a new draft, so the opinions on the old one no longer show.
    client.post("/api/cases/SME0009/reopen", json={"reason": "Khách hàng gửi hóa đơn mới."})
    assert client.get("/api/cases/SME0009").json()["opinions"] == []
    assert [(e[0], e[1]) for e in events(client, "SME0009") if e[0] == "record_opinion"] == [
        ("record_opinion", "rm"),
        ("record_opinion", "tham_dinh"),
        ("record_opinion", "tham_dinh"),
    ]


def test_a_restart_rebuilds_the_conversation(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME1091/consent", json=CONSENT)
    client.post("/api/cases/SME1091/ask", json={"question": "Số dư thấp nhất khi nào?"})
    client.post("/api/cases/SME1091/approve", json={})
    before = client.post("/api/cases/SME1091/ask", json={"question": "Vì sao cần vay?"}).json()["conversation"]
    restart()
    after = client.get("/api/cases/SME1091").json()
    assert after["state"] == "da_duyet" and after["conversation"] == before and len(before) == 2


def test_a_what_if_question_gets_a_scenario_the_customer_never_sees_and_a_restart_rebuilds(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    before = client.get("/api/cases/SME0009").json()
    r = client.post("/api/cases/SME0009/ask", json={"question": "Nếu nhà cung cấp gia hạn 60 ngày thì sao?"})
    assert r.status_code == 200
    answer = r.json()["answer"]
    assert answer["passed"]
    chips = {s["evidence_id"] for s in answer["segments"] if s["evidence_id"]}
    assert {"EV-SME0009-S1-N01", "EV-SME0009-C04"} <= chips
    shown = "".join(s["text"] for s in answer["segments"])
    assert "4.632.000.000" in shown and "5.306.000.000" in shown and "60" in shown
    [sc] = answer["scenarios"]
    assert (sc["number"], sc["rule_id"], sc["evidence_id"], sc["document"]) == (
        1,
        "N01",
        "EV-SME0009-S1-N01",
        "AP-SME0009-0037",
    )
    assert (sc["extension_days"], sc["share_pct"], sc["discount_annual_pct"], sc["cost"]) == (60, "100", None, None)
    assert sc["need_before"] == {"text": "5.306.000.000", "evidence_id": "EV-SME0009-C04"}
    assert sc["need_after"] == {"text": "4.632.000.000", "evidence_id": "EV-SME0009-S1-N01"}
    assert client.get("/api/cases/SME0009/evidence/EV-SME0009-S1-N01").json()["output"]["need_after"] == 4_632_000_000
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["role"], e["to_state"]) for e in log[-2:]] == [
        ("run_scenario", "rm", "cho_duyet"),
        ("ask", "rm", "cho_duyet"),
    ]
    assert log[-2]["detail"]["assumptions"] == {"extension_days": 60, "share_pct": "100"}
    assert log[-1]["detail"]["scenarios"] == [1]
    # The draft, the engine's tables and the decision are as before the scenario.
    after = client.get("/api/cases/SME0009").json()
    for key in ("draft", "evaluation", "cash", "checks"):
        assert after[key] == before[key]
    client.post("/api/cases/SME0009/approve", json={})
    sign_in(client, "kh-sme0009")
    customer = client.get("/api/cases/SME0009").json()
    assert customer["conversation"] == [] and "4.632.000.000" not in json.dumps(customer)
    assert client.get("/api/cases/SME0009/evidence/EV-SME0009-S1-N01").status_code == 403
    sign_in(client, "rm-01")
    conversation = client.get("/api/cases/SME0009").json()["conversation"]
    restart()
    assert client.get("/api/cases/SME0009").json()["conversation"] == conversation


def test_an_out_of_range_what_if_is_refused_and_logs_no_scenario(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    answer = client.post("/api/cases/SME0009/ask", json={"question": "Nếu gia hạn 200 ngày?"}).json()["answer"]
    assert answer["passed"] and answer["scenarios"] == []
    assert "Engine không chạy được kịch bản" in answer["text"]
    assert [e["event"] for e in client.get("/api/cases/SME0009/audit").json()][-2:] == ["check_passed", "ask"]


def test_a_model_that_keeps_calling_tools_stops_at_the_request_limit_and_logs_nothing(client, monkeypatch):
    calls = []

    def looping(messages, info):
        calls.append(1)
        return ModelResponse(parts=[ToolCallPart("get_evidence", {"evidence_id": "EV-SME0009-C04"})])

    model = FunctionModel(looping, stream_function=assistant.streaming(looping), model_name="looping")
    monkeypatch.setattr(cases, "answer_question", lambda d, q: assistant.answer_question(d, q, model))
    monkeypatch.setattr(cases, "stream_answer", lambda d, q: assistant.stream_answer(d, q, model))
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    before = client.get("/api/cases/SME0009/audit").json()
    limit = assistant.QUESTION_LIMITS.request_limit

    r = client.post("/api/cases/SME0009/ask", json={"question": "Vì sao cần vay?"})
    assert r.status_code == 502 and "request_limit" not in r.json()["detail"]  # the server log has the cause
    assert len(calls) == limit
    sent = stream_events(client.post("/api/cases/SME0009/ask/stream", json={"question": "Vì sao cần vay?"}))
    assert sent[-1]["type"] == "error" and sent[-1]["status"] == 502
    assert len(calls) == 2 * limit
    assert client.get("/api/cases/SME0009/audit").json() == before


def test_a_model_outage_while_answering_is_a_502_and_logs_nothing(client, monkeypatch):
    def outage(result, question):
        raise ModelHTTPError(status_code=503, model_name="remote")

    monkeypatch.setattr(cases, "answer_question", outage)
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    before = client.get("/api/cases/SME0009/audit").json()
    assert client.post("/api/cases/SME0009/ask", json={"question": "Vì sao?"}).status_code == 502
    assert client.get("/api/cases/SME0009/audit").json() == before


def tax_code(sme_id):
    """Read from the data package at run time, so no tax code sits in a fixture."""
    con = sqlite3.connect("file:" + str(DataStore.__init__.__defaults__[0]) + "?mode=ro", uri=True)
    try:
        return con.execute(
            "SELECT ma_so_thue_gia_lap FROM working_capital_cases WHERE sme_id = ?", (sme_id,)
        ).fetchone()[0]
    finally:
        con.close()


def test_a_customer_signs_up_with_a_code_consents_alone_and_withdrawing_stops_the_case(client):
    assert client.post("/api/accounts/code", json={"tax_code": "SYN0000000"}).status_code == 404
    sent = client.post("/api/accounts/code", json={"tax_code": tax_code("SME0042")}).json()
    wrong = "000000" if sent["demo_code"] != "000000" else "111111"
    assert (
        client.post("/api/accounts/verify", json={"challenge_id": sent["challenge_id"], "code": wrong}).status_code
        == 401
    )
    r = client.post("/api/accounts/verify", json={"challenge_id": sent["challenge_id"], "code": sent["demo_code"]})
    assert r.json() == {
        "user": {"id": "kh-sme0042", "name": "Khách hàng SME0042", "role": "khach_hang", "sme_id": "SME0042"},
        "created": True,
    }
    # The code works once; signing in again later makes no second account.
    assert (
        client.post(
            "/api/accounts/verify", json={"challenge_id": sent["challenge_id"], "code": sent["demo_code"]}
        ).status_code
        == 401
    )
    again = client.post("/api/accounts/code", json={"tax_code": tax_code("SME0042")}).json()
    assert (
        client.post(
            "/api/accounts/verify", json={"challenge_id": again["challenge_id"], "code": again["demo_code"]}
        ).json()["created"]
        is False
    )
    assert client.get("/api/me").json()["sme_id"] == "SME0042"
    assert client.get("/api/cases/SME0009").status_code == 404

    case = client.get("/api/cases/SME0042").json()
    assert case["allowed_events"] == ["give_consent", "state_need"] and case["tasks"][0]["kind"] == "dong_y"
    # The customer's own estimate, before any data is read; the RM sees it beside the engine's need.
    need = {"amount": 2_000_000_000, "purpose": "nhap_hang", "needed_by": "2026-12-20"}
    stated = client.post("/api/cases/SME0042/stated-need", json=need).json()["stated_need"]
    assert stated | need == stated
    case = client.post(
        "/api/cases/SME0042/consent", json={"cic": True, "customer_data": True, "tax_invoice": True}
    ).json()
    assert case["state"] == "cho_duyet" and case["documents"] and case["progress"]["done"] == 1
    sign_in(client, "rm-01")
    assert client.get("/api/cases/SME0042").json()["stated_need"]["amount"] == 2_000_000_000
    client.post("/api/cases/SME0042/approve", json={})
    client.post("/api/cases/SME0042/send")
    log = client.get("/api/cases/SME0042/audit").json()
    assert (log[1]["event"], log[1]["role"], log[1]["detail"]) == (
        "give_consent",
        "khach_hang",
        {"cic": True, "customer_data": True, "tax_invoice": True},
    )
    assert tax_code("SME0042") not in json.dumps(log)

    # An account is no demo user: only its code signs it in.
    assert client.post("/api/session", json={"user_id": "kh-sme0042"}).status_code == 404
    assert client.get("/api/me").json()["id"] == "rm-01"
    again = client.post("/api/accounts/code", json={"tax_code": tax_code("SME0042")}).json()
    client.post("/api/accounts/verify", json={"challenge_id": again["challenge_id"], "code": again["demo_code"]})
    assert client.get("/api/cases/SME0042").json()["customer_advice"]["version"] == 1
    withdrawn = client.post("/api/cases/SME0042/withdraw-consent", json={"reason": "Đổi ý"}).json()
    assert withdrawn["state"] == "da_thu_hoi" and withdrawn["customer_advice"] is None and withdrawn["documents"] == []
    sign_in(client, "rm-01")
    staff = client.get("/api/cases/SME0042").json()
    assert staff["cash"] is None and staff["evaluation"] is None and staff["allowed_events"] == ["record_consent"]
    assert [t["kind"] for t in staff["tasks"]] == ["thu_hoi"]
    # The RM records new consent only with its channel.
    r = client.post("/api/cases/SME0042/consent", json={"cic": True, "customer_data": True})
    assert r.status_code == 409 and "phải nêu kênh" in r.json()["detail"]
    restart()
    assert client.get("/api/cases/SME0042").json()["state"] == "da_thu_hoi"


def test_a_wrong_code_five_times_voids_it(client):
    sent = client.post("/api/accounts/code", json={"tax_code": tax_code("SME0042")}).json()
    wrong = "000000" if sent["demo_code"] != "000000" else "111111"
    for _ in range(5):
        assert (
            client.post("/api/accounts/verify", json={"challenge_id": sent["challenge_id"], "code": wrong}).status_code
            == 401
        )
    r = client.post("/api/accounts/verify", json={"challenge_id": sent["challenge_id"], "code": sent["demo_code"]})
    assert r.status_code == 401 and "không còn hiệu lực" in r.json()["detail"]


def test_the_queue_says_how_close_each_deadline_is_to_today(client, monkeypatch):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME1091/consent", json=CONSENT)
    client.post("/api/cases/SME0071/consent", json=CONSENT)
    # SME0071 is due on 14/12 and SME1091 on 22/12; each day below sits on one side of a boundary.
    for today, expected in (
        (date(2026, 12, 14), {"SME0071": (0, "hom_nay"), "SME1091": (8, "binh_thuong")}),
        (date(2026, 12, 15), {"SME0071": (-1, "qua_han"), "SME1091": (7, "gan_han")}),
    ):
        monkeypatch.setattr(cases, "_today", lambda today=today: today)
        queue = client.get("/api/cases/queue").json()
        assert {i["sme_id"]: (i["days_left"], i["urgency"]) for i in queue["items"]} == expected
        assert queue["urgencies"] == {urgency: 1 for _, urgency in expected.values()}  # cases, not tasks


def test_the_case_list_sorts_every_case_before_it_cuts_to_the_limit(client):
    sign_in(client, "rm-01")
    every = client.get("/api/cases", params={"limit": 10_000}).json()

    def first(sort, descending):
        params = {"sort": sort, "descending": descending, "limit": 50}
        return client.get("/api/cases", params=params).json()

    latest = sorted((c["ngay_chi_trong_yeu"] for c in every), reverse=True)[:50]
    assert [c["ngay_chi_trong_yeu"] for c in first("ngay_chi_trong_yeu", True)] == latest
    earliest = sorted(c["ngay_chi_trong_yeu"] for c in every if c["ngay_chi_trong_yeu"])[:50]
    assert [c["ngay_chi_trong_yeu"] for c in first("ngay_chi_trong_yeu", False)] == earliest
    assert first("sme_id", True)[0]["sme_id"] == max(c["sme_id"] for c in every)
    # Đ sorts with D, so the last name is not one that merely starts a word with Đ.
    names = [c["ten_doanh_nghiep"] for c in first("ten_doanh_nghiep", False)]
    assert names == sorted(names, key=cases._sort_key)
    assert cases._sort_key("Công ty Đông") < cases._sort_key("Công ty Em")


def test_documents_eta_and_handoff_run_through_the_rm_queue_and_survive_a_restart(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME1091/consent", json=CONSENT)
    client.post("/api/cases/SME0071/consent", json=CONSENT)
    queue = client.get("/api/cases/queue").json()
    # SME0071 must answer by 14/12, SME1091 by 22/12: the nearer deadline comes first.
    assert [(i["sme_id"], i["processing_deadline"]) for i in queue["items"]][:2] == [
        ("SME0071", "2026-12-14"),
        ("SME0071", "2026-12-14"),
    ]
    # Both cases wait on a supplier's answer to a deferral, and SME1091 also on a buyer's to paying early.
    assert queue["counts"] == {"duyet": 2, "nhap_eta": 2, "xac_nhan_gia_han": 2, "xac_nhan_thu_som": 1}
    assert queue["unreadable"] == []
    ask = next(i for i in queue["items"] if i["kind"] == "xac_nhan_thu_som")
    assert ask["text"] == "Hỏi người mua về thanh toán sớm hóa đơn AR-SME1091-0061 và ghi phản hồi · Hạn 17/12/2026"
    plan = client.post(
        "/api/cases/SME1091/partner-responses", json={"action": "N02", "response": "dong_y", "note": "Bên mua đồng ý"}
    ).json()["plan"]
    # N02 closes SME1091's whole need by 17/12, before the 19/12 payment: it becomes the plan (DR-08).
    assert (plan["main_plan"], plan["action"], plan["evidence_id"]) == ("phi_tin_dung", "N02", "EV-SME1091-F1-H03")
    assert next(r for r in plan["responses"] if r["action"] == "N02")["note"] == "Bên mua đồng ý"
    # Each row carries the conclusion the case page shows, with the D record it comes from.
    decision = client.get("/api/cases/SME1091").json()["evaluation"]["decision"]
    row = next(i for i in queue["items"] if i["sme_id"] == "SME1091")
    assert (row["outcome"], row["outcome_evidence_id"]) == ("tai_tro_thieu_hut", decision["evidence_id"])
    assert sum(queue["outcomes"].values()) == 2 and queue["outcomes"]["tai_tro_thieu_hut"] >= 1

    sign_in(client, "kh-sme1091")
    case = client.post("/api/cases/SME1091/documents/dk_kd", json={"status": "da_co", "note": "Bản sao"}).json()
    assert next(d for d in case["documents"] if d["code"] == "dk_kd")["status"] == "cho_xac_minh"
    r = client.post("/api/cases/SME1091/verifications", json={"item": "dk_kd", "result": "dat"})
    assert r.status_code == 409 and "cần vai trò Quản lý quan hệ khách hàng" in r.json()["detail"]
    sign_in(client, "rm-01")
    assert {
        "kind": "xac_minh",
        "item": "dk_kd",
        "text": "Xác minh Giấy chứng nhận đăng ký doanh nghiệp · Hạn 22/12/2026",
    } in [{k: i[k] for k in ("kind", "item", "text")} for i in client.get("/api/cases/queue").json()["items"]]
    case = client.get("/api/cases/SME1091").json()
    assert case["document_counts"]["cho_xac_minh"] == 1
    assert sum(case["document_counts"].values()) == len(case["documents"])
    pending = "Giấy chứng nhận đăng ký doanh nghiệp: khách đã báo có, chờ xác minh"
    assert {"kind": "giay_to", "text": pending} in case["uncertainties"]
    assert {
        "kind": "eta",
        "text": "Chưa có ngày tín dụng dự kiến phản hồi, nên chưa xác định được khả năng có vốn trước hạn thanh toán",
    } in case["uncertainties"]
    # As the data package records it on 03/12/2026.
    assert case["profile"] == {
        "data_date": "2026-12-03",
        "main_bank": "VPBank",
        "existing_debt": 9_368_001_000,
        "total_limit": 9_502_260_000,
        "unused_limit": 134_259_000,
        "banks": ["VPBank"],
    }
    assert case["handoff"]["conditions_met"] == sum(
        case["handoff"][k] for k in ("product", "repayment_source", "documents")
    )
    # The list filters by scope and by the state the case's log ends in.
    assert len(client.get("/api/cases", params={"scope": "chi_vpbank", "limit": 1000}).json()) == 350
    assert {c["sme_id"] for c in client.get("/api/cases", params={"state": "cho_duyet", "limit": 1000}).json()} == {
        "SME0071",
        "SME1091",
    }
    eta = client.post("/api/cases/SME1091/eta", json={"response_eta": "2026-12-23"}).json()["eta"]
    assert (eta["evidence_id"], eta["timing"]) == ("EV-SME1091-F2-H01", "du_phong_song_song")
    # Why 22/12 is the latest response for a 19/12 payment: 7 days the customer bridges, less 4 to disburse.
    assert (eta["deadline"], eta["bridge_days"], eta["disburse_days"]) == ("2026-12-19", 7, 4)
    assert client.get("/api/cases/SME1091/evidence/EV-SME1091-F2-H01").json()["inputs"]["response_eta"] == "2026-12-23"

    missing = client.get("/api/cases/SME1091").json()["handoff"]["missing_documents"]
    for code in [*missing, "nguon_tra_no"]:
        case = client.post("/api/cases/SME1091/verifications", json={"item": code, "result": "dat"}).json()
    assert case["level"] == 3 and case["handoff"]["ready"] and case["rereviews"][-1]["after"] == 3
    assert client.post("/api/cases/SME1091/handoff").status_code == 409  # the customer has no advice yet
    # The buyer agreed after the draft was written, so it is redrafted to lead with that before approval.
    client.post("/api/cases/SME1091/return", json={"comment": "Bên mua đã đồng ý trả sớm"})
    client.post("/api/cases/SME1091/draft")
    client.post("/api/cases/SME1091/approve", json={})
    client.post("/api/cases/SME1091/send")
    package = client.post("/api/cases/SME1091/handoff").json()
    assert package["level"] == 3 and package["handoff"]["handed_off_current"]
    assert package["eta"]["evidence_id"] == "EV-SME1091-F2-H01" and package["need"]["evidence_id"] == "EV-SME1091-C04"
    assert "ten_doanh_nghiep" not in json.dumps(package)

    restart()
    assert client.get("/api/cases/SME1091/handoff").json() == package
    sign_in(client, "kh-sme1091")
    own = client.get("/api/cases/SME1091").json()
    assert own["customer_advice"]["next_update"] == "2026-12-23" and own["handoff"] is None
    assert client.get("/api/cases/SME1091/handoff").status_code == 403


def test_seed_logs_each_sample_once_and_resets_only_a_stale_log(client, tmp_path):
    assert seed.samples() == 0
    states = {sme_id: state for sme_id, state, _ in cases.case_store().latest()}
    assert states == dict.fromkeys(seed.SAMPLE_CASES, "cho_duyet")
    logged = {sme_id: len(cases.case_store().entries(sme_id)) for sme_id in seed.SAMPLE_CASES}
    assert seed.samples() == 0  # a second run leaves every sample as it is
    assert logged == {sme_id: len(cases.case_store().entries(sme_id)) for sme_id in seed.SAMPLE_CASES}

    # Every case is on this rule set: --if-stale keeps the log.
    path = tmp_path / "app.sqlite"
    seed.reset(path, if_stale=True)
    assert path.exists() and not list(tmp_path.glob("app.*.sqlite"))

    # A case computed under an earlier rule set would refuse to replay: the log is moved aside, not deleted.
    old = tmp_path / "old" / "app.sqlite"
    old.parent.mkdir()
    with closing(sqlite3.connect(old)) as con, con:
        con.executescript(SCHEMA)
        con.execute(
            "INSERT INTO audit_log VALUES (2, 'SME0030', 'run_engine', 'rule-engine', 'system', 'da_dong_y',"
            " 'da_tinh', 1, ?, '[]', '2026-12-18T00:00:00+00:00')",
            (json.dumps({"rule_set_version": "0.6.0"}),),
        )
    seed.reset(old, if_stale=True)
    [backup] = old.parent.glob("app.*.sqlite")
    assert not old.exists() and seed.stale_versions(backup) == {"0.6.0"}


def test_the_mock_reads_an_english_discount_rate_wherever_it_stands():
    for question, share in (
        ("What if the buyer pays early at a 20% annual discount?", None),
        ("What if the buyer pays 50% early for a discount of 20%?", "50"),
        ("What if a 20% discount gets 50% of the invoice paid early?", "50"),
    ):
        args = assistant.mock_whatif(question.lower())
        assert (args["discount_annual_pct"], args.get("share_pct")) == ("20", share), question


def test_a_reader_in_english_gets_an_english_draft_and_answer_that_survive_a_restart(client):
    english = {"X-Lang": "en"}
    sign_in(client, "rm-01")
    case = client.post("/api/cases/SME0009/consent", json=CONSENT, headers=english).json()
    assert case["state"] == "cho_duyet" and case["draft"]["lang"] == "en" and all(c["passed"] for c in case["checks"])
    assert case["draft"]["text"].startswith("## Why your business is short of cash")
    assert "5,306,000,000" in "".join(s["text"] for s in case["draft"]["segments"])
    # The RM's edit stays in the draft's language, whatever the RM's interface says, and is checked in it.
    claim = case["draft"]["text"] + " The loan has been approved."
    assert client.post("/api/cases/SME0009/approve", json={"text": claim}).status_code == 409
    edited = case["draft"]["text"] + " Please call us."
    assert client.post("/api/cases/SME0009/approve", json={"text": edited}).status_code == 200
    assert client.post("/api/cases/SME0009/send").status_code == 200

    asked = client.post(
        "/api/cases/SME0009/ask", json={"question": "What is the lowest balance?"}, headers=english
    ).json()["answer"]
    assert asked["passed"] and asked["lang"] == "en" and "The lowest balance is" in asked["text"]
    vietnamese = client.post("/api/cases/SME0009/ask", json={"question": "Số dư thấp nhất?"}).json()["answer"]
    assert vietnamese["lang"] == "vi" and "Số dư thấp nhất là" in vietnamese["text"]

    before = client.get("/api/cases/SME0009").json()
    restart()
    assert client.get("/api/cases/SME0009").json() == before
    sign_in(client, "kh-sme0009")
    advice = client.get("/api/cases/SME0009").json()["customer_advice"]
    assert advice["lang"] == "en" and "5,306,000,000 VND" in advice["advice"] and "Please call us." in advice["advice"]
