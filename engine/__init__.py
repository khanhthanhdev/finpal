"""Rule engine: computes every figure and conclusion of one advisory case, with evidence.

Order is fixed: C (cash), E (eligibility), P (pricing), D (decision). Each rule reads only
the data package and results of earlier groups, and records one evidence entry per run.
"""

from __future__ import annotations

from dataclasses import dataclass

from .cashflow import CashPosition, compute_cash_position
from .data import CaseData, DataStore
from .decision import Decision, decide
from .eligibility import ProductEligibility, evaluate_eligibility
from .evidence import Ledger
from .params import RULE_SET_VERSION
from .pricing import Offer, price_offers


@dataclass(frozen=True)
class CaseResult:
    data: CaseData
    cash: CashPosition
    eligibility: list[ProductEligibility]
    offers: list[Offer]
    decision: Decision
    missing_documents: list[dict]
    ledger: Ledger


def evaluate_case(store: DataStore, sme_id: str) -> CaseResult:
    data = store.load_case(sme_id)
    ledger = Ledger(data.case_id, data.case["ngay_danh_gia"])
    cash = compute_cash_position(data, ledger)
    eligibility = evaluate_eligibility(data, store.products(), ledger)
    offers = price_offers(data, cash, eligibility, ledger) if cash.need > 0 else []
    decision = decide(data, cash, eligibility, offers, ledger)
    missing = [d for d in data.documents if d["trang_thai"] == "thieu"]
    return CaseResult(data, cash, eligibility, offers, decision, missing, ledger)


__all__ = ["CaseResult", "DataStore", "RULE_SET_VERSION", "evaluate_case"]
