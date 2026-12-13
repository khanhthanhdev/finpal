"""E rules: the ten binding product conditions of Appendix A.

Every rule runs for every in-scope product and each result is recorded, so the screen can
show all conditions that block a product. RULES is in the order that reproduces the first
reason given in the practice set. Rules read only the case row and the product row.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from .data import CaseData, num
from .evidence import Ledger

HOUSEHOLD = "Hộ kinh doanh"
HARD_COLLATERAL = {"bat_dong_san", "may_moc", "so_tiet_kiem"}
INVENTORY = "hang_ton"
AGRICULTURAL = {"dat_nong_nghiep", "kho_nong_san"}
REV_UNSECURED_MIN_REVENUE_VND = 20_000_000_000  # Appendix A, condition 10

# Case column that holds the funding source each product kind lends against.
# tin_chap and tin_chap_co_dieu_kien lend against no specific source.
SOURCE_COLUMN = {
    "han_muc_hien_huu": "han_muc_chua_dung_vnd",
    "khoan_phai_thu": "cong_no_xac_nhan_vnd",
    "chuoi_cung_ung": "cong_no_xac_nhan_vnd",
    "don_hang": "chi_phi_don_hang_vnd",
    "chung_tu_xuat": "chung_tu_xuat_vnd",
    "san_tmdt": "doanh_thu_san_cho_ve_vnd",
    "tsbd_cung": "gia_tri_tsbd_vnd",
    "hang_ton_hoac_tsbd": "gia_tri_tsbd_vnd",
    "nong_san": "gia_tri_tsbd_vnd",
}


def _c(column: str) -> str:
    return f"working_capital_cases.{column}"


def _p(column: str) -> str:
    return f"financing_products.{column}"


def is_secured_for_rev(case: dict) -> bool:
    return case["loai_tsbd"] in HARD_COLLATERAL or case["loai_tsbd"] == INVENTORY


def in_scope(case: dict, product: dict) -> bool:
    """E01a. Market cases see the market catalogue; VPBank cases see VPBank products only."""
    if case["pham_vi_tu_van"] == "thi_truong":
        return product["pham_vi"] != "tu_van_vpbank"
    return product["nha_cung_cap"] == "VPBank"


Check = Callable[[dict, dict], tuple[bool, dict]]


@dataclass(frozen=True)
class Rule:
    rule_id: str
    check: Check
    fix_hint: str | None = None


def _e01b(c, p):
    household = c["loai_hinh"] == HOUSEHOLD
    target = p["doi_tuong"]
    ok = target == "all" or (target == "ho_kinh_doanh") == household
    return ok, {_c("loai_hinh"): c["loai_hinh"], _p("doi_tuong"): target}


def _e02a(c, p):
    return num(c, "no_qua_han") == 0, {_c("no_qua_han"): num(c, "no_qua_han")}


def _e09b(c, p):
    pending = num(c, "doanh_thu_san_cho_ve_vnd")
    return not (p["nguon_tai_san"] == "tin_chap" and pending > 0), {
        _c("doanh_thu_san_cho_ve_vnd"): pending,
        _p("nguon_tai_san"): p["nguon_tai_san"],
    }


def _e02b(c, p):
    return num(c, "nhom_no_cic") <= num(p, "cic_toi_da"), {
        _c("nhom_no_cic"): num(c, "nhom_no_cic"),
        _p("cic_toi_da"): num(p, "cic_toi_da"),
    }


def _e03(c, p):
    ok = num(c, "so_thang_hoat_dong") >= num(p, "so_thang_hoat_dong_toi_thieu") and num(c, "so_nam_hoat_dong") >= num(
        p, "so_nam_hoat_dong_toi_thieu"
    )
    return ok, {
        _c("so_thang_hoat_dong"): num(c, "so_thang_hoat_dong"),
        _c("so_nam_hoat_dong"): num(c, "so_nam_hoat_dong"),
        _p("so_thang_hoat_dong_toi_thieu"): num(p, "so_thang_hoat_dong_toi_thieu"),
        _p("so_nam_hoat_dong_toi_thieu"): num(p, "so_nam_hoat_dong_toi_thieu"),
    }


def _e04(c, p):
    return num(c, "doanh_thu_12_thang_vnd") >= num(p, "doanh_thu_toi_thieu_vnd"), {
        _c("doanh_thu_12_thang_vnd"): num(c, "doanh_thu_12_thang_vnd"),
        _p("doanh_thu_toi_thieu_vnd"): num(p, "doanh_thu_toi_thieu_vnd"),
    }


def _e05(c, p):
    allowed = p["nganh_ap_dung"]
    return allowed == "all" or c["ma_nganh"] in allowed.split("|"), {
        _c("ma_nganh"): c["ma_nganh"],
        _p("nganh_ap_dung"): allowed,
    }


def _e06a(c, p):
    if p["ma_san_pham"] != "P-VPB-OD-HDDT":
        return True, {}
    return num(c, "co_hoa_don_dien_tu") == 1, {_c("co_hoa_don_dien_tu"): num(c, "co_hoa_don_dien_tu")}


def _e06b(c, p):
    if p["ma_san_pham"] != "P-VPB-LIMIT":
        return True, {}
    return c["ngan_hang_chinh"] == "VPBank", {_c("ngan_hang_chinh"): c["ngan_hang_chinh"]}


def _e07(c, p):
    return num(p, "yeu_cau_chuong_trinh_scf") == 0 or num(c, "co_chuong_trinh_chuoi") == 1, {
        _p("yeu_cau_chuong_trinh_scf"): num(p, "yeu_cau_chuong_trinh_scf"),
        _c("co_chuong_trinh_chuoi"): num(c, "co_chuong_trinh_chuoi"),
    }


def _collateral(required: str, accepted: set[str]) -> Check:
    def check(c, p):
        if p["yeu_cau_tsbd"] != required:
            return True, {}
        return c["loai_tsbd"] in accepted, {_c("loai_tsbd"): c["loai_tsbd"], _p("yeu_cau_tsbd"): p["yeu_cau_tsbd"]}

    return check


def _e09a(c, p):
    column = SOURCE_COLUMN.get(p["nguon_tai_san"])
    if column is None:
        return True, {_p("nguon_tai_san"): p["nguon_tai_san"]}
    return num(c, column) > 0, {_p("nguon_tai_san"): p["nguon_tai_san"], _c(column): num(c, column)}


def _e10(c, p):
    if p["ma_san_pham"] != "P-VPB-REV":
        return True, {}
    strong = num(c, "nhom_no_cic") == 1 and num(c, "doanh_thu_12_thang_vnd") >= REV_UNSECURED_MIN_REVENUE_VND
    return is_secured_for_rev(c) or strong, {
        _c("loai_tsbd"): c["loai_tsbd"],
        _c("nhom_no_cic"): num(c, "nhom_no_cic"),
        _c("doanh_thu_12_thang_vnd"): num(c, "doanh_thu_12_thang_vnd"),
    }


RULES = (
    Rule("E01b", _e01b),
    Rule("E02a", _e02a, "Tất toán khoản nợ quá hạn rồi xét lại."),
    Rule("E09b", _e09b, "Dùng sản phẩm ứng doanh thu sàn cho khoản tiền sàn đang giữ."),
    Rule("E02b", _e02b),
    Rule("E03", _e03),
    Rule("E04", _e04),
    Rule("E05", _e05),
    Rule("E06a", _e06a, "Đăng ký dùng hóa đơn điện tử."),
    Rule("E06b", _e06b),
    Rule("E07", _e07, "Đề nghị bên mua lớn mở chương trình tài trợ chuỗi."),
    Rule("E08a", _collateral("cung", HARD_COLLATERAL), "Bổ sung bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm."),
    Rule(
        "E08b",
        _collateral("hang_ton", HARD_COLLATERAL | {INVENTORY}),
        "Bổ sung hàng tồn kho hoặc tài sản cứng làm bảo đảm.",
    ),
    Rule(
        "E08c", _collateral("dat_nong_nghiep", AGRICULTURAL), "Bổ sung đất nông nghiệp hoặc kho nông sản làm bảo đảm."
    ),
    Rule(
        "E09a",
        _e09a,
        "Bổ sung nguồn sản phẩm nhận: công nợ được bên mua xác nhận, đơn hàng đã ký, bộ chứng từ xuất hoặc tài sản.",
    ),
    Rule("E10", _e10, "Bổ sung tài sản bảo đảm hoặc hàng tồn kho."),
)


@dataclass(frozen=True)
class ProductEligibility:
    product: dict
    failed_rules: tuple[str, ...]
    fix_hints: tuple[str, ...]
    evidence: dict[str, str]

    @property
    def product_id(self) -> str:
        return self.product["ma_san_pham"]

    @property
    def eligible(self) -> bool:
        return not self.failed_rules

    @property
    def first_failure(self) -> str | None:
        return self.failed_rules[0] if self.failed_rules else None


def evaluate_eligibility(data: CaseData, products: list[dict], ledger: Ledger) -> list[ProductEligibility]:
    """Records E01a for the whole catalogue, then the other E rules for each in-scope product."""
    case = data.case
    results = []
    for product in products:
        pid = product["ma_san_pham"]
        scoped = in_scope(case, product)
        scope_id = ledger.add(
            "E01a",
            {
                _c("pham_vi_tu_van"): case["pham_vi_tu_van"],
                _p("pham_vi"): product["pham_vi"],
                _p("nha_cung_cap"): product["nha_cung_cap"],
            },
            subject=pid,
            passed=scoped,
        )
        if not scoped:
            continue
        evidence = {"E01a": scope_id}
        failed, hints = [], []
        for rule in RULES:
            passed, inputs = rule.check(case, product)
            evidence[rule.rule_id] = ledger.add(
                rule.rule_id, inputs, subject=pid, passed=passed, fix_hint=None if passed else rule.fix_hint
            )
            if not passed:
                failed.append(rule.rule_id)
                if rule.fix_hint:
                    hints.append(rule.fix_hint)
        results.append(ProductEligibility(product, tuple(failed), tuple(hints), evidence))
    return results
