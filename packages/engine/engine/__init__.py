"""Rule engine: computes every figure and conclusion of one advisory case, with evidence.

Order is fixed: C (cash), E (eligibility), P (pricing), N (non-credit actions), D (decision),
V (the VPBank alternative, run with D), then H (the deadline and the handoff to appraisal).
Each rule reads only the data package and results of earlier groups, and records one
evidence entry per run.
"""

from __future__ import annotations

from dataclasses import dataclass

from .actions import Action, propose_actions
from .cashflow import CashPosition, compute_cash_position
from .data import CaseData, DataStore
from .decision import Decision, decide
from .eligibility import ProductEligibility, evaluate_eligibility
from .evidence import Ledger
from .handoff import check_eta, check_handoff, check_plan
from .params import RULE_SET_VERSION
from .pricing import Offer, price_offers


@dataclass(frozen=True)
class CaseResult:
    data: CaseData
    cash: CashPosition
    eligibility: list[ProductEligibility]
    offers: list[Offer]
    actions: list[Action]
    decision: Decision
    missing_documents: list[dict]
    ledger: Ledger
    eta: str  # H01's evidence id, before anyone recorded a response ETA
    handoff: str  # H02's evidence id, before the RM verified anything
    plan: str  # H03's evidence id, before any counterparty answered


def evaluate_case(store: DataStore, sme_id: str) -> CaseResult:
    return evaluate(store.load_case(sme_id), store.products())


def evaluate(data: CaseData, products: list[dict]) -> CaseResult:
    ledger = Ledger(data.case_id, data.case["ngay_danh_gia"])
    cash = compute_cash_position(data, ledger)
    eligibility = evaluate_eligibility(data, products, ledger)
    offers = price_offers(data, cash, eligibility, ledger) if cash.need > 0 else []
    actions = propose_actions(data, cash, ledger)
    decision = decide(data, cash, eligibility, offers, ledger)
    missing = [d for d in data.documents if d["trang_thai"] == "thieu"]
    eta = check_eta(data, cash, decision, ledger)
    handoff = check_handoff(data, decision, ledger)
    plan = check_plan(data, decision, actions, ledger)
    return CaseResult(data, cash, eligibility, offers, actions, decision, missing, ledger, eta, handoff, plan)


__all__ = ["RULE_SET_VERSION", "CaseResult", "DataStore", "evaluate", "evaluate_case"]
