"""D rules: the case's conclusion, first matching rule wins. V01: the VPBank alternative."""

from __future__ import annotations

import statistics
from dataclasses import dataclass
from decimal import Decimal
from itertools import pairwise

from . import params
from .cashflow import CashPosition
from .data import CaseData, num
from .eligibility import ProductEligibility
from .evidence import Ledger
from .pricing import Offer

OUTCOMES = {
    "D01": "khong_can_von",
    "D02": "khong_nen_vay_thieu_hut_co_cau",
    "D03": "xu_ly_truoc_khi_vay",
    "D04": "khong_nen_vay_khong_nguon_tra_no",
    "D05": "tai_tro_thieu_hut",
    "D06": "tai_tro_mot_phan_va_von_chu",
    "D07": "chua_du_nguon_tin_dung",
}


@dataclass(frozen=True)
class Decision:
    rule_id: str
    chosen: Offer | None
    vpbank_alternative: dict | None
    evidence: str

    @property
    def outcome(self) -> str:
        return OUTCOMES[self.rule_id]


def structural_blocks(data: CaseData) -> dict:
    """DR-10: net cash flow of each full block, after cutting spike outflows to the median.

    The cut applies to this test only; the forecast and the need keep the real outflows.
    Weeks after the last full block are not tested. `pair` is the first two adjacent negative
    blocks, or None.
    """
    outflows = [w.outflow for w in data.weeks]
    median = Decimal(statistics.median(outflows))
    spikes = [w.week for w in data.weeks if w.outflow > params.SPIKE_MEDIAN_MULTIPLE * median]
    adjusted = [min(Decimal(o), median) if w.week in spikes else Decimal(o) for w, o in zip(data.weeks, outflows)]
    size = params.STRUCTURAL_BLOCK_WEEKS
    blocks = [
        {
            "from_week": data.weeks[i].week,
            "to_week": data.weeks[i + size - 1].week,
            "net": sum(w.inflow for w in data.weeks[i : i + size]) - sum(adjusted[i : i + size]),
        }
        for i in range(0, len(data.weeks) - size + 1, size)
    ]
    pair = next(((a, b) for a, b in pairwise(blocks) if a["net"] < 0 and b["net"] < 0), None)
    return {"median_outflow": median, "spike_weeks": spikes, "blocks": blocks, "pair": pair}


def _whole(amount: Decimal | None) -> int | None:
    return None if amount is None else int(amount.to_integral_value())


def decide(
    data: CaseData,
    cash: CashPosition,
    eligibility: list[ProductEligibility],
    offers: list[Offer],
    ledger: Ledger,
) -> Decision:
    case = data.case
    margin = Decimal(case["loi_nhuan_gop_pct"])
    opex_ratio = Decimal(case["chi_phi_van_hanh_tren_doanh_thu"])
    opex = num(case, "chi_phi_van_hanh_thang_vnd")
    ranked = [o for o in offers if o.excluded_by is None]
    # A loan must name what repays it. An offer has no repayment source only when cash never
    # climbs back to the buffer within 26 weeks and no dated receivable, order or harvest backs it.
    repayable = [o for o in ranked if o.repayment_source is not None]
    best_coverage = max((o.coverage for o in repayable), default=Decimal(0))
    # D02 (DR-10): two adjacent negative blocks and nothing proven to repay a loan: no dated
    # receivable, order or harvest, and cash never back at the buffer. Proof does not depend on
    # which products are eligible, so a case that fails eligibility still reaches D03. The margin
    # and operating cost ratio are recorded as descriptive evidence only, not as a condition.
    structure = structural_blocks(data)
    pair = structure["pair"]
    first, second = pair or ({}, {})
    source_proven = cash.recovery_week is not None or bool(data.sources)

    if cash.need == 0:
        rule, chosen = "D01", None
    elif pair and not source_proven:
        rule, chosen = "D02", None
    elif not any(r.eligible for r in eligibility):
        rule, chosen = "D03", None
    elif ranked and not repayable:
        rule, chosen = "D04", None
    elif best_coverage >= params.FULL_COVERAGE:
        rule, chosen = "D05", next(o for o in repayable if o.coverage >= params.FULL_COVERAGE)
    elif best_coverage >= params.PARTIAL_COVERAGE:
        rule, chosen = "D06", next(o for o in repayable if o.coverage >= params.PARTIAL_COVERAGE)
    else:
        rule, chosen = "D07", None

    evidence = ledger.add(
        rule,
        {
            f"{cash.evidence['C04']}.need": cash.need,
            "working_capital_cases.loi_nhuan_gop_pct": str(margin),
            "working_capital_cases.chi_phi_van_hanh_tren_doanh_thu": str(opex_ratio),
            "working_capital_cases.chi_phi_van_hanh_thang_vnd": opex,
            "params.STRUCTURAL_BLOCK_WEEKS": params.STRUCTURAL_BLOCK_WEEKS,
            "params.SPIKE_MEDIAN_MULTIPLE": params.SPIKE_MEDIAN_MULTIPLE,
            "weekly_cashflow_forecast.median_outflow": str(structure["median_outflow"]),
            "spike_weeks": structure["spike_weeks"],
            "blocks": [{**b, "net": str(b["net"])} for b in structure["blocks"]],
            "eligible_products": [r.product_id for r in eligibility if r.eligible],
            f"{cash.evidence['C04']}.recovery_week": cash.recovery_week,
            "source_documents": sorted(data.sources),
            "offers_with_repayment_source": [o.product_id for o in repayable],
            "best_coverage": str(best_coverage.quantize(Decimal("0.0001"))),
        },
        {
            "outcome": OUTCOMES[rule],
            "product": chosen.product_id if chosen else None,
            "repayment_source_proven": source_proven,
            "structural_trigger": pair is not None,
            # Scalars, so a draft can cite the two adjacent negative blocks.
            "first_block_from_week": first.get("from_week"),
            "first_block_to_week": first.get("to_week"),
            "first_block_net": _whole(first.get("net")),
            "second_block_from_week": second.get("from_week"),
            "second_block_to_week": second.get("to_week"),
            "second_block_net": _whole(second.get("net")),
        },
    )
    return Decision(rule, chosen, _vpbank_alternative(data, eligibility, offers, repayable, chosen, ledger), evidence)


def _vpbank_alternative(
    data: CaseData,
    eligibility: list[ProductEligibility],
    offers: list[Offer],
    ranked: list[Offer],
    chosen: Offer | None,
    ledger: Ledger,
) -> dict | None:
    """Case 6.3: in a market case whose top product is not VPBank, the closest VPBank option.

    The closest is the best-ranked VPBank offer that could be chosen. Without one, it is the
    in-scope VPBank product with the fewest blockers: its failed E rules, or for an eligible
    product the P rule that dropped its offer (P02 when nothing dated would repay it).
    """
    if data.case["pham_vi_tu_van"] != "thi_truong" or chosen is None or chosen.is_vpbank:
        return None
    offer = next((o for o in ranked if o.is_vpbank), None)
    if offer is not None:
        result = {
            "product": offer.product_id,
            "eligible": True,
            "score": str(offer.score),
            "cost": offer.cost,
            "amount": offer.amount,
            "score_gap": str(chosen.score - offer.score),
            "cost_gap": offer.cost - chosen.cost,
        }
    else:
        by_product = {o.product_id: o for o in offers}

        def blockers(r: ProductEligibility) -> list[str]:
            if r.failed_rules:
                return list(r.failed_rules)
            dropped = by_product[r.product_id]
            return [dropped.excluded_by or "P02"]

        vpbank = [r for r in eligibility if r.product["nha_cung_cap"] == "VPBank"]
        if not vpbank:
            return None
        closest = min(vpbank, key=lambda r: len(blockers(r)))
        result = {
            "product": closest.product_id,
            "eligible": closest.eligible,
            "blocking_rules": blockers(closest),
            "fix_hints": list(closest.fix_hints),
        }
    result["evidence"] = ledger.add("V01", {"chosen": chosen.product_id}, dict(result))
    return result
