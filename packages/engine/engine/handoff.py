"""H rules: where the case stands after the advice, against the payment deadline and the handoff.

H01 (BR-35; Decision Rules DR-03, DR-12, DR-13) compares the response ETA the RM records with the
latest response that still gets the chosen offer's money in before the critical payment. H02
(BR-36; DR-01, DR-02, DR-05, DR-06) checks the three conditions for handing the case to appraisal
and gives its intake level. H03 (BR-07; DR-08) names the main plan: a non-credit action the
counterparty agreed to, that lands in time and covers the whole need, else the D rules' loan.

All three run once with the engine, before anyone has recorded anything, and again in a ledger of
their own each time the RM records a fact they read (engine.workflow). They read the engine's
earlier results and those facts only; they change no figure and no conclusion of C to V.
"""

from __future__ import annotations

from datetime import date, timedelta

from .actions import Action
from .cashflow import CashPosition
from .data import CaseData, num
from .decision import Decision
from .evidence import Ledger
from .pricing import days_to_critical

# What the RM verifies (BR-34): a document of the case's checklist by its code, or the repayment
# source of the chosen offer (DR-04).
REPAYMENT_SOURCE = "nguon_tra_no"
# The existing credit line an offer draws on: the RM checks with the lending bank that it can still be
# drawn by the amount offered. Only a case with such an offer has this item.
EXISTING_LIMIT = "han_muc_hien_huu"
VERIFIED, NOT_VERIFIED = "dat", "khong_dat"

# H01 timings, from Decision Rules DR-12 and DR-13.
NOT_APPLICABLE = "khong_ap_dung"  # no offer was chosen, so no money to wait for
LATE = "tre_han"  # P05: the chosen offer's money arrives after the critical payment anyway
UNKNOWN = "chua_xac_dinh"  # no response ETA yet
VERIFY_FIRST = "xac_minh_truoc"  # the response comes in time to verify before preparing a fallback
FALLBACK_TOO = "du_phong_song_song"  # the response comes too late: verify and prepare a fallback together

# H02 intake levels (DR-01, DR-02, DR-05). Level 1 is a case with no engine result, so H02 never gives it.
INTAKE, PRELIMINARY, HANDOFF = 1, 2, 3


def check_eta(
    data: CaseData,
    cash: CashPosition,
    decision: Decision,
    ledger: Ledger,
    *,
    response_eta: date | None = None,
    next_update: date | None = None,
) -> str:
    """H01. The latest response is the critical payment date, plus the days the customer can bridge
    on their own, less the chosen product's days to disburse: P05's on-time test, moved to the day the
    credit contact answers. The processing deadline the RM queue shows is that date, or the critical
    payment date when no offer was chosen."""
    chosen = decision.chosen
    deadline, basis, days = None, None, None
    if cash.need > 0:
        days, basis = days_to_critical(data, cash)
        deadline = data.evaluation_date + timedelta(days=days)
    # The critical obligation: of the open supplier bills due on the critical payment date, the largest,
    # the first by bill id on a tie. Every case in the data package with that date has at least one.
    critical = data.case["ngay_chi_trong_yeu"] or None
    due = [b for b in data.payables if b["han_thanh_toan"] == critical]
    bill = max(due, key=lambda b: b["con_lai_vnd"], default=None)
    inputs = {
        "working_capital_cases.ngay_danh_gia": data.evaluation_date.isoformat(),
        "working_capital_cases.ngay_chi_trong_yeu": critical,
        "accounts_payable.due_on_critical_date": {b["bill_id"]: b["con_lai_vnd"] for b in due},
        "deadline_basis": basis,
        f"{cash.evidence['C04']}.need": cash.need,
        f"{decision.evidence}.product": chosen.product_id if chosen else None,
        "response_eta": response_eta.isoformat() if response_eta else None,
        "next_update": next_update.isoformat() if next_update else None,
    }
    latest = funds_after = None
    if chosen is None:
        timing = NOT_APPLICABLE
    else:
        disburse = num(chosen.product, "so_ngay_giai_ngan")
        bridge = num(data.case, "so_ngay_co_the_tu_xoay")
        inputs |= {
            "financing_products.so_ngay_giai_ngan": disburse,
            "working_capital_cases.so_ngay_co_the_tu_xoay": bridge,
            f"{chosen.evidence['P02']}.disbursement_date": chosen.disbursement_date.isoformat(),
            chosen.evidence["P05"]: chosen.on_time,
        }
        latest = deadline + timedelta(days=bridge - disburse)
        if response_eta is not None:
            funds_after = response_eta + timedelta(days=disburse)
        if not chosen.on_time:
            timing = LATE
        elif response_eta is None:
            timing = UNKNOWN
        else:
            timing = VERIFY_FIRST if response_eta <= latest else FALLBACK_TOO
    return ledger.add(
        "H01",
        inputs,
        {
            "deadline": _iso(deadline),
            # Counted from the data date, not today, so the record replays the same.
            "days_to_deadline": days,
            "critical_bill": bill["bill_id"] if bill else None,
            "critical_bill_supplier": bill["supplier_id"] if bill else None,
            "critical_bill_amount": bill["con_lai_vnd"] if bill else None,
            "bills_due_on_critical_date": len(due),
            "latest_response": _iso(latest),
            "processing_deadline": _iso(latest or deadline),
            "response_eta": _iso(response_eta),
            "funds_eta": _iso(chosen.disbursement_date) if chosen else None,  # P02, as DQ-11 decided
            "funds_after_response": _iso(funds_after),
            "next_update": _iso(next_update or response_eta),
            "timing": timing,
        },
    )


def _iso(d: date | None) -> str | None:
    return d.isoformat() if d else None


def check_handoff(
    data: CaseData, decision: Decision, ledger: Ledger, *, verifications: dict[str, str] | None = None
) -> str:
    """H02. The case goes to appraisal (level 3) only when all three conditions hold (DR-05); any
    missing one keeps it at level 2 (DR-06).

    - Product: D chose an offer, which passed every E rule of Appendix A; an offer drawing on an
      existing line also needs the RM not to have found the line short (EXISTING_LIMIT).
    - Repayment source: the offer's P02 source is a dated receivable, order or harvest, and the RM
      verified it (DR-04). Cash flow coming back is no document, so it stays an exception for credit.
    - Documents: every P09 document of the offer is verified by the RM, or on file in the credit
      file and not found wanting by the RM.
    """
    verifications = verifications or {}
    chosen = decision.chosen
    # An offer on an existing line stands as a product only while the RM has not found the line short.
    draws_on_limit = chosen is not None and chosen.product["nguon_tai_san"] == EXISTING_LIMIT
    limit_ok = not (draws_on_limit and verifications.get(EXISTING_LIMIT) == NOT_VERIFIED)
    source = chosen.repayment_source if chosen else None
    documented = source is not None and source["kind"] != "dong_tien_hoi_phuc"
    source_ok = documented and verifications.get(REPAYMENT_SOURCE) == VERIFIED
    missing = [
        d["code"]
        for d in (chosen.documents if chosen else ())
        if not (
            verifications.get(d["code"]) == VERIFIED
            or (d["available"] is True and verifications.get(d["code"]) != NOT_VERIFIED)
        )
    ]
    conditions = {
        "san_pham": chosen is not None and limit_ok,
        "nguon_tra_no": source_ok,
        "chung_tu": chosen is not None and not missing,
    }
    ready = all(conditions.values())
    return ledger.add(
        "H02",
        {
            f"{decision.evidence}.product": chosen.product_id if chosen else None,
            f"{chosen.evidence['P02']}.repayment_source" if chosen else "repayment_source": source,
            f"{chosen.evidence['P09']}.documents" if chosen else "documents": list(chosen.documents) if chosen else [],
            "verifications": dict(sorted(verifications.items())),
        },
        {
            **conditions,
            "repayment_source_documented": documented,
            "draws_on_existing_limit": draws_on_limit,
            "missing_documents": missing,
            "ready": ready,
            "level": HANDOFF if ready else PRELIMINARY,
        },
        passed=ready,
    )


# H03 (DR-08): a counterparty's answer to a non-credit action, as the RM records it.
PARTNER_AGREED, PARTNER_DECLINED = "dong_y", "tu_choi"
PARTNER_RESPONSES = (PARTNER_AGREED, PARTNER_DECLINED)
UNCONFIRMED = "chua_xac_nhan"
# H03 main plans: the agreed action, the D rules' loan, or no loan at all.
NON_CREDIT, LOAN, NO_LOAN = "phi_tin_dung", "khoan_vay", "khong_vay"


def check_plan(
    data: CaseData,
    decision: Decision,
    actions: list[Action],
    ledger: Ledger,
    *,
    responses: dict[str, str] | None = None,
) -> str:
    """H03. A non-credit action is the main plan when its counterparty agreed, it lands in time and it
    covers the whole need (DR-08); otherwise the plan is what D decided, so the loan stays the plan
    until then and the fallback after.

    Covering the whole need (N's need_after is 0) means the balance stays at the buffer every week.
    In time: an early collection (N02) must arrive by the critical payment date; a deferral (N01)
    moves the bill itself, so it is in time once agreed. N03 asks nobody, so it is never the plan.
    """
    responses = responses or {}
    critical = data.case["ngay_chi_trong_yeu"] or None
    rows = {}
    for a in actions:
        if a.counterparty is None:
            continue
        rows[a.rule_id] = {
            "evidence": a.evidence,
            "document": a.document,
            "response": responses.get(a.rule_id, UNCONFIRMED),
            "on_time": a.rule_id != "N02" or critical is None or a.to_date.isoformat() <= critical,
            "covers_need": a.need_after == 0,
        }
    lead = next(
        (r for r, v in rows.items() if v["response"] == PARTNER_AGREED and v["on_time"] and v["covers_need"]), None
    )
    plan = NON_CREDIT if lead else LOAN if decision.chosen else NO_LOAN
    return ledger.add(
        "H03",
        {
            f"{decision.evidence}.product": decision.chosen.product_id if decision.chosen else None,
            "working_capital_cases.ngay_chi_trong_yeu": critical,
            "actions": rows,
            "responses": dict(sorted(responses.items())),
        },
        {
            "main_plan": plan,
            "action": lead,
            "action_evidence": rows[lead]["evidence"] if lead else None,
            "pending": [r for r, v in rows.items() if v["response"] == UNCONFIRMED],
            "agreed": [r for r, v in rows.items() if v["response"] == PARTNER_AGREED],
            "declined": [r for r, v in rows.items() if v["response"] == PARTNER_DECLINED],
        },
    )
