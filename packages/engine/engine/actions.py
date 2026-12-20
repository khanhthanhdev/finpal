"""N rules: non-credit actions, each tied to a named document and re-run through C01 and C04.

The weekly forecast is a run rate plus one-off items. Only the largest candidate document is
considered, and only when its amount shows in its week's flow above the case's lowest week,
the run-rate floor; routine bills are inside the run rate and moving them would move nothing.
Every action needs a counterparty to agree, so the advice built on it is conditional; the D
rules still decide on the forecast as it is, and O07 makes the draft show every action.

Each N rule records one evidence entry on every run. When it finds no action, the entry says so,
`applies` false, with the reason from SKIP_REASONS, so the RM can see why a route is not offered.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from typing import Any

from . import params
from .cashflow import CashPosition, balance_path, need_for
from .data import CaseData, num
from .evidence import Ledger

# Why an N rule found no action, by rule.
SKIP_REASONS = {
    "N01": (
        "khong_thieu_von",  # no capital need, so nothing to defer
        "khong_co_hoa_don_den_han",  # no open supplier bill due by the lowest week
        "nam_trong_chi_thuong_xuyen",  # the bill sits inside the run-rate outflow; moving it moves nothing
        "khong_giam_nhu_cau",  # deferring it would not lower the need
    ),
    "N02": (
        "khong_thieu_von",
        "khong_co_hoa_don_da_xac_nhan",  # no buyer-confirmed invoice due after the shortage begins
        "nam_trong_thu_thuong_xuyen",  # the invoice sits inside the run-rate inflow
        "khong_giam_nhu_cau",
    ),
    "N03": ("khong_lo_van_hanh",),  # gross margin covers operating cost
}


def _skip(ledger: Ledger, rule_id: str, reason: str, inputs: dict[str, Any]) -> None:
    assert reason in SKIP_REASONS[rule_id]
    ledger.add(rule_id, inputs, {"applies": False, "reason": reason})


@dataclass(frozen=True)
class Action:
    rule_id: str
    document: str | None
    counterparty: str | None
    amount: int
    from_date: date | None
    to_date: date | None
    cost: int | None  # None: the data holds no price for it
    need_after: int | None
    evidence: str


def _week_of(data: CaseData, day: date) -> int | None:
    """Forecast week holding a date; dates before week 1 fall in week 1, after week 26 in none."""
    if day < data.weeks[0].start:
        return 1
    return next((w.week for w in data.weeks if w.start <= day <= w.end), None)


def _need_after_move(
    data: CaseData, cash: CashPosition, side: str, amount: int, src: int, dst: int | None
) -> tuple[list[int], int, int]:
    """C01 and C04 rerun with one document moved: the 26 balances, the lowest, the need."""
    flows = {"in": [w.inflow for w in data.weeks], "out": [w.outflow for w in data.weeks]}
    flows[side][src - 1] -= amount
    if dst is not None:
        flows[side][dst - 1] += amount
    balances = balance_path(num(data.case, "tien_kha_dung_vnd"), flows["in"], flows["out"])
    lowest = min(balances)
    return balances, lowest, need_for(lowest, cash.buffer)


def _share_of(amount: int, share: Decimal) -> int:
    return int((Decimal(amount) * share).quantize(Decimal(1), ROUND_HALF_UP))


def _method(name: str, value: Any, assumed: dict[str, Any] | None) -> dict[str, Any]:
    """The inputs naming the method's assumptions: the parameter, or a what-if's assumptions as given."""
    return {f"scenario.{k}": v for k, v in assumed.items()} if assumed is not None else {f"params.{name}": value}


def _supplier_deferral(
    data: CaseData,
    cash: CashPosition,
    ledger: Ledger,
    days: int = params.SUPPLIER_EXTENSION_DAYS,
    share: Decimal = Decimal(1),
    assumed: dict[str, Any] | None = None,
) -> Action | None:
    """N01: ask the supplier of the bill behind the shortage for more time.

    days and share (the part of the bill deferred) are the method's assumptions. A what-if
    scenario (engine.scenarios) passes the RM's in assumed, as it logs them: they are then
    recorded in inputs and output, and the result is recorded even when the need does not fall.
    """
    need_input = {f"{cash.evidence['C04']}.need": cash.need}
    if cash.need == 0:
        _skip(ledger, "N01", "khong_thieu_von", need_input)
        return None
    outflows = [w.outflow for w in data.weeks]
    floor = min(outflows)
    due_by_trough = [
        b for b in data.payables if (_week_of(data, date.fromisoformat(b["han_thanh_toan"])) or 99) <= cash.lowest_week
    ]
    bill = max(due_by_trough, key=lambda b: b["con_lai_vnd"], default=None)
    if bill is None:
        _skip(ledger, "N01", "khong_co_hoa_don_den_han", {**need_input, "lowest_week": cash.lowest_week})
        return None
    due = date.fromisoformat(bill["han_thanh_toan"])
    week = _week_of(data, due)
    amount = bill["con_lai_vnd"]
    bill_inputs = {
        "accounts_payable.bill_id": bill["bill_id"],
        "accounts_payable.con_lai_vnd": amount,
        f"weekly_cashflow_forecast.tuan_{week}.chi_ky_vong_vnd": outflows[week - 1],
        "lowest_weekly_outflow": floor,
    }
    if outflows[week - 1] - floor < amount:
        _skip(ledger, "N01", "nam_trong_chi_thuong_xuyen", {**need_input, **bill_inputs})
        return None
    new_due = due + timedelta(days=days)
    new_week = _week_of(data, new_due)
    moved = _share_of(amount, share)
    balances, lowest, need = _need_after_move(data, cash, "out", moved, week, new_week)
    if need >= cash.need and assumed is None:
        _skip(ledger, "N01", "khong_giam_nhu_cau", {**need_input, **bill_inputs, "need_after": need})
        return None
    evidence = ledger.add(
        "N01",
        {
            "accounts_payable.bill_id": bill["bill_id"],
            "accounts_payable.han_thanh_toan": bill["han_thanh_toan"],
            "accounts_payable.con_lai_vnd": amount,
            f"weekly_cashflow_forecast.tuan_{week}.chi_ky_vong_vnd": outflows[week - 1],
            "lowest_weekly_outflow": floor,
            **_method("SUPPLIER_EXTENSION_DAYS", days, assumed),
            f"{cash.evidence['C04']}.need": cash.need,
        },
        {
            "applies": True,
            "document": bill["bill_id"],
            "supplier": bill["supplier_id"],
            "amount": moved,
            "from_date": due.isoformat(),
            "to_date": new_due.isoformat(),
            # C01 with the bill moved: the balance line if the supplier agrees.
            "balances_after": balances,
            "lowest_after": lowest,
            "need_after": need,
            "need_reduction": cash.need - need,
            **(assumed or {}),
        },
    )
    return Action("N01", bill["bill_id"], bill["supplier_id"], moved, due, new_due, None, need, evidence)


def _early_collection(
    data: CaseData,
    cash: CashPosition,
    ledger: Ledger,
    share: Decimal = Decimal(1),
    rate: Decimal = params.EARLY_PAYMENT_DISCOUNT_ANNUAL,
    assumed: dict[str, Any] | None = None,
) -> Action | None:
    """N02: ask the buyer of a confirmed invoice due after the shortage begins to pay early.

    share (the part of the invoice collected early) and rate (the annual discount) are the
    method's assumptions; assumed works as in N01.
    """
    need_input = {f"{cash.evidence['C04']}.need": cash.need}
    if cash.need == 0:
        _skip(ledger, "N02", "khong_thieu_von", need_input)
        return None
    inflows = [w.inflow for w in data.weeks]
    floor = min(inflows)
    start_week = cash.first_below_buffer_week
    target = max(data.weeks[start_week - 1].start, data.evaluation_date)
    late = [
        r
        for r in data.receivables
        if r["xac_nhan_cong_no"] == "1"
        and (_week_of(data, date.fromisoformat(r["ngay_thu_du_kien"])) or 0) > start_week
    ]
    invoice = max(late, key=lambda r: r["con_lai_vnd"], default=None)
    start_input = {f"{cash.evidence['C04']}.first_below_buffer_week": start_week}
    if invoice is None:
        _skip(ledger, "N02", "khong_co_hoa_don_da_xac_nhan", {**need_input, **start_input})
        return None
    expected = date.fromisoformat(invoice["ngay_thu_du_kien"])
    week = _week_of(data, expected)
    amount = invoice["con_lai_vnd"]
    invoice_inputs = {
        "accounts_receivable.invoice_id": invoice["invoice_id"],
        "accounts_receivable.con_lai_vnd": amount,
        f"weekly_cashflow_forecast.tuan_{week}.thu_ky_vong_vnd": inflows[week - 1],
        "lowest_weekly_inflow": floor,
    }
    if inflows[week - 1] - floor < amount:
        _skip(ledger, "N02", "nam_trong_thu_thuong_xuyen", {**need_input, **invoice_inputs})
        return None
    moved = _share_of(amount, share)
    _, lowest, need = _need_after_move(data, cash, "in", moved, week, start_week)
    if need >= cash.need and assumed is None:
        _skip(ledger, "N02", "khong_giam_nhu_cau", {**need_input, **invoice_inputs, "need_after": need})
        return None
    days = (expected - target).days
    cost = int((Decimal(moved) * rate * days / 365).quantize(Decimal(1), ROUND_HALF_UP))
    evidence = ledger.add(
        "N02",
        {
            "accounts_receivable.invoice_id": invoice["invoice_id"],
            "accounts_receivable.ngay_thu_du_kien": invoice["ngay_thu_du_kien"],
            "accounts_receivable.con_lai_vnd": amount,
            "accounts_receivable.xac_nhan_cong_no": invoice["xac_nhan_cong_no"],
            "customers.la_anchor": invoice["la_anchor"],
            f"weekly_cashflow_forecast.tuan_{week}.thu_ky_vong_vnd": inflows[week - 1],
            "lowest_weekly_inflow": floor,
            f"{cash.evidence['C04']}.first_below_buffer_week": start_week,
            **_method("EARLY_PAYMENT_DISCOUNT_ANNUAL", str(rate), assumed),
        },
        {
            "applies": True,
            "document": invoice["invoice_id"],
            "customer": invoice["customer_id"],
            "anchor_customer": invoice["la_anchor"] == "1",
            "amount": moved,
            "from_date": expected.isoformat(),
            "to_date": target.isoformat(),
            "days_earlier": days,
            "cost": cost,
            "lowest_after": lowest,
            "need_after": need,
            "need_reduction": cash.need - need,
            **(assumed or {}),
        },
    )
    return Action("N02", invoice["invoice_id"], invoice["customer_id"], moved, expected, target, cost, need, evidence)


def _operating_gap(data: CaseData, ledger: Ledger) -> Action | None:
    """N03: the monthly cost cut or margin gain that stops operating losses."""
    case = data.case
    margin = Decimal(case["loi_nhuan_gop_pct"])
    opex_ratio = Decimal(case["chi_phi_van_hanh_tren_doanh_thu"])
    if margin >= opex_ratio:
        inputs = {
            "working_capital_cases.loi_nhuan_gop_pct": str(margin),
            "working_capital_cases.chi_phi_van_hanh_tren_doanh_thu": str(opex_ratio),
        }
        _skip(ledger, "N03", "khong_lo_van_hanh", inputs)
        return None
    revenue = num(case, "doanh_thu_12_thang_vnd")
    opex = num(case, "chi_phi_van_hanh_thang_vnd")
    gap = int(((opex_ratio - margin) * revenue / 12 / 1000).quantize(Decimal(1), ROUND_CEILING)) * 1000
    largest = data.recurring[0] if data.recurring else None
    evidence = ledger.add(
        "N03",
        {
            "working_capital_cases.loi_nhuan_gop_pct": str(margin),
            "working_capital_cases.chi_phi_van_hanh_tren_doanh_thu": str(opex_ratio),
            "working_capital_cases.doanh_thu_12_thang_vnd": revenue,
            "working_capital_cases.chi_phi_van_hanh_thang_vnd": opex,
        },
        {
            "applies": True,
            "monthly_gap": gap,
            "share_of_operating_cost": str((Decimal(gap) / opex).quantize(Decimal("0.0001"))),
            "largest_recurring_cost": largest["ten"] if largest else None,
            "largest_recurring_cost_amount": largest["so_tien_moi_ky_vnd"] if largest else None,
        },
    )
    return Action("N03", None, None, gap, None, None, None, None, evidence)


def propose_actions(data: CaseData, cash: CashPosition, ledger: Ledger) -> list[Action]:
    actions = [
        _supplier_deferral(data, cash, ledger),
        _early_collection(data, cash, ledger),
        _operating_gap(data, ledger),
    ]
    return [a for a in actions if a is not None]
