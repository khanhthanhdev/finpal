"""P rules: amount, days of use, rate, cost, timing, ranking tier, documents and risk flags of
each eligible product.

These are the team's own method (case section 5.3), with starting values from
docs/recommendation-logic.md. Only products that pass every E rule are priced.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from . import params
from .cashflow import CashPosition
from .data import CaseData, num
from .eligibility import HOUSEHOLD, SOURCE_COLUMN, ProductEligibility, is_secured_for_rev
from .evidence import Ledger

# Product source kinds repaid by one dated document; the rest are repaid from recovering cash flow.
SOURCE_DOCUMENT_KIND = {
    "khoan_phai_thu": "khoan_phai_thu",
    "chuoi_cung_ung": "khoan_phai_thu",
    "don_hang": "don_hang",
    "chung_tu_xuat": "chung_tu_xuat",
    "san_tmdt": "san_tmdt",
    "nong_san": "nong_san",
}
EXISTING_LIMIT_PRODUCTS = {"P-EXIST", "P-VPB-LIMIT"}
# P10: rates the catalogue does not take from a published rate table (co_so_lai_suat).
ILLUSTRATIVE_RATE_BASES = {"minh_hoa", "mot_phan_cong_khai"}
# P10 flags, in display order. Each comes from evidence an earlier P rule already recorded.
RISK_FLAGS = (
    "khong_chung_tu_tra_no",  # P02: no dated document repays it, only cash flow coming back (or nothing)
    "phu_mot_phan",  # P01: the amount covers only part of the need
    "tre_han_chi",  # P05: the money arrives after the critical payment
    "vuot_ky_han",  # P02: days of use exceed the product's max tenor
    "can_tsbd",  # the product takes collateral for this customer
    "lai_suat_minh_hoa",  # P03: the rate comes from the catalogue's illustrative band
)


@dataclass(frozen=True)
class Offer:
    product: dict
    amount: int
    coverage: Decimal
    disbursement_date: date
    days_of_use: int
    repayment_source: dict | None
    rate: Decimal
    cost: int
    on_time: bool
    tier: int  # P06: 1 on time and covers the need, 2 on time, 3 late
    headroom: int  # the product cap left after this amount
    excluded_by: str | None  # P07 or P08 when the offer is dropped from ranking
    evidence: dict[str, str]
    documents: tuple[dict, ...]  # P09: code, name, available (None: the data cannot tell)
    risk_flags: tuple[str, ...]  # P10, in RISK_FLAGS order

    @property
    def product_id(self) -> str:
        return self.product["ma_san_pham"]

    @property
    def is_vpbank(self) -> bool:
        return self.product["nha_cung_cap"] == "VPBank"

    def sort_key(self):
        """Option Rules sections 7 and 10: tier, then lower total cost, then the simpler process
        (fewer days to disburse), then more limit headroom. Costs compare only on the same amount,
        so an offer covering more of the need goes first; in tier 1 every offer covers all of it."""
        return (self.tier, -self.coverage, self.cost, num(self.product, "so_ngay_giai_ngan"), -self.headroom)


def _days_to_critical(data: CaseData, cash: CashPosition) -> tuple[int, str]:
    """Days from the evaluation date to the payment the funds must arrive before.

    When the case has no critical payment date, the team assumes the start of the first
    week below the buffer.
    """
    critical = data.case["ngay_chi_trong_yeu"]
    if critical:
        days = (date.fromisoformat(critical) - data.evaluation_date).days
        basis = "working_capital_cases.ngay_chi_trong_yeu"
    else:
        days = (data.weeks[cash.first_below_buffer_week - 1].start - data.evaluation_date).days
        basis = "start of first week below buffer"
    if cash.first_below_buffer_week == 1:
        days = min(days, params.WEEK1_MAX_DAYS_TO_CRITICAL)
    return max(days, 0), basis


def _rate(case: dict, product: dict) -> Decimal:
    if product["ma_san_pham"] in EXISTING_LIMIT_PRODUCTS:
        return Decimal(case["lai_suat_han_muc_hien_huu"])
    low, high = Decimal(product["lai_suat_nam_toi_thieu"]), Decimal(product["lai_suat_nam_toi_da"])
    position = params.CIC_RATE_POSITION[num(case, "nhom_no_cic")]
    if num(case, "so_nam_hoat_dong") < params.YOUNG_BUSINESS_YEARS:
        position += params.YOUNG_BUSINESS_POSITION_ADD
    position = min(position, Decimal(1))
    return (low + (high - low) * position).quantize(Decimal("0.0001"), ROUND_HALF_UP)


def price_offers(
    data: CaseData, cash: CashPosition, eligibility: list[ProductEligibility], ledger: Ledger
) -> list[Offer]:
    """Prices every eligible product against the need, best first. Requires need > 0."""
    case = data.case
    need = cash.need
    days_to_critical, critical_basis = _days_to_critical(data, cash)
    self_bridge = num(case, "so_ngay_co_the_tu_xoay")
    recovery_end = data.weeks[(cash.recovery_week or len(data.weeks)) - 1].end
    on_file = {d["ma_ho_so"]: d for d in data.documents}
    household = case["loai_hinh"] == HOUSEHOLD

    offers = []
    for result in eligibility:
        if not result.eligible:
            continue
        p = result.product
        pid = result.product_id
        ev = {}

        # P01 amount
        source_kind = p["nguon_tai_san"]
        source_column = SOURCE_COLUMN.get(source_kind)
        source_value = num(case, source_column) if source_column else None
        advance = Decimal(p["ty_le_ung_truoc"])
        cap = num(p, "han_muc_toi_da_vnd") or None
        if pid == "P-VPB-REV" and not is_secured_for_rev(case):
            cap = min(cap, params.REV_UNSECURED_CAP_VND)
        limits = [need]
        if cap is not None:
            limits.append(cap)
        if source_value is not None:
            limits.append(int(Decimal(source_value) * advance))
        amount = min(limits)
        coverage = min(Decimal(amount) / need, Decimal(1))
        ev["P01"] = ledger.add(
            "P01",
            {
                "need": need,
                "financing_products.han_muc_toi_da_vnd": cap,
                f"working_capital_cases.{source_column}" if source_column else "source": source_value,
                "financing_products.ty_le_ung_truoc": str(advance),
            },
            {"amount": amount, "coverage": str(coverage.quantize(Decimal("0.0001")))},
            subject=pid,
        )

        # P02 days of use and repayment source
        disbursement = data.evaluation_date + timedelta(days=num(p, "so_ngay_giai_ngan"))
        document = data.sources.get(SOURCE_DOCUMENT_KIND.get(source_kind, ""))
        if document is not None:
            repaid_on = document.due
            repayment = {
                "kind": document.kind,
                "table": document.table,
                "id": document.doc_id,
                "amount": document.amount,
                "date": document.due.isoformat(),
            }
        else:
            repaid_on = recovery_end
            repayment = (
                {"kind": "dong_tien_hoi_phuc", "week": cash.recovery_week, "date": recovery_end.isoformat()}
                if cash.recovery_week
                else None
            )
        days = max((repaid_on - disbursement).days, params.MIN_DAYS_OF_USE)
        ev["P02"] = ledger.add(
            "P02",
            {
                "financing_products.so_ngay_giai_ngan": num(p, "so_ngay_giai_ngan"),
                "working_capital_cases.ngay_danh_gia": data.evaluation_date.isoformat(),
                "repayment_source": repayment,
                f"{cash.evidence['C04']}.recovery_week": cash.recovery_week,
            },
            {"disbursement_date": disbursement.isoformat(), "days_of_use": days, "repayment_source": repayment},
            subject=pid,
        )

        # P03 rate, P04 cost
        rate = _rate(case, p)
        ev["P03"] = ledger.add(
            "P03",
            {
                "financing_products.lai_suat_nam_toi_thieu": p["lai_suat_nam_toi_thieu"],
                "financing_products.lai_suat_nam_toi_da": p["lai_suat_nam_toi_da"],
                "working_capital_cases.nhom_no_cic": num(case, "nhom_no_cic"),
                "working_capital_cases.so_nam_hoat_dong": num(case, "so_nam_hoat_dong"),
                "working_capital_cases.lai_suat_han_muc_hien_huu": case["lai_suat_han_muc_hien_huu"],
            },
            str(rate),
            subject=pid,
        )
        fee = Decimal(p["phi_khoan_vay_pct"])
        cost = int((Decimal(amount) * (rate * days / 365 + fee)).quantize(Decimal(1), ROUND_HALF_UP))
        ev["P04"] = ledger.add(
            "P04",
            {
                "amount": amount,
                "rate": str(rate),
                "days_of_use": days,
                "financing_products.phi_khoan_vay_pct": str(fee),
            },
            cost,
            subject=pid,
        )

        # P05 timing
        on_time = num(p, "so_ngay_giai_ngan") <= days_to_critical + self_bridge
        ev["P05"] = ledger.add(
            "P05",
            {
                "financing_products.so_ngay_giai_ngan": num(p, "so_ngay_giai_ngan"),
                "days_to_critical": days_to_critical,
                "days_to_critical_basis": critical_basis,
                "working_capital_cases.so_ngay_co_the_tu_xoay": self_bridge,
            },
            on_time,
            subject=pid,
        )

        # P06 ranking tier (Option Rules section 7): on time and covering the need first, then on
        # time, then late. Within a tier, sort_key orders by total cost.
        tenor = num(p, "ky_han_toi_da_ngay")
        tier = (1 if coverage == 1 else 2) if on_time else 3
        headroom = cap - amount if cap is not None else 0
        ev["P06"] = ledger.add(
            "P06",
            {
                f"{ev['P05']}": on_time,
                f"{ev['P01']}.coverage": str(coverage.quantize(Decimal("0.0001"))),
                f"{ev['P04']}": cost,
                "financing_products.so_ngay_giai_ngan": num(p, "so_ngay_giai_ngan"),
                "headroom": headroom,
            },
            {"tier": tier, "cost": cost},
            subject=pid,
        )
        excluded = None
        if amount < params.MIN_AMOUNT_VND:
            excluded = "P07"
        elif days > tenor * params.TENOR_EXCLUDE_RATIO:
            excluded = "P08"
        if excluded:
            ev[excluded] = ledger.add(
                excluded,
                {"amount": amount, "days_of_use": days, "financing_products.ky_han_toi_da_ngay": tenor},
                subject=pid,
                passed=False,
            )

        # P09 documents for this product's funding source (params.PRODUCT_DOCUMENTS, a team
        # assumption), each checked against the case's credit file where the data holds it.
        codes = params.PRODUCT_DOCUMENTS.get(source_kind, ())
        if household:
            codes = tuple("dk_hkd" if c == "dk_kd" else c for c in codes)
        documents = tuple(
            {
                "code": c,
                "name": on_file[c]["ten_ho_so"] if c in on_file else params.DOCUMENT_NAMES[c],
                "available": on_file[c]["trang_thai"] != "thieu" if c in on_file else None,
            }
            for c in codes
        )
        ev["P09"] = ledger.add(
            "P09",
            {
                "financing_products.nguon_tai_san": source_kind,
                "working_capital_cases.loai_hinh": case["loai_hinh"],
                "credit_file_items": {c: on_file[c]["trang_thai"] for c in codes if c in on_file},
            },
            {
                "documents": list(documents),
                "missing": [d["code"] for d in documents if d["available"] is False],
                "unchecked": [d["code"] for d in documents if d["available"] is None],
            },
            subject=pid,
        )

        # P10 risk flags, read off the evidence above; no threshold of its own.
        collateral = p["yeu_cau_tsbd"]
        needs_collateral = collateral != "khong" and (collateral != "tuy_chon" or is_secured_for_rev(case))
        raised = {
            "khong_chung_tu_tra_no": document is None,
            "phu_mot_phan": coverage < 1,
            "tre_han_chi": not on_time,
            "vuot_ky_han": days > tenor,
            "can_tsbd": needs_collateral,
            "lai_suat_minh_hoa": p["co_so_lai_suat"] in ILLUSTRATIVE_RATE_BASES,
        }
        risk_flags = tuple(f for f in RISK_FLAGS if raised[f])
        ev["P10"] = ledger.add(
            "P10",
            {
                f"{ev['P02']}.repayment_source": repayment,
                f"{ev['P01']}.coverage": str(coverage.quantize(Decimal("0.0001"))),
                f"{ev['P05']}": on_time,
                f"{ev['P02']}.days_of_use": days,
                "financing_products.ky_han_toi_da_ngay": tenor,
                "financing_products.yeu_cau_tsbd": collateral,
                "working_capital_cases.loai_tsbd": case["loai_tsbd"],
                "financing_products.co_so_lai_suat": p["co_so_lai_suat"],
            },
            list(risk_flags),
            subject=pid,
        )

        offers.append(
            Offer(
                p,
                amount,
                coverage,
                disbursement,
                days,
                repayment,
                rate,
                cost,
                on_time,
                tier,
                headroom,
                excluded,
                ev,
                documents,
                risk_flags,
            )
        )
    return sorted(offers, key=Offer.sort_key)
