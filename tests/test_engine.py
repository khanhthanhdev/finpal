"""Checks the rule engine against figures produced outside it: the practice set, the worked
examples in samples/vi_du_tinh_huong.md, and values computed by hand from the data."""

import csv
from decimal import Decimal
from pathlib import Path

import pytest

from engine import DataStore, evaluate_case

ROOT = Path(__file__).resolve().parents[1]
PRACTICE = ROOT / "practice_set"

# First reason text in the practice set -> E rule. Checked in this order.
REASON_TO_RULE = [
    ("Đạt điều kiện", None),
    ("chỉ dành cho hộ kinh doanh", "E01b"),
    ("nợ quá hạn", "E02a"),
    ("Doanh thu sàn đang bị giữ", "E09b"),
    ("Nhóm nợ CIC", "E02b"),
    ("số tháng hoạt động", "E03"),
    ("Doanh thu 12 tháng", "E04"),
    ("ngành", "E05"),
    ("hóa đơn điện tử", "E06a"),
    ("chương trình tài trợ chuỗi", "E07"),
    ("bảo đảm cứng", "E08a"),
    ("hàng tồn", "E08b"),
    ("nguồn tài trợ", "E09a"),
]


def _rule_for(reason: str, product: str) -> str | None:
    rule = next(r for key, r in REASON_TO_RULE if key in reason)
    # The practice set gives P-VPB-REV's condition 10 the same text as a missing funding source.
    return "E10" if rule == "E09a" and product == "P-VPB-REV" else rule


def _read(name):
    with open(PRACTICE / name, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


@pytest.fixture(scope="module")
def store():
    s = DataStore()
    yield s
    s.close()


@pytest.fixture(scope="module")
def results(store):
    ids = {r["case_id"] for r in _read("practice_t1_eligibility.csv")} | {"SME0009", "SME1091", "SME0007"}
    return {i: evaluate_case(store, i) for i in ids}


def test_eligibility_matches_practice_set(results):
    rows = _read("practice_t1_eligibility.csv")
    assert len(rows) == 684
    expected_scope = {}
    for row in rows:
        expected_scope.setdefault(row["case_id"], set()).add(row["ma_san_pham"])
    mismatches = []
    for row in rows:
        product = {e.product_id: e for e in results[row["case_id"]].eligibility}[row["ma_san_pham"]]
        expected = _rule_for(row["ly_do"], row["ma_san_pham"])
        if (row["phu_hop"] == "1") != product.eligible or product.first_failure != expected:
            mismatches.append((row["case_id"], row["ma_san_pham"], product.failed_rules, row["ly_do"]))
    assert mismatches == []
    for case_id, products in expected_scope.items():
        assert {e.product_id for e in results[case_id].eligibility} == products, case_id


def test_cash_position_matches_practice_set(results):
    for row in _read("practice_t1_cashflow.csv"):
        cash = results[row["case_id"]].cash
        first_negative = int(row["tuan_am_dau_tien"]) if row["tuan_am_dau_tien"] else None
        assert (cash.lowest, cash.lowest_week, cash.first_negative_week) == (
            int(row["so_du_thap_nhat_vnd"]),
            int(row["tuan_so_du_thap_nhat"]),
            first_negative,
        ), row["case_id"]


# samples/vi_du_tinh_huong.md: buffer and 26-week need of the six worked examples.
@pytest.mark.parametrize(
    "case_id, buffer, need",
    [
        ("SME0136", 297_234_000, 4_025_000_000),
        ("SME1022", 149_673_000, 1_455_000_000),
        ("SME0131", 590_300_000, 0),
        ("SME0403", 245_010_000, 3_163_000_000),
        ("SME0193", 79_095_000, 722_000_000),
        ("SME1245", 64_346_000, 435_000_000),
    ],
)
def test_buffer_and_need_match_worked_examples(results, case_id, buffer, need):
    assert (results[case_id].cash.buffer, results[case_id].cash.need) == (buffer, need)


def test_no_need_concludes_no_capital_and_prices_nothing(results):
    r = results["SME0131"]
    assert r.decision.outcome == "khong_can_von"
    assert r.offers == []


def test_overdue_debt_blocks_every_product(results):
    r = results["SME0193"]
    assert all(e.failed_rules[0] == "E02a" for e in r.eligibility)
    assert r.decision.outcome == "xu_ly_truoc_khi_vay"


def test_loss_making_case_is_told_not_to_borrow_though_banks_would_lend(results):
    # SME0007: gross margin 15.24% against operating cost 25.14% of revenue.
    r = results["SME0007"]
    assert r.decision.outcome == "khong_nen_vay_thieu_hut_co_cau"
    assert r.decision.chosen is None
    assert {"P-VCB-OD", "P-MB-WC", "P-VPB-REV"} <= {e.product_id for e in r.eligibility if e.eligible}


def test_household_whose_cash_never_recovers_is_told_not_to_borrow(store):
    # SME1301: margin covers operating cost, but the balance is still below the buffer at
    # week 26 and only unsecured products pass, so nothing dated would repay a loan.
    r = evaluate_case(store, "SME1301")
    assert r.cash.recovery_week is None
    assert any(e.eligible for e in r.eligibility)
    assert r.decision.outcome == "khong_nen_vay_khong_nguon_tra_no"
    assert r.decision.chosen is None


def test_factoring_cost_for_sme1091_matches_hand_calculation(results):
    # Need 4,035m < 80% of the 5,519m confirmed invoice AR-SME1091-0061, due 2027-02-11.
    # Disbursed 2026-12-07 (4 days), so 66 days of use. CIC 2: 0.115 + 0.55 x 0.04 = 0.137.
    offer = next(o for o in results["SME1091"].offers if o.product_id == "P-VPB-FACT")
    assert offer.amount == 4_035_000_000
    assert offer.repayment_source["id"] == "AR-SME1091-0061"
    assert offer.days_of_use == 66
    assert offer.rate == Decimal("0.1370")
    assert offer.cost == 116_097_452  # 4,035,000,000 x (0.137 x 66 / 365 + 0.004)


def test_vpbank_scope_offers_only_vpbank_products(results):
    r = results["SME1091"]
    assert {o.product["nha_cung_cap"] for o in r.offers} == {"VPBank"}
    assert r.decision.vpbank_alternative is None


def test_market_case_with_non_vpbank_pick_shows_vpbank_alternative(results):
    d = results["SME0009"].decision
    assert not d.chosen.is_vpbank
    assert d.vpbank_alternative["product"] == "P-VPB-REV"


def test_every_decision_figure_traces_to_evidence(results):
    for r in results.values():
        assert r.decision.evidence in r.ledger
        for o in r.offers:
            assert all(eid in r.ledger for eid in o.evidence.values())
        assert all(rec.case_id == r.data.case_id for rec in r.ledger.records())


def test_same_data_gives_same_evidence(store):
    first = evaluate_case(store, "SME0009").ledger.records()
    assert first == evaluate_case(store, "SME0009").ledger.records()
