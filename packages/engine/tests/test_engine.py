"""Checks the rule engine against figures produced outside it: the practice set, the worked
examples in samples/vi_du_tinh_huong.md, and values computed by hand from the data."""

import csv
import json
import re
from dataclasses import asdict, replace
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from engine import DataStore, evaluate, evaluate_case
from engine.data import CaseData, Week
from engine.decision import structural_blocks
from engine.scenarios import ScenarioRefused, run_scenario

ROOT = Path(__file__).resolve().parents[3]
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


def test_two_negative_blocks_without_repayment_source_pause_lending_though_banks_would_lend(results):
    # SME0007: week 4 pays 2,164,833,000 against a median outflow of 556,591,000, so it is cut
    # to the median for DR-10. Block 1 nets -1,717,010,000 + 1,608,242,000 = -108,768,000 and
    # block 2 nets -40,567,000; the balance never recovers and no document repays a loan.
    r = results["SME0007"]
    assert r.decision.outcome == "khong_nen_vay_thieu_hut_co_cau"
    assert r.decision.chosen is None
    assert {"P-VCB-OD", "P-MB-WC", "P-VPB-REV"} <= {e.product_id for e in r.eligibility if e.eligible}
    evidence = r.ledger[r.decision.evidence]
    assert evidence.inputs["spike_weeks"] == [4]
    out = evidence.output
    assert out["repayment_source_proven"] is False
    assert (out["first_block_from_week"], out["first_block_to_week"], out["first_block_net"]) == (1, 4, -108_768_000)
    assert (out["second_block_from_week"], out["second_block_to_week"], out["second_block_net"]) == (5, 8, -40_567_000)


def test_negative_blocks_do_not_pause_lending_when_a_document_repays_it(results):
    # SME1091: blocks 1 and 4-6 net negative, but the confirmed invoice AR-SME1091-0061 repays.
    r = results["SME1091"]
    assert r.ledger[r.decision.evidence].output["structural_trigger"] is True
    assert r.decision.rule_id == "D05"


def test_overdue_debt_with_recovering_cash_is_handled_before_lending_not_paused(store):
    # SME0062 fails E02a on every product, but its cash is back at the buffer in week 9, so a
    # repayment source is proven whatever the eligibility: D03, not D02.
    r = evaluate_case(store, "SME0062")
    assert r.cash.recovery_week is not None
    assert r.ledger[r.decision.evidence].output["structural_trigger"] is True
    assert r.decision.rule_id == "D03"


def _weekly(outflows: list[int]) -> CaseData:
    """Weeks with an inflow of 100 each and the given outflows."""
    start = date(2027, 1, 4)
    weeks = tuple(
        Week(i + 1, start + timedelta(weeks=i), start + timedelta(weeks=i, days=6), 100, out)
        for i, out in enumerate(outflows)
    )
    return CaseData({}, weeks, {}, ())


@pytest.mark.parametrize(
    "outflows, pair",
    [
        # Blocks 1 and 3 negative, block 2 positive: not adjacent.
        ([110] * 4 + [90] * 4 + [110] * 4 + [100] * 4, None),
        # Weeks 3-6 run negative across blocks 1 and 2, which net 0 each: blocks do not overlap.
        ([50, 50, 150, 150, 150, 150, 50, 50] + [100] * 8, None),
        # Blocks 2 and 3 negative: the pair is found wherever it sits.
        ([90] * 4 + [110] * 8 + [90] * 4, ((5, 8), (9, 12))),
        # Week 2 at exactly 2x the median (100) is not a spike, so block 1 stays negative.
        ([100, 200, 100, 100] + [110] * 4 + [100] * 8, ((1, 4), (5, 8))),
        # Week 2 above 2x the median is cut to it, so block 1 nets zero.
        ([100, 900, 100, 100] + [110] * 4 + [100] * 8, None),
        # Block 5 is negative, but weeks 21-22 do not make a full block and are not tested.
        ([90] * 16 + [110] * 6, None),
    ],
)
def test_structural_blocks_pair_adjacent_whole_blocks(outflows, pair):
    found = structural_blocks(_weekly(outflows))["pair"]
    assert (found and tuple((b["from_week"], b["to_week"]) for b in found)) == pair


def test_household_whose_cash_never_recovers_is_told_not_to_borrow(store):
    # SME1301: blocks 4 and 5 net negative, the balance is still below the buffer at week 26
    # and only unsecured products pass, so nothing dated would repay a loan.
    r = evaluate_case(store, "SME1301")
    assert r.cash.recovery_week is None
    assert any(e.eligible for e in r.eligibility)
    assert r.decision.outcome == "khong_nen_vay_thieu_hut_co_cau"
    assert r.decision.chosen is None


def test_separate_negative_stretches_are_reported_one_by_one(store):
    # SME0062: negative in weeks 2-8 (low -1,228,447,000 in week 7), back above zero until
    # week 23, then negative again from week 24 to the end (-48,329,000 in week 26).
    r = evaluate_case(store, "SME0062")
    assert r.ledger[r.cash.evidence["C02"]].output["negative_stretches"] == [
        {"from_week": 2, "to_week": 8, "lowest": -1_228_447_000, "open_at_end": False},
        {"from_week": 24, "to_week": 26, "lowest": -48_329_000, "open_at_end": True},
    ]


@pytest.mark.parametrize(
    "sme_id, rule, lowest, lowest_week, need, deferred_need",
    [
        # The four demo cases, figures from Expected Results Phần 2 (bảng bốn ca demo).
        ("SME0009", "D05", -4_959_512_000, 4, 5_306_000_000, 4_806_000_000),
        ("SME1091", "D05", -3_157_704_000, 4, 4_035_000_000, None),
        ("SME0007", "D02", -3_076_525_000, 26, 3_349_000_000, None),
        ("SME0071", "D05", -1_433_614_000, 4, 1_719_000_000, 0),
    ],
)
def test_demo_cases_match_expected_results(store, sme_id, rule, lowest, lowest_week, need, deferred_need):
    r = evaluate_case(store, sme_id)
    assert (r.decision.rule_id, r.cash.lowest, r.cash.lowest_week, r.cash.need) == (rule, lowest, lowest_week, need)
    if deferred_need is not None:  # supplier grants 30 days on the bill behind the shortage
        assert next(a for a in r.actions if a.rule_id == "N01").need_after == deferred_need
    if r.data.case["pham_vi_tu_van"] == "chi_vpbank":
        assert {e.product["nha_cung_cap"] for e in r.eligibility} == {"VPBank"}


def test_factoring_cost_for_sme1091_matches_hand_calculation(results):
    # Need 4,035m < 80% of the 5,519m confirmed invoice AR-SME1091-0061, due 2027-02-11.
    # Disbursed 2026-12-07 (4 days), so 66 days of use. CIC 2: 0.115 + 0.55 x 0.04 = 0.137.
    offer = next(o for o in results["SME1091"].offers if o.product_id == "P-VPB-FACT")
    assert offer.amount == 4_035_000_000
    assert offer.repayment_source["id"] == "AR-SME1091-0061"
    assert offer.days_of_use == 66
    assert offer.rate == Decimal("0.1370")
    assert offer.cost == 116_097_452  # 4,035,000,000 x (0.137 x 66 / 365 + 0.004)


def test_offers_rank_by_total_cost_after_timing_and_coverage(results, store):
    # Option Rules section 7. SME0009: both cover the need on time; MB costs 247,268,322 and
    # disburses in 10 days, VPBank 285,768,077 in 8, so the cheaper MB goes first.
    top = [o for o in results["SME0009"].offers if o.excluded_by is None][:2]
    assert [(o.product_id, o.tier) for o in top] == [("P-MB-WC", 1), ("P-VPB-REV", 1)]
    # SME0004: factoring covers the need; of the partial offers, ACB covers 94% of it and costs
    # 143,889,453, more than the fintech advances covering 42% and 32%, yet it goes first.
    order = [o.product_id for o in evaluate_case(store, "SME0004").offers if o.excluded_by is None]
    assert order == ["P-BIDV-FACT", "P-ACB-INV", "P-VLH-INV", "P-NV-FAST"]
    # SME0203: VPBank would cover all of it but disburses after the critical payment, so the
    # on-time partial overdraft and advance rank before it.
    order = [o.product_id for o in evaluate_case(store, "SME0203").offers if o.excluded_by is None]
    assert order == ["P-VCB-OD", "P-TCB-OD", "P-NV-FAST", "P-VPB-REV", "P-MB-WC"]


def test_vpbank_scope_offers_only_vpbank_products(results):
    r = results["SME1091"]
    assert {o.product["nha_cung_cap"] for o in r.offers} == {"VPBank"}
    assert r.decision.vpbank_alternative is None


def test_market_case_with_non_vpbank_pick_shows_vpbank_alternative(results):
    d = results["SME0009"].decision
    assert not d.chosen.is_vpbank
    assert d.vpbank_alternative["product"] == "P-VPB-REV"


def test_market_case_excludes_vpbank_only_products(store):
    # Problem.md 5.1 and Appendix A condition 1: a market case never sees pham_vi = tu_van_vpbank.
    r = evaluate_case(store, "SME0009")
    assert r.data.case["pham_vi_tu_van"] == "thi_truong"
    vpbank_only = {p["ma_san_pham"] for p in store.products() if p["pham_vi"] == "tu_van_vpbank"}
    assert vpbank_only
    scope = {rec.subject: rec.passed for rec in r.ledger.records() if rec.rule_id == "E01a"}
    assert {pid for pid, passed in scope.items() if not passed} == vpbank_only
    assert not vpbank_only & {e.product_id for e in r.eligibility}
    assert not vpbank_only & {o.product_id for o in r.offers}


def _rev(store):
    return next(p for p in store.products() if p["ma_san_pham"] == "P-VPB-REV")


def test_market_case_whose_pick_is_not_vpbank_shows_the_eligible_vpbank_offer(store):
    # P-VPB-REV is the only VPBank product in the market catalogue, so it is the alternative.
    market_vpbank = [
        p["ma_san_pham"] for p in store.products() if p["pham_vi"] == "thi_truong" and p["nha_cung_cap"] == "VPBank"
    ]
    assert market_vpbank == ["P-VPB-REV"]
    # SME0008 meets every Appendix A condition for it: CIC 1, no overdue debt, 180 months, revenue
    # 25 billion against the 8 billion minimum, and real estate as hard collateral (condition 10).
    r = evaluate_case(store, "SME0008")
    case, rev = r.data.case, _rev(store)
    assert case["pham_vi_tu_van"] == "thi_truong" and case["loai_tsbd"] == "bat_dong_san"
    assert int(case["nhom_no_cic"]) <= int(rev["cic_toi_da"]) and int(case["no_qua_han"]) == 0
    assert int(case["so_thang_hoat_dong"]) >= int(rev["so_thang_hoat_dong_toi_thieu"])
    assert int(case["doanh_thu_12_thang_vnd"]) >= int(rev["doanh_thu_toi_thieu_vnd"])
    d = r.decision
    assert not d.chosen.is_vpbank
    alt = d.vpbank_alternative
    assert (alt["product"], alt["eligible"]) == ("P-VPB-REV", True) and "blocking_rules" not in alt
    rev_offer = next(o for o in r.offers if o.product_id == "P-VPB-REV")
    # Ranked below the pick, so it costs more; the gap is what would make it the better choice.
    assert alt["cost_gap"] == rev_offer.cost - d.chosen.cost > 0
    assert r.ledger[alt["evidence"]].rule_id == "V01"


def test_market_case_without_an_eligible_vpbank_product_names_the_blocking_rules(store):
    # SME0216: 12-month revenue 7.18 billion is under P-VPB-REV's 8 billion minimum (condition 4),
    # and with no collateral and CIC group 2 it fails condition 10 too. Nothing else blocks it.
    r = evaluate_case(store, "SME0216")
    case, rev = r.data.case, _rev(store)
    assert case["pham_vi_tu_van"] == "thi_truong" and case["loai_tsbd"] == "khong"
    assert int(case["doanh_thu_12_thang_vnd"]) < int(rev["doanh_thu_toi_thieu_vnd"])
    assert int(case["nhom_no_cic"]) == 2 <= int(rev["cic_toi_da"]) and int(case["no_qua_han"]) == 0
    assert int(case["so_thang_hoat_dong"]) >= int(rev["so_thang_hoat_dong_toi_thieu"])
    assert int(case["doanh_thu_san_cho_ve_vnd"]) == 0
    d = r.decision
    assert not d.chosen.is_vpbank
    alt = d.vpbank_alternative
    assert (alt["product"], alt["eligible"], alt["blocking_rules"]) == ("P-VPB-REV", False, ["E04", "E10"])
    assert alt["fix_hints"] and r.ledger[alt["evidence"]].rule_id == "V01"


def test_every_decision_figure_traces_to_evidence(results):
    for r in results.values():
        assert r.decision.evidence in r.ledger
        for o in r.offers:
            assert all(eid in r.ledger for eid in o.evidence.values())
        assert all(a.evidence in r.ledger for a in r.actions)
        assert all(rec.case_id == r.data.case_id for rec in r.ledger.records())


def _variant(store, sme_id, case_changes=None, product_changes=None):
    """Evaluates a case after changing its row or product rows, for branches the data lacks."""
    data = store.load_case(sme_id)
    data = replace(data, case={**data.case, **(case_changes or {})})
    products = [{**p, **(product_changes or {}).get(p["ma_san_pham"], {})} for p in store.products()]
    return evaluate(data, products)


def _failures(result):
    return {e.product_id: e.failed_rules for e in result.eligibility}


def test_household_cannot_use_enterprise_products_or_hkd_outside_its_industries(store):
    # SME1333 is a logistics household: P-VPB-HKD lists only five household industries.
    failures = _failures(evaluate_case(store, "SME1333"))
    assert failures["P-VPB-HKD"] == ("E05",)
    assert failures["P-VPB-FACT"][0] == "E01b"
    assert failures["P-VPB-OD-HDDT"] == ()  # doi_tuong = all


def test_existing_vpbank_limit_needs_vpbank_as_main_bank(store):
    assert _failures(evaluate_case(store, "SME1091"))["P-VPB-LIMIT"] == ()
    moved = _variant(store, "SME1091", {"ngan_hang_chinh": "Vietcombank"})
    assert _failures(moved)["P-VPB-LIMIT"] == ("E06b",)


def test_agricultural_product_needs_agricultural_assets_and_repays_at_harvest(store):
    assert "E08c" in _failures(evaluate_case(store, "SME0009"))["P-AGR-SEA"]  # inventory, not farm assets
    r = evaluate_case(store, "SME0010")  # kho_nong_san, harvest expected 2027-04-08
    assert _failures(r)["P-AGR-SEA"] == ()
    offer = next(o for o in r.offers if o.product_id == "P-AGR-SEA")
    assert (offer.repayment_source["kind"], offer.repayment_source["date"]) == ("nong_san", "2027-04-08")


def test_offer_under_minimum_amount_is_dropped(store):
    # SME1245 has 4,178,000 of unused limit, under the 50 million minimum.
    r = evaluate_case(store, "SME1245")
    limit = next(o for o in r.offers if o.product_id == "P-VPB-LIMIT")
    assert (limit.amount, limit.excluded_by) == (4_178_000, "P07")
    assert r.decision.chosen.product_id != "P-VPB-LIMIT"


def test_offer_used_well_past_its_tenor_is_dropped(store):
    r = _variant(store, "SME1245", product_changes={"P-VPB-OD-HDDT": {"ky_han_toi_da_ngay": "1"}})
    assert next(o for o in r.offers if o.product_id == "P-VPB-OD-HDDT").excluded_by == "P08"
    assert r.decision.chosen.product_id == "P-VPB-GROW"


def test_partial_cover_and_no_cover_when_caps_are_below_the_need(store):
    # 300 million less cash: need 735m, cash back above the buffer in week 13, both
    # unsecured products capped at 500m, so the best covers 68%.
    lower = {"tien_kha_dung_vnd": "-173606000"}
    partial = _variant(store, "SME1245", lower)
    assert (partial.cash.need, partial.cash.recovery_week) == (735_000_000, 13)
    assert partial.decision.outcome == "tai_tro_mot_phan_va_von_chu"
    assert Decimal("0.45") <= partial.decision.chosen.coverage < Decimal("0.70")
    capped = {p: {"han_muc_toi_da_vnd": "200000000"} for p in ("P-VPB-OD-HDDT", "P-VPB-GROW")}
    assert _variant(store, "SME1245", lower, capped).decision.outcome == "chua_du_nguon_tin_dung"


def _action(result, rule_id):
    return next((a for a in result.actions if a.rule_id == rule_id), None)


def _need_with_shift(cash, amount, first_week, last_week):
    """Need when every balance from first_week to last_week (inclusive) rises by amount."""
    balances = [b + amount if first_week <= k <= last_week else b for k, b in enumerate(cash.balances, 1)]
    return -(-max(0, cash.buffer - min(balances)) // 1_000_000) * 1_000_000


def test_supplier_deferral_moves_the_bill_behind_the_shortage(results):
    # SME0009: week 4 outflow is the run rate, payroll and bill AP-SME0009-0037. Moving the
    # bill from 25 Dec to 24 Jan (week 8) lifts weeks 4 to 7 only; cash stays short until week 21.
    r = results["SME0009"]
    a = _action(r, "N01")
    assert (a.document, a.amount, str(a.from_date), str(a.to_date)) == (
        "AP-SME0009-0037",
        5_779_504_000,
        "2026-12-25",
        "2027-01-24",
    )
    assert a.need_after == _need_with_shift(r.cash, a.amount, 4, 7) == 4_806_000_000
    assert a.cost is None
    # The balance line if the supplier agrees: weeks 4 to 7 higher by the bill, the rest as forecast.
    after = r.ledger[a.evidence].output["balances_after"]
    assert [x - b for x, b in zip(after, r.cash.balances)] == [a.amount if 4 <= k <= 7 else 0 for k in range(1, 27)]
    assert min(after) == r.ledger[a.evidence].output["lowest_after"]


@pytest.mark.parametrize(
    ("sme_id", "reasons"),
    [
        # No need at all: nothing to defer or collect early; the margin covers operating cost.
        ("SME0003", {"N01": "khong_thieu_von", "N02": "khong_thieu_von", "N03": "khong_lo_van_hanh"}),
        # The bill due by the lowest week is no larger than the week's run-rate outflow.
        ("SME0002", {"N01": "nam_trong_chi_thuong_xuyen", "N03": "khong_lo_van_hanh"}),
        # Deferring the bill leaves the need as it is, and no buyer has confirmed an invoice.
        (
            "SME0062",
            {"N01": "khong_giam_nhu_cau", "N02": "khong_co_hoa_don_da_xac_nhan", "N03": "khong_lo_van_hanh"},
        ),
    ],
)
def test_an_n_rule_that_finds_no_action_records_why(store, sme_id, reasons):
    r = evaluate_case(store, sme_id)
    skipped = {e.rule_id: e.output for e in r.ledger.records() if e.rule_id[0] == "N" and not e.output["applies"]}
    assert {rule: out["reason"] for rule, out in skipped.items()} == reasons
    # A rule that skipped proposes no action; every other N rule did.
    assert {a.rule_id for a in r.actions} == {"N01", "N02", "N03"} - reasons.keys()


def test_supplier_deferral_picks_the_large_bill_not_a_routine_one(results):
    # Week 3 of SME1091 also holds the routine bill AP-SME1091-0037 (1.29bn); only the 4.8bn
    # bill is a one-off item in the forecast.
    assert _action(results["SME1091"], "N01").document == "AP-SME1091-0036"


def test_early_collection_of_confirmed_invoice_closes_the_need_cheaper_than_factoring(results):
    # AR-SME1091-0061 (5,519m, expected 11 Feb, week 11) paid at the start of week 3 (17 Dec),
    # the first week below the buffer: 56 days early at 6% a year.
    r = results["SME1091"]
    a = _action(r, "N02")
    assert (a.document, str(a.from_date), str(a.to_date)) == ("AR-SME1091-0061", "2027-02-11", "2026-12-17")
    assert a.cost == 50_805_041  # 5,519,000,000 x 0.06 x 56 / 365
    assert a.need_after == _need_with_shift(r.cash, a.amount, 3, 10) == 0
    factoring = next(o for o in r.offers if o.product_id == "P-VPB-FACT")
    assert a.cost < factoring.cost


def test_a_scenario_reruns_n01_with_the_rms_extension_in_its_own_ledger(results):
    # SME0009 with 60 days instead of 30: bill AP-SME0009-0037 moves from 25 Dec to 23 Feb, in
    # week 12 (18-24 Feb), so weeks 4 to 11 rise by 5,779,504,000. The lowest balance is then
    # week 13's -4,285,951,000 from the forecast; with the 345,848,000 buffer the need is
    # 4,631,799,000, rounded up to 4,632,000,000.
    r = results["SME0009"]
    records, actions, decision = [asdict(e) for e in r.ledger.records()], list(r.actions), r.decision
    s = run_scenario(r, 1, "N01", extension_days=60)
    out = s.ledger[s.evidence].output
    assert s.evidence == "EV-SME0009-S1-N01" and s.evidence not in r.ledger
    assert (out["document"], out["to_date"]) == ("AP-SME0009-0037", "2027-02-23")
    assert out["need_after"] == _need_with_shift(r.cash, 5_779_504_000, 4, 11) == 4_632_000_000
    assert out["need_reduction"] == r.cash.need - 4_632_000_000
    inputs = s.ledger[s.evidence].inputs
    assert inputs["scenario.extension_days"] == 60 and "params.SUPPLIER_EXTENSION_DAYS" not in inputs
    assert s.assumptions == {"extension_days": 60, "share_pct": "100"}
    # The case's own ledger, actions and decision are as they were.
    assert [asdict(e) for e in r.ledger.records()] == records and r.actions == actions and r.decision is decision
    assert _action(r, "N01").need_after == 4_806_000_000


def test_a_scenario_reruns_n02_with_a_share_and_a_discount(results):
    # Half of AR-SME1091-0061 collected 56 days early at 8% a year: 2,759,500,000 x 0.08 x 56 / 365.
    r = results["SME1091"]
    s = run_scenario(r, 2, "N02", share_pct="50", discount_annual_pct=Decimal(8))
    out = s.ledger[s.evidence].output
    assert s.evidence == "EV-SME1091-S2-N02" and out["document"] == "AR-SME1091-0061"
    assert (out["amount"], out["cost"]) == (2_759_500_000, 33_870_027)
    assert out["need_after"] == _need_with_shift(r.cash, 2_759_500_000, 3, 10)
    assert s.assumptions == {"share_pct": "50", "discount_annual_pct": "8"}


@pytest.mark.parametrize(
    ("sme_id", "rule", "assumptions", "reason"),
    [
        ("SME0009", "N01", {"extension_days": 91}, "từ 1 đến 90"),
        ("SME0009", "N01", {"extension_days": 0}, "từ 1 đến 90"),
        ("SME0009", "N01", {"share_pct": 5}, "từ 10 đến 100"),
        ("SME1091", "N02", {"discount_annual_pct": 40}, "từ 0 đến 36"),
        ("SME1091", "N02", {"extension_days": 60}, "chỉ áp dụng cho N01"),
        ("SME0009", "N02", {}, "không có biện pháp N02"),
        ("SME0009", "D05", {}, "chỉ chạy lại N01, N02"),
    ],
)
def test_a_scenario_out_of_range_or_without_its_action_is_refused(results, sme_id, rule, assumptions, reason):
    with pytest.raises(ScenarioRefused, match=reason):
        run_scenario(results[sme_id], 1, rule, **assumptions)


def test_loss_making_case_gets_the_monthly_gap_to_close_instead(results):
    # SME0007: (0.2514 - 0.1524) x 27,816,896,000 / 12 = 229,489,392, rounded up to a thousand.
    r = results["SME0007"]
    assert _action(r, "N03").amount == 229_490_000
    assert r.decision.outcome == "khong_nen_vay_thieu_hut_co_cau"  # actions inform, D still decides


def test_no_shortage_proposes_no_cash_actions(results):
    assert [a.rule_id for a in results["SME0131"].actions] == []


def test_same_data_gives_same_evidence(store):
    first = evaluate_case(store, "SME0009").ledger.records()
    assert first == evaluate_case(store, "SME0009").ledger.records()


def _offer(result, product_id):
    return next(o for o in result.offers if o.product_id == product_id)


def _availability(offer):
    return {d["code"]: d["available"] for d in offer.documents}


def test_documents_per_offer_follow_the_funding_source_and_the_credit_file(results, store):
    # SME1091's credit_file_items: dk_kd and to_khai_thue 'thieu', uy_quyen_cic, sao_ke, bctc 'co_san'.
    # Factoring lends against a receivable, so it adds the invoice and the buyer's confirmation,
    # which the data package does not track (None).
    fact = _offer(results["SME1091"], "P-VPB-FACT")
    assert _availability(fact) == {
        "dk_kd": False,
        "uy_quyen_cic": True,
        "bctc": True,
        "to_khai_thue": False,
        "sao_ke": True,
        "phuong_an_su_dung_von": None,
        "hoa_don_ban_hang": None,
        "xac_nhan_cong_no": None,
    }
    p09 = results["SME1091"].ledger[fact.evidence["P09"]]
    assert p09.output["missing"] == ["dk_kd", "to_khai_thue"]
    # Drawing on an approved limit needs only the request and proof of use.
    limit = _availability(_offer(results["SME1091"], "P-VPB-LIMIT"))
    assert set(limit) == {"de_nghi_giai_ngan", "chung_tu_muc_dich_su_dung"}
    # SME0071 has all five general documents; the hard-collateral overdraft adds the collateral file.
    vcb = _availability(_offer(evaluate_case(store, "SME0071"), "P-VCB-OD"))
    assert [c for c, ok in vcb.items() if ok is False] == []
    assert vcb["ho_so_tsbd"] is None
    # A household (SME1301) registers with dk_hkd instead of dk_kd; its sao_ke is 'thieu'.
    hkd = _availability(_offer(evaluate_case(store, "SME1301"), "P-VPB-HKD"))
    assert "dk_kd" not in hkd
    assert (hkd["dk_hkd"], hkd["sao_ke"]) == (True, False)


def test_risk_flags_per_offer_read_existing_evidence(results, store):
    # SME1091 factoring: repaid by AR-SME1091-0061, covers all 4,035m, disburses in 4 days against
    # 16 to the 19 Dec payment plus 7 days of self-bridging, 66 days within 180, no collateral; only
    # the rate band is illustrative.
    assert _offer(results["SME1091"], "P-VPB-FACT").risk_flags == ("lai_suat_minh_hoa",)
    # The Hilo overdraft is unsecured and repaid from recovering cash, capped at 500m of the need,
    # and its 1.7%/month is published, so the rate is not flagged.
    assert _offer(results["SME1091"], "P-VPB-OD-HDDT").risk_flags == ("khong_chung_tu_tra_no", "phu_mot_phan")
    sme0071 = evaluate_case(store, "SME0071")
    # MB lends 40% of the 3,125m real estate: 1,250m of the 1,719m need, against collateral.
    assert _offer(sme0071, "P-MB-WC").risk_flags == (
        "khong_chung_tu_tra_no",
        "phu_mot_phan",
        "can_tsbd",
        "lai_suat_minh_hoa",
    )
    # P-VPB-REV takes collateral as an option; SME0071 pledges real estate, so it is flagged.
    assert "can_tsbd" in _offer(sme0071, "P-VPB-REV").risk_flags
    assert _offer(sme0071, "P-TCB-OD").risk_flags == ("khong_chung_tu_tra_no", "lai_suat_minh_hoa")
    # SME0007's cash never recovers: nothing repays, which P10 reports as no repayment document.
    assert all("khong_chung_tu_tra_no" in o.risk_flags for o in results["SME0007"].offers)
    for o in results["SME1091"].offers:
        assert results["SME1091"].ledger[o.evidence["P10"]].output == list(o.risk_flags)


def test_late_and_over_tenor_offers_are_flagged(store):
    # A 20-day disbursement misses SME0071's 21 Dec payment (18 days away, no self-bridging). Cash
    # is back at the buffer by 20 Jan, so the facility is used 28 days, past a 20-day tenor but
    # within 1.5 times it, so P08 keeps it in the ranking.
    changes = {"P-VPB-REV": {"so_ngay_giai_ngan": "20", "ky_han_toi_da_ngay": "20"}}
    offer = _offer(_variant(store, "SME0071", product_changes=changes), "P-VPB-REV")
    assert (offer.days_of_use, offer.excluded_by) == (28, None)
    assert "tre_han_chi" in offer.risk_flags and "vuot_ky_han" in offer.risk_flags


def test_english_wording_keeps_every_blank():
    # The web app's typecheck compares the keys; a lost or renamed {blank} would only show on screen.
    def blanks(node):
        if isinstance(node, str):
            return sorted(re.findall(r"\{(\w+)\}", node))
        items = node.items() if isinstance(node, dict) else enumerate(node)
        return {k: blanks(v) for k, v in items if k != "_huong_dan"}

    folder = ROOT / "packages" / "engine" / "engine"
    vi, en = (json.loads((folder / f"terms.{lang}.json").read_text(encoding="utf-8")) for lang in ("vi", "en"))
    assert blanks(en) == blanks(vi)
