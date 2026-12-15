import json
import sqlite3
from xml.etree import ElementTree

import pytest
from api import agent, cases
from api.main import app
from api.settings import settings
from api.store import CaseStore
from engine import DataStore, evaluate_case
from fastapi.testclient import TestClient
from pydantic_ai import ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel

CONSENT = {"cic": True, "customer_data": True}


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


def test_customer_opens_only_their_own_case_and_sees_no_figures(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    sign_in(client, "kh-sme0009")
    own = client.get("/api/cases/SME0009").json()
    assert own["state"] == "cho_duyet" and own["allowed_events"] == []
    assert own["cash"] is None and own["draft"] is None and own["checks"] == []
    assert client.get("/api/cases/SME1091").status_code == 404
    assert [c["sme_id"] for c in client.get("/api/cases").json()] == ["SME0009"]
    assert client.get("/api/cases/SME0009/audit").status_code == 403


def test_only_the_rm_records_consent_and_a_refusal_is_logged(client):
    sign_in(client, "td-01")
    r = client.post("/api/cases/SME0009/consent", json=CONSENT)
    assert r.status_code == 409 and "needs role rm" in r.json()["detail"]
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "moi_tao" and case["allowed_events"] == []
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["role"], e["accepted"]) for e in log] == [("record_consent", "tham_dinh", False)]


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


@pytest.mark.parametrize("sme_id", ["SME0009", "SME1091", "SME0007", "SME1320"])
def test_the_agent_drafts_and_the_draft_reaches_rm_review(client, sme_id):
    sign_in(client, "rm-01")
    case = client.post(f"/api/cases/{sme_id}/consent", json=CONSENT).json()
    assert case["state"] == "cho_duyet" and case["allowed_events"] == ["approve", "return", "close"]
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
        cases, "write_draft", lambda r: agent.write_draft(r, FunctionModel(stubborn, model_name="stubborn"))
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
    monkeypatch.setattr(cases, "template_draft", lambda r: (agent._draft(r, BAD_TEXT), agent.template_draft(r)[1]))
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


def test_a_model_outage_keeps_the_case_computed_until_the_rm_asks_again(client, monkeypatch):
    def outage(result):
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


def test_the_customer_reads_the_advice_only_after_the_rm_approves(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    sign_in(client, "kh-sme0009")
    waiting = client.get("/api/cases/SME0009").json()
    assert waiting["customer_advice"] is None and waiting["evaluation"] is None
    r = client.post("/api/cases/SME0009/approve", json={})
    assert r.status_code == 409 and "needs role rm" in r.json()["detail"]

    sign_in(client, "td-01")
    assert client.post("/api/cases/SME0009/approve", json={}).status_code == 409
    sign_in(client, "rm-01")
    approved = client.post("/api/cases/SME0009/approve", json={}).json()
    assert approved["state"] == "da_duyet" and approved["allowed_events"] == ["reopen"]
    assert approved["draft"]["edited_by_rm"] is False

    sign_in(client, "kh-sme0009")
    own = client.get("/api/cases/SME0009").json()
    advice = own["customer_advice"]
    result = evaluate_case(DataStore(), "SME0009")
    assert advice["product_id"] == result.decision.chosen.product_id
    # Figures are rendered from the ledger: no placeholder is left, and the need reads as an amount.
    assert "{{" not in advice["advice"] and f"{result.cash.need:,}".replace(",", ".") in advice["advice"]
    assert "không phải quyết định cấp tín dụng" in advice["notice"]
    assert advice["missing_documents"] == [d["ten_ho_so"] for d in result.missing_documents]
    # The working figures, the checks and the audit log stay with the staff.
    assert own["cash"] is None and own["evaluation"] is None and own["draft"] is None and own["checks"] == []

    sign_in(client, "rm-01")
    assert [(e["event"], e["role"], e["accepted"]) for e in client.get("/api/cases/SME0009/audit").json()][-3:] == [
        ("approve", "khach_hang", False),
        ("approve", "tham_dinh", False),
        ("approve", "rm", True),
    ]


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
    sign_in(client, "kh-sme1091")
    assert client.get("/api/cases/SME1091").json()["customer_advice"]["advice"].endswith("kế toán trưởng.")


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


def test_the_rm_reopens_an_approved_case_and_the_customer_stops_seeing_it(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json=CONSENT)
    client.post("/api/cases/SME0009/approve", json={})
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
    assert md.text.startswith("# Tư vấn vốn lưu động") and "(http://testserver/login)" in md.text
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
