"""Parameters of the rule set that are the team's own method, not binding conditions.

Every evidence record carries RULE_SET_VERSION. Change a value here only together with
the version, so a case can always be re-run with the rules it was decided by. Unless noted,
the values are the starting values from docs/recommendation-logic.md; the BRD gives the
rationale for each one.
"""

from decimal import Decimal

RULE_SET_VERSION = "0.4.1"

# C03: safety buffer = max(BUFFER_DAYS/30 of monthly operating cost, BUFFER_FLOOR_VND).
BUFFER_DAYS = 14
BUFFER_FLOOR_VND = 30_000_000

# P02: shortest period a facility is assumed to be used.
MIN_DAYS_OF_USE = 7

# P03: position inside the product's rate band by CIC group, plus a surcharge for young firms.
CIC_RATE_POSITION = {1: Decimal("0.15"), 2: Decimal("0.55"), 3: Decimal("0.85"), 4: Decimal(1), 5: Decimal(1)}
YOUNG_BUSINESS_YEARS = 3
YOUNG_BUSINESS_POSITION_ADD = Decimal("0.10")

# P01: cap on P-VPB-REV when it is granted only on CIC group and revenue, without assets.
# Source, checked by the team on 15/12/2026: VPBank's public page "Vay tín chấp cho doanh nghiệp
# vừa và nhỏ" gives "hạn mức lên đến 5 tỷ đồng", and Techcombank BusinessOne Credit Plus lends
# unsecured up to 5 billion. docs/recommendation-logic.md suggests 2 billion as guidance only.
REV_UNSECURED_CAP_VND = 5_000_000_000

# P05: a shortage starting in week 1 counts at most this many days to the critical payment.
WEEK1_MAX_DAYS_TO_CRITICAL = 4

# P06 has no weights: Option Rules sections 7 and 10 rank offers on time and covering the need
# first, then on time, then late, and by total cost within a tier (see Offer.sort_key).

# P07, P08: an offer is dropped below this amount or above this multiple of the max tenor.
MIN_AMOUNT_VND = 50_000_000
TENOR_EXCLUDE_RATIO = Decimal("1.5")

# P09: documents the customer supplies for an offer, by the product's funding source
# (financing_products.nguon_tai_san). TEAM ASSUMPTION, to be confirmed by the Option Rules owner:
# docs/DATA_DICTIONARY.md says the data package lists only the general documents of a case
# (credit_file_items) and deliberately leaves out the documents of each product group. The table
# follows the credit file of Circular 39/2016/TT-NHNN (Problem.md, step 5): legal papers, CIC
# consent, financial position, then the repayment source and collateral of each source kind.
# A drawdown on an approved limit needs only the request and proof of use. Codes found in the
# case's credit_file_items are marked available or missing; the rest cannot be checked from the
# data. A household's registration is dk_hkd instead of dk_kd (docs/business-context.md).
_CREDIT_FILE = ("dk_kd", "uy_quyen_cic", "bctc", "to_khai_thue", "sao_ke", "phuong_an_su_dung_von")
PRODUCT_DOCUMENTS = {
    "han_muc_hien_huu": ("de_nghi_giai_ngan", "chung_tu_muc_dich_su_dung"),
    "tin_chap": _CREDIT_FILE,
    "tin_chap_co_dieu_kien": _CREDIT_FILE,
    "tsbd_cung": (*_CREDIT_FILE, "ho_so_tsbd"),
    "hang_ton_hoac_tsbd": (*_CREDIT_FILE, "ho_so_tsbd"),
    "khoan_phai_thu": (*_CREDIT_FILE, "hoa_don_ban_hang", "xac_nhan_cong_no"),
    "chuoi_cung_ung": (*_CREDIT_FILE, "xac_nhan_chuong_trinh_scf", "hoa_don_ban_hang", "xac_nhan_cong_no"),
    "don_hang": (*_CREDIT_FILE, "hop_dong_mua_ban", "du_toan_chi_phi_don_hang"),
    "chung_tu_xuat": (*_CREDIT_FILE, "hop_dong_xuat_khau", "bo_chung_tu_xuat"),
    "san_tmdt": (*_CREDIT_FILE, "doi_soat_doanh_thu_san"),
    "nong_san": (*_CREDIT_FILE, "ho_so_dat_kho_nong_san", "ke_hoach_mua_vu"),
}
# Name of every code; a code found in the case's credit_file_items keeps its ten_ho_so.
DOCUMENT_NAMES = {
    "dk_kd": "Giấy chứng nhận đăng ký doanh nghiệp",
    "dk_hkd": "Giấy chứng nhận đăng ký hộ kinh doanh",
    "uy_quyen_cic": "Giấy ủy quyền tra cứu CIC",
    "bctc": "Báo cáo tài chính năm gần nhất và số liệu tạm",
    "to_khai_thue": "Tờ khai thuế 12 tháng gần nhất",
    "sao_ke": "Sao kê tài khoản thanh toán 12 tháng",
    "phuong_an_su_dung_von": "Phương án sử dụng vốn",
    "de_nghi_giai_ngan": "Giấy đề nghị giải ngân",
    "chung_tu_muc_dich_su_dung": "Chứng từ chứng minh mục đích sử dụng vốn",
    "ho_so_tsbd": "Giấy tờ sở hữu và định giá tài sản bảo đảm",
    "hoa_don_ban_hang": "Hóa đơn bán hàng của khoản phải thu",
    "xac_nhan_cong_no": "Biên bản xác nhận công nợ của người mua",
    "xac_nhan_chuong_trinh_scf": "Xác nhận tham gia chương trình tài trợ chuỗi của người mua",
    "hop_dong_mua_ban": "Hợp đồng hoặc đơn đặt hàng đã ký",
    "du_toan_chi_phi_don_hang": "Dự toán chi phí thực hiện đơn hàng",
    "hop_dong_xuat_khau": "Hợp đồng xuất khẩu",
    "bo_chung_tu_xuat": "Bộ chứng từ xuất khẩu",
    "doi_soat_doanh_thu_san": "Bảng đối soát doanh thu chờ thanh toán của sàn",
    "ho_so_dat_kho_nong_san": "Giấy tờ đất hoặc kho nông sản",
    "ke_hoach_mua_vu": "Kế hoạch mùa vụ và thu hoạch",
}

# D rules.
FULL_COVERAGE = Decimal("0.70")
PARTIAL_COVERAGE = Decimal("0.45")
# D02 (Decision Rules DR-10): the weeks are split into non-overlapping blocks from week 1, and
# a week's outflow above SPIKE_MEDIAN_MULTIPLE x the 26-week median is cut to the median for
# this test only. Two adjacent blocks with negative net cash flow trigger the structural review.
STRUCTURAL_BLOCK_WEEKS = 4
SPIKE_MEDIAN_MULTIPLE = 2

# N rules, non-credit actions. Both are team assumptions; the data holds no supplier terms or
# buyer discount offers, so every action is advice conditional on the counterparty agreeing.
# N01: extension asked of the supplier of the bill behind the shortage.
SUPPLIER_EXTENSION_DAYS = 30
# N02: annualised discount a buyer takes for paying a confirmed invoice early. 6% is the top
# of the 3-6% range C2FO states for early-payment discounts (c2fo.com, read 2026-12-10).
EARLY_PAYMENT_DISCOUNT_ANNUAL = Decimal("0.06")

# What-if scenarios (engine.scenarios): the RM reruns N01 or N02, on the document the engine
# picked, with assumptions of their own. They never change the decision; these ranges only keep
# an assumption within what a counterparty could plausibly agree to. Inclusive bounds.
# Days a supplier extends the bill: up to 90, the longest trade credit term commonly granted to
# SMEs; a longer delay is a loan from the supplier, not an extension of the bill (team assumption).
SCENARIO_EXTENSION_DAYS = (1, 90)
# Percent of the document deferred or collected early: at most the whole document, and at least
# 10%, the team's smallest part worth asking a counterparty for (team assumption).
SCENARIO_SHARE_PCT = (Decimal(10), Decimal(100))
# Annualised early-payment discount in percent: from none up to 36%, about what the steepest
# common term, "2/10 net 30" (2% for paying 20 days early), comes to over a year.
SCENARIO_DISCOUNT_ANNUAL_PCT = (Decimal(0), Decimal(36))

# Workflow: after this many model drafts fail the O rules, the template drafts once; if it fails
# too, the RM gets the engine's tables alone.
MAX_DRAFT_ATTEMPTS = 2
