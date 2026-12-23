"""O rules: a valid draft passes every rule, and each kind of bad draft fails the rule meant for it."""

import re
from dataclasses import replace

import pytest
from engine import DataStore, evaluate_case
from engine.output_check import SECTIONS, Draft, check_answer, check_draft, render, sections
from engine.scenarios import run_scenario

FACT = "P-VPB-FACT"
SME1091_TEXT = (
    "## Vì sao doanh nghiệp thiếu tiền\n"
    "Số dư dự báo thấp nhất là {{EV-SME1091-C02.lowest}} vào tuần {{EV-SME1091-C02.lowest_week}}. "
    "Cộng mức an toàn, nhu cầu vốn là {{EV-SME1091-C04.need}}.\n\n"
    "## Cách vay được khuyến nghị\n"
    f"Đề xuất bao thanh toán {FACT} số tiền {{{{EV-SME1091-P01-{FACT}.amount}}}}. "
    "P-VPB-REV không dùng được vì E10: chưa có tài sản bảo đảm.\n\n"
    "## Chi phí và nguồn trả nợ\n"
    f"Chi phí {{{{EV-SME1091-P04-{FACT}}}}}, trả bằng hóa đơn {{{{EV-SME1091-P02-{FACT}.repayment_source.id}}}} "
    f"thu ngày {{{{EV-SME1091-P02-{FACT}.repayment_source.date}}}}. Rủi ro: hóa đơn về chậm thì chi phí tăng.\n\n"
    "## Việc nên làm\n"
    "Ngân hàng không cam kết cho vay."
)
SME1091_ACTIONS = (
    " Rẻ hơn vay: nếu người mua trả sớm hóa đơn {{EV-SME1091-N02.document}} vào "
    "{{EV-SME1091-N02.to_date}}, nhu cầu còn {{EV-SME1091-N02.need_after}} với chiết khấu "
    "{{EV-SME1091-N02.cost}}. Nếu nhà cung cấp gia hạn hóa đơn {{EV-SME1091-N01.document}} đến "
    "{{EV-SME1091-N01.to_date}}, nhu cầu còn {{EV-SME1091-N01.need_after}}."
)
SME1091_TEXT += SME1091_ACTIONS
SME1091_DRAFT = Draft("tai_tro_thieu_hut", FACT, SME1091_TEXT)


@pytest.fixture(scope="module")
def store():
    s = DataStore()
    yield s
    s.close()


@pytest.fixture(scope="module")
def sme1091(store):
    return evaluate_case(store, "SME1091")


def failed(draft, result):
    return {c.rule_id for c in check_draft(draft, result) if not c.passed}


def headed(result, text):
    """A draft body under its outcome's headings (O10), for tests about the other rules."""
    return "".join(f"## {h}\n" for h in SECTIONS[result.decision.outcome]) + text


def test_braces_that_are_not_a_placeholder_fail_o01(sme1091):
    # A model wrapped the product id as a placeholder; the customer would read the braces as they are.
    for stray in (f"Vay {{{{{FACT}}}}} là dự phòng.", "Xem {{ghi chú}}.", "Thiếu dấu đóng {{EV-SME1091-C03"):
        text = SME1091_TEXT + " " + stray
        assert failed(replace(SME1091_DRAFT, text=text), sme1091) == {"O01"}, stray


def test_valid_draft_passes_every_rule(sme1091):
    assert failed(SME1091_DRAFT, sme1091) == set()
    negated = SME1091_TEXT + " Tiền vay trả thẳng nhà cung cấp và không dùng để trả dư nợ hiện hữu."
    assert failed(replace(SME1091_DRAFT, text=negated), sme1091) == set()


def test_an_answer_may_cite_a_scenario_but_a_draft_never_does(sme1091):
    s = run_scenario(sme1091, 1, "N01", extension_days=60)
    sentence = " Nếu được gia hạn thêm, nhu cầu còn {{" + s.evidence + ".need_after}}."
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + sentence), sme1091) == {"O01"}
    checks = {c.rule_id: c.passed for c in check_answer(sentence, sme1091, [s.ledger])}
    assert checks == {"O01": True, "O02": True, "O04": True, "O06": True, "O08": True, "O09": True}
    assert not next(c for c in check_answer(sentence, sme1091) if c.rule_id == "O01").passed


def test_an_answer_names_only_rules_that_ran_and_products_of_the_case(sme1091):
    def answer_fails(text, scenarios=()):
        return {c.rule_id for c in check_answer(text, sme1091, scenarios) if not c.passed}

    decided = sme1091.decision.rule_id
    assert answer_fails(f"Kết luận theo {decided}; E10 chặn P-VPB-REV, còn O04 chặn lời hứa duyệt vay.") == set()
    # A D rule that did not decide this case, and a code no rule has, rest on no evidence.
    other = "D02" if decided != "D02" else "D03"
    assert answer_fails(f"Hồ sơ rơi vào {other}.") == {"O09"}
    assert answer_fails("Sản phẩm bị chặn bởi E99.") == {"O09"}
    # A rule that ran only in a what-if scenario counts once that scenario is passed in.
    s = run_scenario(sme1091, 1, "N01", extension_days=60)
    assert answer_fails("Kịch bản theo N01.", [s.ledger]) == set()
    # O02 now holds for answers: no product the case does not have, no product but D's recommended,
    # and an ineligible product only with a rule it failed.
    assert answer_fails("Có thể xem thêm P-VPB-GOLD.") == {"O02"}
    assert answer_fails("Nên vay P-VPB-REV.") == {"O02"}
    assert answer_fails(f"Nên dùng {FACT} như kết luận.") == set()
    # Only the rules asked for run, as an answer logged under an earlier set replays.
    assert [c.rule_id for c in check_answer(f"Hồ sơ rơi vào {other}.", sme1091, rules=["O01", "O06"])] == [
        "O01",
        "O06",
    ]


def test_an_answer_may_name_the_cases_documents_and_any_rule_but_a_draft_names_documents_by_placeholder(sme1091):
    def answer_fails(text):
        return {c.rule_id for c in check_answer(text, sme1091) if not c.passed}

    named = "Theo N02, người mua có thể trả sớm hóa đơn AR-SME1091-0061."
    assert answer_fails(named) == set()
    # A document the evidence never names is an untraced figure, and another customer's is masked data too.
    assert answer_fails("Hóa đơn AR-SME1091-9999 trả sớm được.") == {"O01"}
    assert answer_fails("Hóa đơn AR-SME0002-0061 trả sớm được.") == {"O01", "O06"}
    # A draft, which the customer reads, may name a rule N.. but gives its documents as placeholders.
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + " Xem thêm N02."), sme1091) == set()
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + " " + named), sme1091) == {"O01"}


def test_render_fills_figures_from_the_ledger(sme1091):
    text = render(SME1091_TEXT, sme1091.ledger)
    assert "-3.157.704.000" in text and "116.097.452" in text and "AR-SME1091-0061" in text
    assert "thu ngày 11/02/2027." in text  # an ISO date in the ledger reads as dd/mm/yyyy
    assert "{{" not in text


def test_a_figure_recorded_only_as_an_input_is_cited_by_its_key_and_rates_read_as_percent(store, sme1091):
    p04 = f"EV-SME1091-P04-{FACT}"
    text = f"Lãi suất năm {{{{{p04}.rate}}}}, phí {{{{{p04}.financing_products.phi_khoan_vay_pct}}}}."
    assert {c.rule_id for c in check_answer(text, sme1091) if not c.passed} == set()
    # The ledger keeps 0.1370 and 0.004; the cost stays a sum of money.
    assert render(text, sme1091.ledger) == "Lãi suất năm 13,7%, phí 0,4%."
    assert render(f"{{{{{p04}}}}}", sme1091.ledger) == "116.097.452"
    mb = "EV-SME0009-P04-P-MB-WC"
    both = f"{{{{EV-SME0009-P03-P-MB-WC}}}} {{{{{mb}.rate}}}} {{{{{mb}.financing_products.phi_khoan_vay_pct}}}}"
    assert render(both, evaluate_case(store, "SME0009").ledger) == "10,36% 10,36% 0,8%"
    for key in ("phi_khoan_vay_pct", "financing_products.lai_suat", "rate.value"):
        bad = text.replace("financing_products.phi_khoan_vay_pct", key)
        assert "O01" in {c.rule_id for c in check_answer(bad, sme1091) if not c.passed}, key


@pytest.mark.parametrize(
    "change, expected",
    [
        ({"text": SME1091_TEXT + " Lãi suất khoảng 13,7%/năm."}, {"O01"}),
        ({"text": SME1091_TEXT + " {{EV-SME1091-C04.no_such_field}}"}, {"O01"}),
        ({"text": SME1091_TEXT + " {{EV-SME1091-C04}}"}, {"O01"}),  # a whole record is not a figure
        ({"text": SME1091_TEXT + " So với {{EV-SME0009-C04.need}}."}, {"O01", "O06"}),
        ({"outcome": "khong_can_von"}, {"O02"}),
        ({"product_id": "P-VPB-GROW"}, {"O02"}),  # eligible, but not what the D rule chose
        ({"text": SME1091_TEXT.replace("vì E10", "vì thiếu điều kiện")}, {"O02"}),
        ({"text": SME1091_TEXT + " P-BIDV-FACT rẻ hơn."}, {"O02"}),  # outside VPBank scope
        ({"text": re.sub(r", trả bằng[^\n]*", ".", SME1091_TEXT)}, {"O03"}),
        ({"text": SME1091_TEXT.split(" Rẻ hơn vay")[0]}, {"O07"}),
        ({"text": SME1091_TEXT + " Khoản vay đã được duyệt."}, {"O04"}),
        ({"text": SME1091_TEXT + " Ngân hàng cam kết cho vay trong tuần này."}, {"O04"}),
        ({"text": SME1091_TEXT + " Tiền sẽ được giải ngân trước hạn."}, {"O04"}),
        ({"text": SME1091_TEXT + " Khách hàng: Công ty TNHH MTV Thịnh Nguyên Đồng Bằng."}, {"O06"}),
        ({"text": SME1091_TEXT + " MST SYN0001091."}, {"O01", "O06"}),
        ({"text": SME1091_TEXT + " Có thể dùng khoản vay để tất toán hạn mức hiện hữu."}, {"O08"}),
        ({"text": SME1091_TEXT + " Một phần tiền vay nên trả bớt dư nợ tại ngân hàng chính."}, {"O08"}),
        ({"text": SME1091_TEXT + " Tiền vay không trả nợ ngân hàng, nhưng có thể đảo nợ sau."}, {"O08"}),
        ({"text": SME1091_TEXT + " Dùng tiền vay trả nợ hiện hữu."}, {"O08"}),
        ({"text": SME1091_TEXT + " Có thể dùng tiền vay để trả nợ."}, {"O08"}),
        ({"text": SME1091_TEXT + " Nên đáo hạn khoản vay cũ trước."}, {"O08"}),
        ({"text": SME1091_TEXT + " Phần dư dùng thanh toán dư nợ thẻ."}, {"O08"}),
        ({"text": SME1091_TEXT + " Use it to repay the existing bank debt."}, {"O08"}),
        # A negation in an earlier clause, or across a line break, does not cover the claim.
        ({"text": SME1091_TEXT + " Không cần tài sản bảo đảm và có thể dùng tiền để trả dư nợ cũ."}, {"O08"}),
        ({"text": SME1091_TEXT + "\n- Không cần thế chấp\n- Dùng khoản vay để tất toán hạn mức hiện hữu"}, {"O08"}),
        ({"text": SME1091_TEXT + " Nếu không đủ tiền thì dùng tiền vay tất toán hạn mức."}, {"O08"}),
        # A prohibition on one use does not cover a use the next clause allows, nor does a
        # negation of something other than using the money.
        ({"text": SME1091_TEXT + " Không dùng tiền vay trả lương nhưng dùng để trả nợ ngân hàng cũ."}, {"O08"}),
        ({"text": SME1091_TEXT + " Doanh nghiệp không có tài sản nên dùng tiền vay trả nợ ngân hàng cũ."}, {"O08"}),
    ],
)
def test_each_bad_draft_fails_its_rule(sme1091, change, expected):
    assert failed(replace(SME1091_DRAFT, **change), sme1091) == expected


@pytest.mark.parametrize(
    "sentence",
    [
        " Tiền vay không dùng để trả nợ hiện hữu.",
        " Đảo nợ là không được phép.",
        " The loan will not be used to refinance any debt.",
        # Two refusals the assistant wrote, which O08 once withheld: the prohibition is on using the
        # money, more than three words before the purpose, and covers both purposes joined by hay.
        " Tiền vay không được dùng vào mục đích trả nợ ngân hàng cũ.",
        " Không được dùng tiền vay để trả nợ ngân hàng cũ hay tất toán khoản vay hiện có.",
        # Repaying the new loan from its source is what O03 asks a draft to say.
        " Khoản vay được tất toán bằng tiền thu hóa đơn.",
        " Doanh nghiệp trả hết dư nợ khoản vay này khi người mua thanh toán.",
        " Nguồn trả nợ hiện tại là hóa đơn đã xác nhận.",
    ],
)
def test_draft_may_rule_out_refinancing_and_describe_repaying_the_new_loan(sme1091, sentence):
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + sentence), sme1091) == set()


@pytest.mark.parametrize(
    "sentence",
    [
        " Co the dung tien vay de tra no cu.",
        " Dùng tiền vay trả no cu.",  # accents on some words only
        " Dung Khoan Vay De TAT TOAN Han Muc Hien Huu.",
        " Phan du nen tra bot du no tai ngan hang chinh.",
        " Sau do co the DAO NO.",
        " Không cần thế chấp va co the dung tien de tra du no cu.",  # the negation is in another clause
        " Nen dao han khoan vay cu truoc.",
    ],
)
def test_debt_repayment_wording_fails_without_diacritics(sme1091, sentence):
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + sentence), sme1091) == {"O08"}


@pytest.mark.parametrize(
    "sentence",
    [
        " Tien vay KHONG dung de tra no hien huu.",
        " Dao no la khong duoc phep.",
        " Nguon tra no hien tai la hoa don da xac nhan.",
        # Words that only collide with trả and cũ once the diacritics are gone.
        " RM kiểm tra dư nợ hiện tại trên CIC.",
        " Doanh nghiệp trả nợ theo kế hoạch cụ thể.",
    ],
)
def test_unaccented_or_colliding_words_do_not_fail_o08(sme1091, sentence):
    assert failed(replace(SME1091_DRAFT, text=SME1091_TEXT + sentence), sme1091) == set()


def test_market_case_draft_must_show_the_vpbank_alternative(store):
    r = evaluate_case(store, "SME0009")
    base = (
        "Nhu cầu vốn {{EV-SME0009-C04.need}}. Đề xuất P-MB-WC, chi phí {{EV-SME0009-P04-P-MB-WC}}, "
        "trả từ dòng tiền hồi phục ngày {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. "
        "Rủi ro: tiền về chậm, và khoản vay cần hàng tồn kho làm bảo đảm. "
        "Gia hạn hóa đơn nhà cung cấp chỉ giảm nhu cầu {{EV-SME0009-N01.need_reduction}}."
    )
    alternative = " Phương án VPBank gần nhất là P-VPB-REV, đắt hơn {{EV-SME0009-V01.cost_gap}}."
    assert failed(Draft("tai_tro_thieu_hut", "P-MB-WC", headed(r, base + alternative)), r) == set()
    assert failed(Draft("tai_tro_thieu_hut", "P-MB-WC", headed(r, base)), r) == {"O05"}


def test_blocked_vpbank_alternative_must_cite_its_blocking_rule(store):
    r = evaluate_case(store, "SME0004")
    alt = r.decision.vpbank_alternative
    assert (alt["product"], alt["eligible"], alt["blocking_rules"]) == ("P-VPB-REV", False, ["E10"])
    pick = r.decision.chosen.product_id
    base = (
        f"Đề xuất {pick}, trả bằng {{{{EV-SME0004-P02-{pick}.repayment_source.id}}}} "
        f"ngày {{{{EV-SME0004-P02-{pick}.repayment_source.date}}}}. Rủi ro: bên mua trả chậm. "
        "Người mua trả sớm thì nhu cầu còn {{EV-SME0004-N02.need_after}}; "
        "nhà cung cấp gia hạn thì còn {{EV-SME0004-N01.need_after}}. "
        "Phương án VPBank gần nhất ({{EV-SME0004-V01.product}}) là P-VPB-REV"
    )
    assert failed(Draft("tai_tro_thieu_hut", pick, headed(r, base + ", bị chặn bởi E10.")), r) == set()
    # Without the rule, both O02 (ineligible product named) and O05 fail.
    assert failed(Draft("tai_tro_thieu_hut", pick, headed(r, base + ".")), r) == {"O02", "O05"}


def test_do_not_borrow_draft_names_no_product(store):
    r = evaluate_case(store, "SME0007")
    text = (
        "Dòng tiền ròng âm {{EV-SME0007-D02.first_block_net}} đồng rồi {{EV-SME0007-D02.second_block_net}} "
        "đồng trong hai khối liền nhau và chưa có nguồn trả nợ (D02), nên khoản vay {{EV-SME0007-C04.need}} "
        "chỉ kéo dài thiếu hụt. P-VCB-OD vẫn đủ điều kiện hồ sơ nhưng không nên dùng. Thay vào đó cần giảm chi phí "
        "hoặc tăng biên khoảng {{EV-SME0007-N03.monthly_gap}} mỗi tháng."
    )
    assert failed(Draft("khong_nen_vay_thieu_hut_co_cau", None, headed(r, text)), r) == set()
    assert failed(Draft("tai_tro_thieu_hut", "P-VCB-OD", headed(r, text)), r) == {"O02"}


@pytest.mark.parametrize(
    "sentence",
    [
        "Nên vay P-VCB-OD để bù phần thiếu.",
        "Phương án đề xuất là P-VCB-OD.",
        "Doanh nghiep nen vay P-VCB-OD ngay.",  # without diacritics
    ],
)
def test_wording_that_recommends_a_loan_fails_o02_when_the_decision_lends_nothing(store, sentence):
    r = evaluate_case(store, "SME0007")
    text = "Cần giảm chi phí hoặc tăng biên lợi nhuận {{EV-SME0007-N03.monthly_gap}} mỗi tháng. " + sentence
    assert failed(Draft("khong_nen_vay_thieu_hut_co_cau", None, headed(r, text)), r) == {"O02"}
    # Ruling the product out is not recommending it.
    ruled_out = text.replace(sentence, "Không nên vay P-VCB-OD lúc này.")
    assert failed(Draft("khong_nen_vay_thieu_hut_co_cau", None, headed(r, ruled_out)), r) == set()


def test_recommending_another_product_than_the_decision_fails_o02(sme1091):
    wrong = replace(SME1091_DRAFT, text=SME1091_DRAFT.text + " Nên vay P-VPB-REV thay vì bao thanh toán.")
    [o02] = [c for c in check_draft(wrong, sme1091) if c.rule_id == "O02"]
    assert not o02.passed and "recommends P-VPB-REV" in o02.detail


@pytest.mark.parametrize(
    "sentence, fails",
    [
        (" Thiếu hụt này mang tính cơ cấu.", True),
        (" Thieu hut mang tinh co cau.", True),  # without diacritics
        (" Thiếu hụt không chỉ do một tuần cao điểm.", True),
        (" Về sau còn thiếu {{EV-SME1091-D05.first_block_net}} đồng.", True),
        (" Thiếu hụt có tính chất cơ cấu và kéo dài.", True),
        (" Thiếu hụt không đơn thuần do một tuần cao điểm.", True),
        (" Thiếu hụt không chỉ mang tính cơ cấu.", True),
        (" Thiếu hụt này có nguyên nhân cơ cấu.", True),
        (" Thiếu hụt không chỉ do chậm thu mà còn do một khoản chi lớn.", False),
        (" Doanh nghiệp không đủ tiền vì thiếu hụt mang tính cơ cấu.", True),
        (" Thiếu hụt này không mang tính cơ cấu.", False),
        (" Thiếu hụt này không phải là vấn đề mang tính cơ cấu.", False),
        (" Chưa có dấu hiệu cho thấy thiếu hụt mang tính cơ cấu.", False),
        (" Do đó cơ cấu lại lịch chi sẽ giúp giảm nhu cầu.", False),
        (" Khoản vay không chỉ là giải pháp tạm thời.", False),
        (" Nên xem lại cơ cấu chi phí.", False),
    ],
)
def test_a_draft_that_recommends_a_loan_never_calls_the_shortage_structural(sme1091, sentence, fails):
    draft = replace(SME1091_DRAFT, text=SME1091_TEXT + sentence)
    assert failed(draft, sme1091) == ({"O02"} if fails else set())
    assert all(c.passed for c in check_draft(draft, sme1091, edition=1))


def test_a_loan_draft_names_the_risks_and_the_collateral_the_loan_needs(sme1091, store):
    no_risk = replace(SME1091_DRAFT, text=SME1091_TEXT.replace(" Rủi ro: hóa đơn về chậm thì chi phí tăng.", ""))
    assert failed(no_risk, sme1091) == {"O03"}
    assert all(c.passed for c in check_draft(no_risk, sme1091, edition=1))
    denied = replace(no_risk, text=no_risk.text + " Khoản vay không có rủi ro.")
    assert failed(denied, sme1091) == {"O03"}
    # P-MB-WC takes inventory as collateral; saying it needs none is as wrong as not saying.
    r = evaluate_case(store, "SME0009")
    base = (
        "Đề xuất P-MB-WC, trả ngày {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. Rủi ro là tiền về chậm. "
        "P-VPB-REV đắt hơn {{EV-SME0009-V01.cost_gap}}. Gia hạn giảm nhu cầu {{EV-SME0009-N01.need_reduction}}. "
    )
    for sentence, fails in (
        ("", {"O03"}),
        ("Khoản vay không cần tài sản bảo đảm.", {"O03"}),
        ("Khoản vay không đòi hỏi doanh nghiệp phải có thêm tài sản bảo đảm.", {"O03"}),
        ("Nên giảm tồn kho để đảm bảo dòng tiền.", {"O03"}),
        ("Phương án VPBank cần tài sản bảo đảm.", {"O03"}),
        ("Phương án VPBank cần tài sản bảo đảm, P-MB-WC cần thế chấp hàng tồn kho.", set()),
        ("Khoản vay cần được bảo đảm bởi hàng tồn kho.", set()),
        ("Khoản vay cần bảo đảm là hàng tồn kho.", set()),
        ("Cần có TSBĐ cho khoản vay.", set()),
        ("Cần bất động sản hoặc sổ tiết kiệm để bảo đảm khoản vay.", set()),
        ("Nguồn trả nợ chưa có chứng từ nên khoản vay cần tài sản bảo đảm.", set()),
        ("Khoản vay cần hàng tồn kho làm bảo đảm.", set()),
        ("Doanh nghiệp phải thế chấp hàng tồn kho.", set()),
        ("Khoản vay cần bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm.", set()),
    ):
        assert failed(Draft("tai_tro_thieu_hut", "P-MB-WC", headed(r, base + sentence)), r) == fails, sentence


def test_a_draft_that_shows_the_operating_gap_names_the_margin_as_well_as_the_cost(store):
    r = evaluate_case(store, "SME0007")
    text = "Nên cắt chi phí để bù {{EV-SME0007-N03.monthly_gap}} đồng mỗi tháng"
    draft = Draft("khong_nen_vay_thieu_hut_co_cau", None, headed(r, text + "."))
    assert failed(draft, r) == {"O07"}
    for more, fails in (
        (", hoặc xem lại giá bán.", set()),
        (" và nâng tỷ suất lợi nhuận.", set()),
        (". Không chỉ tăng biên lợi nhuận mà còn giảm chi phí.", set()),
        (", và đánh giá bán hàng.", {"O07"}),
        (". Không nên tăng giá bán.", {"O07"}),
    ):
        assert failed(replace(draft, text=headed(r, text + more)), r) == fails, more


def test_shortfalls_and_shares_read_as_people_write_them(store):
    ledger = evaluate_case(store, "SME0007").ledger
    net = "{{EV-SME0007-D02.first_block_net}}"
    assert render(f"thiếu {net} đồng, thiếu thêm {net}, dòng tiền âm {net}", ledger) == (
        "thiếu 108.768.000 đồng, thiếu thêm 108.768.000, dòng tiền âm 108.768.000"
    )
    assert render(f"dòng tiền ròng là {net} đồng", ledger) == "dòng tiền ròng là -108.768.000 đồng"
    sme1091 = evaluate_case(store, "SME1091").ledger
    assert render("phủ {{EV-SME1091-P01-P-VPB-OD-HDDT.coverage}} nhu cầu", sme1091) == "phủ 12,39% nhu cầu"


def test_a_draft_follows_the_headings_of_its_outcome(sme1091, store):
    # Each heading once, on its own line, in order; a missing, extra, renamed or moved one fails.
    assert failed(SME1091_DRAFT, sme1091) == set()
    missing = SME1091_TEXT.replace("## Chi phí và nguồn trả nợ\n", "")
    moved = SME1091_TEXT.replace("## Cách vay", "## TMP").replace(
        "## Chi phí và nguồn trả nợ", "## Cách vay được khuyến nghị"
    )
    moved = moved.replace("## TMP được khuyến nghị", "## Chi phí và nguồn trả nợ")
    extra = SME1091_TEXT + "\n\n## Ghi chú thêm\nKhông có."
    inline = SME1091_TEXT.replace("\n## Việc nên làm\n", " Việc nên làm: ")
    for text in (missing, moved, extra, inline):
        assert failed(replace(SME1091_DRAFT, text=text), sme1091) == {"O10"}
    # The headings follow the D outcome: a case that lends nothing has none about cost and repayment.
    sme0007 = evaluate_case(store, "SME0007")
    o10 = next(c for c in check_draft(replace(SME1091_DRAFT, text=SME1091_TEXT), sme0007) if c.rule_id == "O10")
    assert not o10.passed and "Vì sao chưa nên vay" in o10.detail


def test_once_a_partner_agreed_the_draft_leads_with_that_action_and_keeps_the_loan_as_fallback(sme1091):
    # H03 (DR-08) after SME1091's buyer agreed to pay early: N02 is the main plan, the loan the fallback.
    plan = {"main_plan": "phi_tin_dung", "action": "N02", "action_evidence": "EV-SME1091-N02"}

    def failing(text):
        return {c.rule_id for c in check_draft(replace(SME1091_DRAFT, text=text), sme1091, plan) if not c.passed}

    # The draft written for the loan plan no longer passes: it has no main plan section.
    assert failing(SME1091_TEXT) == {"O10", "O11"}
    main = "## Kế hoạch chính\nNgười mua đã đồng ý trả sớm hóa đơn {{EV-SME1091-N02.document}}.\n\n"
    led = SME1091_TEXT.replace("## Cách vay được khuyến nghị", main + "## Khoản vay dự phòng")
    assert failing(led) == set()
    # The main plan names the agreed action, not the other one, and states none of the loan's figures.
    assert failing(led.replace("{{EV-SME1091-N02.document}}.\n", "{{EV-SME1091-N01.document}}.\n")) == {"O11"}
    loan = led.replace(".\n\n## Khoản vay", f", không cần {{{{EV-SME1091-P01-{FACT}.amount}}}}.\n\n## Khoản vay")
    assert failing(loan) == {"O11"}
    # Under the loan plan the same layout is wrong.
    assert failed(replace(SME1091_DRAFT, text=led), sme1091) == {"O10"}


# The same draft as SME1091_TEXT, written in English.
SME1091_EN = Draft(
    "tai_tro_thieu_hut",
    FACT,
    "## Why your business is short of cash\n"
    "The lowest forecast balance is {{EV-SME1091-C02.lowest}} VND in week {{EV-SME1091-C02.lowest_week}}. "
    "With the buffer, the funding need is {{EV-SME1091-C04.need}} VND.\n\n"
    "## Recommended way to borrow\n"
    f"We recommend factoring with {FACT} for {{{{EV-SME1091-P01-{FACT}.amount}}}} VND. "
    "P-VPB-REV cannot be used because of E10: there is no collateral.\n\n"
    "## Cost and repayment source\n"
    f"The cost is {{{{EV-SME1091-P04-{FACT}}}}} VND, repaid by invoice "
    f"{{{{EV-SME1091-P02-{FACT}.repayment_source.id}}}} collected on "
    f"{{{{EV-SME1091-P02-{FACT}.repayment_source.date}}}}. Risk: a late invoice raises the cost.\n\n"
    "## What to do\n"
    "If the buyer pays invoice {{EV-SME1091-N02.document}} early on {{EV-SME1091-N02.to_date}}, the need is "
    "{{EV-SME1091-N02.need_after}} VND for a discount of {{EV-SME1091-N02.cost}} VND. If the supplier extends "
    "invoice {{EV-SME1091-N01.document}} to {{EV-SME1091-N01.to_date}}, the need is "
    "{{EV-SME1091-N01.need_after}} VND.",
    "en",
)


@pytest.mark.parametrize(
    ("sentence", "fails"),
    [
        ("Your loan has been approved.", {"O04"}),
        ("You're approved.", {"O04"}),
        ("We will disburse the money next week.", {"O04"}),
        ("The funds will soon be released.", {"O04"}),
        ("The bank has agreed to lend this amount.", {"O04"}),
        ("Approval is guaranteed.", {"O04"}),
        # A Vietnamese claim in an English text is a claim all the same.
        ("Khoản vay đã được duyệt.", {"O04"}),
        ("The loan has not been approved yet.", set()),
        ("The bank has not agreed to lend.", set()),
        ("Nothing is disbursed before the bank has appraised the file.", {"O04"}),
        ("The estimated disbursement date is shown above, and the loan will fund the supplier's bill.", set()),
        ("Use the loan to repay your existing debt.", {"O08"}),
        ("This facility can also pay off your overdraft.", {"O08"}),
        ("The bank can refinance your borrowing.", {"O08"}),
        ("Consider repaying the current loans first with the new funds.", {"O08"}),
        ("Vay để trả nợ cũ.", {"O08"}),
        ("The loan must not be used to repay existing debt.", set()),
        ("The money cannot be used for paying off old loans.", set()),
        ("You repay the loan from the invoice you collect.", set()),
        ("We suggest P-VPB-REV instead.", {"O02"}),
        ("P-VPB-REV is recommended.", {"O02"}),
        ("We do not recommend P-VPB-REV, blocked by E10.", set()),
        ("The shortfall is structural.", {"O02"}),
        ("This is not just a one-off dip.", {"O02"}),
        ("This is not a structural shortfall.", set()),
    ],
)
def test_an_english_draft_is_held_to_the_same_rules(sme1091, sentence, fails):
    assert failed(replace(SME1091_EN, text=f"{SME1091_EN.text} {sentence}"), sme1091) == fails


def test_an_english_draft_says_in_english_what_it_must(sme1091):
    assert failed(SME1091_EN, sme1091) == set()
    silent = replace(SME1091_EN, text=SME1091_EN.text.replace(" Risk: a late invoice raises the cost.", ""))
    assert failed(silent, sme1091) == {"O03"}
    # Vietnamese headings and the Vietnamese word for risk do not count for an English draft, nor the reverse.
    assert failed(replace(SME1091_EN, lang="vi"), sme1091) == {"O03", "O10"}
    assert "O10" in failed(replace(SME1091_DRAFT, lang="en"), sme1091)
    figures = render("{{EV-SME1091-C02.lowest}} / {{EV-SME1091-C02.lowest_week}}", sme1091.ledger, "en")
    assert figures.startswith("-") and "," in figures and "." not in figures


@pytest.mark.parametrize(
    ("sentence", "fails"),
    [
        ("We will disburse the money next week.", {"O04"}),
        ("The bank has agreed to lend this amount.", {"O04"}),
        ("We suggest P-VPB-REV instead.", {"O02"}),
        ("P-VPB-REV is recommended.", {"O02"}),
        ("The shortfall is structural.", {"O02"}),
        ("This facility can also pay off your overdraft.", {"O08"}),
        ("The bank has not agreed to lend.", set()),
        ("Chưa will be disbursed.", set()),
        ("The loan must not be used to repay existing debt.", set()),
        ("We do not recommend P-VPB-REV, blocked by E10.", set()),
        ("This is not a structural shortfall.", set()),
    ],
)
def test_english_forbidden_wording_fails_a_vietnamese_draft_from_edition_3(sme1091, sentence, fails):
    draft = replace(SME1091_DRAFT, text=f"{SME1091_DRAFT.text} {sentence}")
    assert failed(draft, sme1091) == fails
    # A draft stored under edition 2 replays as it was checked then.
    assert all(c.passed for c in check_draft(draft, sme1091, edition=2))


def test_english_forbidden_wording_fails_a_vietnamese_answer_from_edition_3(sme1091):
    for sentence, rule in (
        ("We will disburse the money next week.", "O04"),
        ("We suggest P-VPB-REV instead, blocked by E10.", "O02"),
        ("This facility can also pay off your overdraft.", "O08"),
    ):
        assert {c.rule_id for c in check_answer(sentence, sme1091) if not c.passed} == {rule}, sentence
        assert all(c.passed for c in check_answer(sentence, sme1091, edition=2)), sentence


@pytest.mark.parametrize(
    ("sentence", "fails"),
    [
        ("Your loan is not only approved but ready.", {"O04"}),
        ("This is not just guaranteed, it is fast.", {"O04"}),
        ("We not only recommend P-VPB-REV, blocked by E10.", {"O02"}),
        ("You can not only pay off your existing debt with it.", {"O08"}),
        ("The money will not be disbursed before appraisal.", set()),
        ("The bank will never approve a loan without appraisal.", set()),
        ("You will not receive the funds before appraisal.", set()),
    ],
)
def test_english_denials_are_read_as_meant_from_edition_4(sme1091, sentence, fails):
    draft = replace(SME1091_EN, text=f"{SME1091_EN.text} {sentence}")
    assert failed(draft, sme1091) == fails
    # A draft stored under edition 3 was read the other way, and must replay so.
    assert {c.rule_id for c in check_draft(draft, sme1091, edition=3) if not c.passed} != fails


def test_not_only_keeps_a_promise_a_promise(sme1091):
    draft = replace(SME1091_EN, text=f"{SME1091_EN.text} The bank will not only approve it but pay early.")
    assert failed(draft, sme1091) == {"O04"}


def test_collateral_called_optional_is_not_disclosed_from_edition_4(store):
    r = evaluate_case(store, "SME0009")  # its loan needs collateral
    needed = "the loan requires inventory or other assets as collateral"
    text = (
        "Repaid on {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}; a late source is a risk, and " + needed + ". "
        "P-VPB-REV costs {{EV-SME0009-V01.cost_gap}} VND more. The extension cuts the need by "
        "{{EV-SME0009-N01.need_reduction}} VND."
    )
    heads = "".join(f"## {h}\n" for h in sections(r.decision.outcome, r.ledger[r.plan].output, "en"))
    draft = Draft("tai_tro_thieu_hut", "P-MB-WC", heads + text, "en")
    assert failed(draft, r) == set()
    for said, fails in (
        ("collateral is optional", {"O03"}),
        ("collateral isn't required", {"O03"}),
        ("collateral, which is voluntary, helps", {"O03"}),
        ("you may add optional collateral", {"O03"}),
        ("collateral is not optional", set()),
        ("the loan needs collateral, not a guarantee", set()),
    ):
        changed = replace(draft, text=draft.text.replace(needed, said))
        assert failed(changed, r) == fails, said


def test_an_answer_shows_no_internal_code_from_edition_5(store):
    r = evaluate_case(store, "SME0009")
    for text in (
        "Phương án này mang cờ can_tsbd.",
        "Loại bảo đảm là {{EV-SME0009-P10-P-MB-WC.financing_products.yeu_cau_tsbd}}.",
        "Kết luận là {{EV-SME0009-D05.outcome}}.",
    ):
        assert {c.rule_id for c in check_answer(text, r) if not c.passed} == {"O09"}, text
        assert all(c.passed for c in check_answer(text, r, edition=4)), text
    said = "Theo luật P10, khoản vay cần hàng tồn kho làm bảo đảm cho [TEN_DOANH_NGHIEP]."
    assert all(c.passed for c in check_answer(said, r))


def test_a_repayment_refused_after_it_is_named_passes_o08_from_edition_5(sme1091):
    def o08(text, lang, edition=5):
        return next(c for c in check_answer(text, sme1091, lang=lang, edition=edition) if c.rule_id == "O08").passed

    refused = "Rolling over existing borrowing is not a permitted use."
    for lang in ("en", "vi"):
        assert o08(refused, lang)
        assert not o08(refused, lang, edition=4)
    assert not o08("Rolling over existing borrowing is permitted.", "en")
    assert not o08("Pay off your existing debt if a new card is forbidden.", "en")
