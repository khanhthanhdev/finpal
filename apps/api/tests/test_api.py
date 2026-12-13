import pytest
from fastapi.testclient import TestClient

from api import cases
from api.main import app
from engine import DataStore, evaluate_case


@pytest.fixture
def client():
    cases._cases.clear()
    with TestClient(app) as c:
        yield c


def sign_in(client, user_id):
    assert client.post("/api/session", json={"user_id": user_id}).status_code == 200


def test_routes_need_a_session(client):
    assert client.get("/api/cases/SME0009").status_code == 401


def test_customer_opens_only_their_own_case_and_sees_no_figures(client):
    sign_in(client, "rm-01")
    client.post("/api/cases/SME0009/consent", json={"cic": True, "customer_data": True})
    sign_in(client, "kh-sme0009")
    own = client.get("/api/cases/SME0009").json()
    assert own["state"] == "da_tinh" and own["cash"] is None and own["allowed_events"] == []
    assert client.get("/api/cases/SME1091").status_code == 404
    assert [c["sme_id"] for c in client.get("/api/cases").json()] == ["SME0009"]
    assert client.get("/api/cases/SME0009/audit").status_code == 403


def test_only_the_rm_records_consent_and_a_refusal_is_logged(client):
    sign_in(client, "td-01")
    r = client.post("/api/cases/SME0009/consent", json={"cic": True, "customer_data": True})
    assert r.status_code == 409 and "needs role rm" in r.json()["detail"]
    case = client.get("/api/cases/SME0009").json()
    assert case["state"] == "moi_tao" and case["allowed_events"] == []
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["role"], e["accepted"]) for e in log] == [("record_consent", "tham_dinh", False)]


def test_consent_runs_the_engine_and_figures_trace_to_evidence(client):
    sign_in(client, "rm-01")
    assert client.get("/api/cases/SME0009").json()["allowed_events"] == ["record_consent"]
    case = client.post("/api/cases/SME0009/consent", json={"cic": True, "customer_data": True}).json()
    expected = evaluate_case(DataStore(), "SME0009").cash
    cash = case["cash"]
    # submit_draft belongs to the agent, so the RM has no event to fire until a draft exists.
    assert case["state"] == "da_tinh" and case["allowed_events"] == []
    assert (cash["factual_deficit"], cash["need"], cash["buffer"]) == (expected.factual_deficit, expected.need, expected.buffer)
    assert [w["balance"] for w in cash["weeks"]] == list(expected.balances)
    evidence = client.get(f"/api/cases/SME0009/evidence/{cash['evidence']['C02']}").json()
    assert evidence["output"]["factual_deficit"] == expected.factual_deficit
    log = client.get("/api/cases/SME0009/audit").json()
    assert [(e["event"], e["actor"], e["to_state"]) for e in log] == [
        ("record_consent", "rm-01", "da_dong_y"),
        ("run_engine", "rule-engine", "da_tinh"),
    ]
