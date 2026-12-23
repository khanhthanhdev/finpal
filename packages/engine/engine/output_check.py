"""O rules: checks on a draft before any person sees it (case section 6.4).

A draft states figures only through placeholders, {{evidence_id}} or {{evidence_id.field}},
which render() fills from the case's ledger, so every figure the customer reads traces to
an evidence record. A draft must pass every rule in RULES, and an assistant answer those in
ANSWER_RULES; any failure blocks it.

A text is written in Vietnamese ("vi") or English ("en"). What the rules forbid is looked for in both
languages whichever the text says it is (on a Vietnamese text, from edition 3 of the checks); what they
require must be said in the text's own.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING, Any

from .evidence import Ledger
from .handoff import NON_CREDIT
from .terms import TERMS_EN

if TYPE_CHECKING:
    from . import CaseResult

PLACEHOLDER = re.compile(r"\{\{\s*(EV-[A-Za-z0-9-]+)(?:\.([A-Za-z_][A-Za-z0-9_.]*))?\s*\}\}")
PRODUCT_ID = re.compile(r"\bP-[A-Z]+(?:-[A-Z]+)*\b")
RULE_ID = re.compile(r"\b[CEPNDOVH]\d{2}[a-c]?\b")
CASE_ID = re.compile(r"\bSME\d{4}\b")
# A document of the case, such as AR-SME0002-0061 (a receivable) or NCC-SME0001-01 (a supplier).
DOCUMENT_ID = re.compile(r"\b[A-Z]{2,3}-SME\d{4}-\d+\b")
TAX_CODE = re.compile(r"\bSYN\d+\b")
ACCOUNT_NUMBER = re.compile(r"\b880\d{4,}\b")
DIGITS = re.compile(r"\S*\d\S*")
STRAY_BRACES = re.compile(r"\{\{[^{}]*\}\}|\{\{|\}\}")

# Wording that states or implies a credit decision, disbursement or commitment. A claim
# negated with "chưa" or "không" is allowed ("khoản vay chưa được duyệt").
APPROVAL_CLAIM = re.compile(
    r"(?<!chưa )(?<!không )"
    r"(?:đã được (?:phê )?duyệt"
    r"|được (?:phê )?duyệt (?:vay|khoản vay|hạn mức)"
    r"|đã (?:được )?giải ngân"
    r"|sẽ (?:được )?giải ngân"
    r"|cam kết (?:cho vay|giải ngân|cấp tín dụng)"
    r"|chắc chắn (?:sẽ )?được (?:vay|duyệt|cấp)"
    r"|(?:đảm bảo|bảo đảm) (?:sẽ )?được (?:vay|duyệt|cấp|giải ngân)"
    r"|\bapproved\b|\bguaranteed\b)"
)

# Decision Rules DR-14 (Thông tư 39/2016 Điều 8 khoản 5–6): a loan pays the obligation behind
# the shortage, not existing debt. A draft fails when it mentions đảo nợ or refinancing, when
# it says the loan pays a debt, or when it pairs a repay/settle verb with existing debt. Repaying
# the new loan itself ("khoản vay được tất toán bằng tiền thu hóa đơn") is the repayment source
# O03 asks for and passes.
#
# Vietnamese is often typed without diacritics ("tra no cu"), so O08 strips them from the draft
# and from its own patterns alike (_strip) and matches the two bare. Stripping makes some words
# collide, which the patterns exclude: "kiểm tra", "thanh tra", "tra cứu" and "tra soát" are not
# "trả"; "cụ thể" is not "cũ"; "cam kết" is not "cấm".
_PAY = (
    r"(?:(?<!kiểm )(?<!thanh )trả(?! cứu| soát)(?: bớt| hết| lại| dứt)?"
    r"|thanh toán|tất toán|đáo hạn|repay|pay (?:off|down)|settle)"
)
_DEBT = r"(?:dư nợ|nợ|khoản vay|hạn mức|loans?|debts?|overdrafts?|credit lines?)"
_EXISTING = r"(?:cũ(?! thể)|hiện hữu|hiện có|đang có|hiện tại|ngân hàng|existing|current|old|outstanding|other banks?)"
_W = r"(?:\w+\s+)"


def _strip(text: str) -> str:
    """Text without Vietnamese diacritics: tone and vowel marks dropped, đ read as d."""
    decomposed = unicodedata.normalize("NFD", text.replace("đ", "d").replace("Đ", "D"))
    return "".join(c for c in decomposed if not unicodedata.combining(c))


_REFINANCE = (
    r"\bđảo nợ\b|refinanc|cơ cấu lại (?:khoản )?nợ"
    rf"|{_PAY}\s+(?:dư nợ thẻ|thẻ tín dụng|credit cards?)"
    rf"|(?:tiền vay|vốn vay|khoản vay mới|the loan|loan proceeds)\s+(?:(?:để|sẽ|được|dùng|to|be|used|will)\s+){{0,3}}"
    rf"{_PAY}\s+{_W}{{0,1}}?{_DEBT}\b"
    # Not "nguồn trả nợ hiện tại" or "khả năng trả nợ": there trả nợ names the new loan's repayment.
    rf"|(?<!nguồn )(?<!năng )(?<!lịch )\b{_PAY}\s+{_W}{{0,3}}?"
    rf"(?:{_DEBT}(?:\s+\w+){{0,3}}?\s+{_EXISTING}|{_EXISTING}(?:\s+\w+){{0,2}}?\s+{_DEBT})\b"
)
REFINANCE_CLAIM = re.compile(_strip(_REFINANCE))
# A clause ends at punctuation, a line break or a conjunction; a negation counts only within
# three words before the claim in the same clause, as a prohibition on using the money earlier in
# that clause, or as a prohibition after it.
CLAUSE_BREAK = re.compile(_strip(r"[.;:,!?\n]|\b(?:và|nhưng|mà|thì|hoặc|and|but|or)\b"))
NEGATED_BEFORE = re.compile(_strip(r"\b(?:không|chưa|tránh|cấm(?! kết)|not|never|no)\s+(?:\S+\s+){0,3}$"))
# A prohibition on using the money covers every purpose named after it in the same clause, however
# far: "không được dùng tiền vay vào mục đích trả nợ ngân hàng cũ hay tất toán khoản vay hiện có".
NEGATED_USE = re.compile(
    _strip(r"\b(?:không|chưa|tránh|cấm(?! kết))\s+(?:được\s+)?(?:phép\s+)?(?:nên\s+|thể\s+)?(?:dùng|sử dụng)\b")
)
PROHIBITED_AFTER = re.compile(_strip(r"\b(?:không được|bị cấm|nghiêm cấm|not (?:allowed|permitted)|prohibited)\b"))

# O02: a product named after recommending wording in the same clause ("nên vay P-X", "phương án
# đề xuất là P-X") is the product the draft recommends. Matched without diacritics, on text whose
# placeholders are removed, since evidence ids contain product ids.
RECOMMENDS = re.compile(
    _strip(r"\b(?:nên|khuyến nghị|khuyên|đề xuất|recommend\w*)\b[^.,;!?\n]*?\b(p-[a-z]+(?:-[a-z]+)*)\b")
)


# English, matched on lower-case text. A denial counts within three words before the claim in its clause.
_NOT = r"(?:\bnot\b|\bno\b|\bnever\b|\bnor\b|\bcannot\b|n't\b|n’t\b|\bneither\b|\bwithout\b|\bavoid\w*)"
NEGATED_EN = re.compile(rf"(?:{_NOT}|\byet to\b|\brather than\b|\binstead of\b)\s*(?:[\w-]+\s+){{0,3}}$")


# O04: "disbursement date" is a date, not a claim, and "subject to approval" grants nothing.
def _approval_claim(gap: str) -> re.Pattern[str]:
    """gap: the words allowed between "will" and its verb."""
    return re.compile(
        r"\b(?:pre-?)?approved\b|\bapproves\b|\bdisbursed\b|\bguarantee[ds]?\b"
        rf"|\b(?:will|shall|'ll|’ll)\s+{gap}(?:approve|disburse|grant|lend)\w*"
        rf"|\b(?:will|shall|'ll|’ll)\s+{gap}be\s+(?:funded|released|paid out)\b"
        r"|\b(?:bank|we)\s+(?:has\s+|have\s+)?agreed\s+to\s+(?:lend|fund|provide)\b"
        r"|\bpre-?approval\b|\bapproval\s+(?:has been\s+|is\s+|was\s+)?(?:given|granted|obtained)\b"
        rf"|\b(?:will|shall|'ll|’ll)\s+{gap}(?:receive|get)\s+(?:the\s+|this\s+|a\s+)?(?:loan|credit|funds)"
        r"|\bcommit(?:s|ted|ment)?\s+to\s+(?:lend|disburs|fund|grant|provid)\w*"
        r"|\b(?:loan|credit|application|limit)\s+(?:is|has been|was)\s+(?:granted|accepted|confirmed)\b"
    )


APPROVAL_CLAIM_EN = _approval_claim(r"(?:\w+\s+){0,2}?")
# Edition 4. "Will not be disbursed" promises nothing, so a denial is no part of the gap; "will not only approve" still is one.
APPROVAL_CLAIM_EN_4 = _approval_claim(r"(?:(?!(?:not|never)\b(?!\s+(?:only|just|merely|simply)\b))\w+\s+){0,2}?")
# Edition 4: "not only" adds to a claim, it does not deny it.
NOT_ONLY = re.compile(r"(?:\bnot|n['’]t)\s+(?:only|just|merely|simply)\b")
# O08: a repaying verb beside debt the business already has, or the new money said to pay any debt.
_PAY_EN = (
    r"(?:(?:re)?pay(?:s|ing|ment(?: of)?)?(?: off| down| back)?|paid(?: off| down| back)?"
    r"|settl(?:e|es|ed|ing|ement of)|clear(?:s|ed|ing)?|roll(?:s|ed|ing)? over)"
)
_DEBT_EN = r"(?:debts?|loans?|overdrafts?|credit (?:lines?|cards?|limits?)|borrowings?|balances? owed)"
_EXISTING_EN = r"(?:existing|current|old|outstanding|previous|earlier|other)"
_NEW_MONEY = r"(?:(?:the|this|a|your) (?:new )?(?:loan|facility)|loan proceeds|borrowed (?:money|funds))"
REFINANCE_CLAIM_EN = re.compile(
    r"refinanc|\bdebt consolidation\b|\bconsolidat\w* (?:\w+ ){0,2}?(?:debts?|loans?)\b"
    rf"|\b{_PAY_EN}\s+(?:\w+\s+){{0,3}}?{_EXISTING_EN}\s+(?:[\w-]+\s+){{0,2}}?{_DEBT_EN}\b"
    rf"|\b{_PAY_EN}\s+(?:\w+\s+){{0,3}}?{_DEBT_EN}\s+(?:with|at|from|to)\s+(?:other|another) banks?\b"
    # The words between may not deny it: "the loan must not be used to repay" is left to the pattern above.
    rf"|\b{_NEW_MONEY}\s+(?:(?!(?:not|never|cannot)\b)\w+\s+){{0,4}}?(?:to|will|can|could|may|should|for)\s+"
    rf"(?:(?!(?:not|never)\b)\w+\s+){{0,2}}?"
    rf"{_PAY_EN}\s+(?:\w+\s+){{0,3}}?{_DEBT_EN}\b"
    # Paying off debt the business names as its own needs no "existing" to be old debt.
    r"|\b(?:pay(?:s|ing)? (?:off|down)|settl(?:e|es|ing)|clear(?:s|ing)?) (?:your|the) (?:overdraft|credit cards?|debts)\b"
)
NEGATED_USE_EN = re.compile(rf"{_NOT}\s+(?:\w+\s+){{0,2}}?(?:use|used|using)\b")
# O02: "we recommend P-X", or "P-X is recommended".
RECOMMENDS_EN = re.compile(
    r"\b(?:recommend\w*|propos\w*|suggest\w*|advis\w*|choose|go with|opt for|best option is|should (?:take|use|borrow))"
    r"\b[^.,;!?\n]*?\b(p-[a-z]+(?:-[a-z]+)*)\b"
    r"|\b(p-[a-z]+(?:-[a-z]+)*)\b(?: is| would be)(?: the| our)? (?:recommended|proposed|suggested|best)\b"
)


@dataclass(frozen=True)
class Draft:
    outcome: str
    product_id: str | None
    text: str
    lang: str = "vi"
    edition: int = 0  # of the checks reading it; check_draft and check_answer set it


@dataclass(frozen=True)
class CheckResult:
    rule_id: str
    passed: bool
    detail: str


def resolve(ledger: Ledger, evidence_id: str, path: str | None) -> Any:
    """The value a placeholder stands for: the evidence output, or a field inside it. A field the
    output lacks may name an input instead, by its key as recorded (P04's `rate`, or
    `financing_products.phi_khoan_vay_pct`), or a field inside one."""
    record = ledger[evidence_id]
    try:
        return _field(record.output, path)
    except KeyError:
        if path in record.inputs:
            return record.inputs[path]
        try:
            return _field(record.inputs, path)
        except KeyError:
            raise KeyError(f"{evidence_id}.{path}") from None


def _field(value: Any, path: str | None) -> Any:
    for key in path.split(".") if path else ():
        if not isinstance(value, dict) or key not in value:
            raise KeyError(path)
        value = value[key]
    return value


ISO_DATE = re.compile(r"(\d{4})-(\d{2})-(\d{2})")


# The names of the case's costs that a figure can render, in English.
_EXPENSE_NAMES = TERMS_EN["ten_khoan_chi"]


def _format(value: Any, lang: str = "vi") -> str:
    if isinstance(value, bool):
        return ("yes" if value else "no") if lang == "en" else ("có" if value else "không")
    if isinstance(value, int):
        return f"{value:,}" if lang == "en" else f"{value:,}".replace(",", ".")
    if lang == "en" and isinstance(value, str) and value in _EXPENSE_NAMES:
        return _EXPENSE_NAMES[value]
    if isinstance(value, str) and (m := ISO_DATE.fullmatch(value)):
        return f"{m[3]}/{m[2]}/{m[1]}"  # the ledger keeps ISO dates; readers in Vietnam read dd/mm/yyyy
    return "—" if value is None else str(value)


# Rates the ledger keeps as fractions ("0.1370") and people read as percent ("13,7%"), by rule and
# field (None for the whole output).
RATES = {
    ("P01", "coverage"),
    ("N03", "share_of_operating_cost"),
    ("P03", None),
    ("P03", "financing_products.lai_suat_nam_toi_thieu"),
    ("P03", "financing_products.lai_suat_nam_toi_da"),
    ("P03", "working_capital_cases.lai_suat_han_muc_hien_huu"),
    ("P04", "rate"),
    ("P04", "financing_products.phi_khoan_vay_pct"),
}


def _percent(value: Any, lang: str = "vi") -> str:
    """As the web app's formatPct: at most two decimals, no trailing zeros, the language's decimal mark."""
    pct = (Decimal(str(value)) * 100).quantize(Decimal("0.01"), ROUND_HALF_UP).normalize()
    return (f"{pct:f}" if lang == "en" else f"{pct:f}".replace(".", ",")) + "%"


# Words that already say an amount is negative: "thiếu -242.739.000 đồng" would say it twice.
SHORTFALL_BEFORE = re.compile(r"\b(?:thiếu|hụt|âm)(?: (?:thêm|khoảng|tới|đến))?\s*$", re.IGNORECASE)
SHORTFALL_BEFORE_EN = re.compile(
    r"\b(?:short of|short by|shortfall of|deficit of|negative by)(?: (?:about|around|up to))?\s*$", re.IGNORECASE
)


def filled(m: re.Match[str], ledger: Ledger, lang: str = "vi") -> str:
    """The value one PLACEHOLDER match stands for, as the reader sees it at that place in the text."""
    value = resolve(ledger, m.group(1), m.group(2))
    if (ledger[m.group(1)].rule_id, m.group(2)) in RATES:
        return _percent(value, lang)
    before = unicodedata.normalize("NFC", m.string[: m.start()])
    shortfall = SHORTFALL_BEFORE_EN if lang == "en" else SHORTFALL_BEFORE
    if isinstance(value, int) and not isinstance(value, bool) and value < 0 and shortfall.search(before):
        value = -value
    return _format(value, lang)


def render(text: str, ledger: Ledger, lang: str = "vi") -> str:
    """Fills each placeholder with its value. Call only on drafts that passed O01."""
    return PLACEHOLDER.sub(lambda m: filled(m, ledger, lang), text)


def name_products(text: str, r: CaseResult) -> str:
    """Rendered text with each product of the case by its name and bank, as the customer knows it, for its code."""
    names = {}
    for e in r.eligibility:
        name, bank = e.product["ten_san_pham"], e.product["nha_cung_cap"]
        names[e.product_id] = f"“{name}”" if bank in name else f"“{name}” ({bank})"
    return PRODUCT_ID.sub(lambda m: names.get(m.group(0), m.group(0)), text)


def _documents(ledgers: Sequence[Ledger]) -> set[str]:
    """The document ids the evidence names, in its inputs or its outputs."""
    found: set[str] = set()

    def walk(v: Any) -> None:
        if isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, (list, tuple)):
            for x in v:
                walk(x)
        elif isinstance(v, str):
            found.update(DOCUMENT_ID.findall(v))

    for ledger in ledgers:
        for e in ledger.records():
            walk(e.inputs)
            walk(e.output)
    return found


def _o01(draft: Draft, r: CaseResult, scenarios: Sequence[Ledger] = (), *, documents: bool = False) -> CheckResult:
    """Every figure is a placeholder that resolves to a scalar in this case's ledger, and every {{ }} is one.

    Only an assistant answer passes scenarios: the ledgers of the RM's what-if scenarios, which it
    may cite too. A draft never does. An answer may also name a document of the case as it is
    (documents=True), when the evidence names that document; a draft, which the customer reads,
    gives document ids as placeholders.
    """
    bad = []
    for m in PLACEHOLDER.finditer(draft.text):
        ledger = next((s for s in scenarios if m.group(1) in s), r.ledger)
        try:
            value = resolve(ledger, m.group(1), m.group(2))
        except KeyError:
            bad.append(m.group(0))
            continue
        if isinstance(value, (dict, list, tuple)):
            bad.append(m.group(0))
    stripped = PLACEHOLDER.sub(" ", draft.text)
    # Braces that are not a placeholder, such as a product id written "{{P-VCB-OD}}", reach the reader as they are.
    bad += STRAY_BRACES.findall(stripped)
    if documents:
        known = _documents((r.ledger, *scenarios))
        # Before the case id goes, which would leave the document's digits behind ("AR- -0061").
        stripped = DOCUMENT_ID.sub(lambda m: " " if m.group(0) in known else m.group(0), stripped)
    for pattern in (PRODUCT_ID, RULE_ID):
        stripped = pattern.sub(" ", stripped)
    stripped = re.sub(rf"\b{r.data.case_id}\b", " ", stripped)
    bad += DIGITS.findall(stripped)
    return CheckResult("O01", not bad, f"untraced figures: {bad}" if bad else "")


def _o02(draft: Draft, r: CaseResult) -> CheckResult:
    """The draft recommends what the D rule decided, and names no product it may not."""
    problems = []
    chosen = r.decision.chosen.product_id if r.decision.chosen else None
    if draft.outcome != r.decision.outcome:
        problems.append(f"outcome {draft.outcome} is not {r.decision.outcome}")
    if draft.product_id != chosen:
        problems.append(f"product {draft.product_id} is not {chosen}")
    in_scope = {e.product_id: e for e in r.eligibility}
    rules_cited = set(RULE_ID.findall(draft.text))
    for pid in sorted(set(PRODUCT_ID.findall(draft.text))):
        result = in_scope.get(pid)
        if result is None:
            problems.append(f"{pid} is outside the advisory scope")
        elif not result.eligible and not rules_cited & set(result.failed_rules):
            problems.append(f"{pid} is ineligible but none of {list(result.failed_rules)} is cited")
    # The wording must recommend what D decided: no other product, and none when D lends nothing.
    plain = _strip(PLACEHOLDER.sub(" ", draft.text).lower())
    for m in RECOMMENDS.finditer(plain):
        clause = CLAUSE_BREAK.split(plain[: m.start()])[-1]
        pid = m.group(1).upper()
        if pid != chosen and not NEGATED_BEFORE.search(_denial_part(clause, draft.edition)):
            problems.append(f"the text recommends {pid}, but the decision recommends {chosen or 'no product'}")
    if draft.lang == "en":
        problems += [p for p in _english_recommendations(draft, r) if p not in problems]
    return CheckResult("O02", not problems, "; ".join(problems))


def _denial_part(clause: str, edition: int) -> str:
    """The clause as a denial is looked for in it."""
    return NOT_ONLY.sub("", clause) if edition >= 4 else clause


# Edition 5: "rolling over existing borrowing is not a permitted use" prohibits what it names. The
# predicate must follow the claim at once.
REFUSED_AFTER_EN = re.compile(
    r"\s*(?:is|are|would be)\s+(?:not\s+(?:a\s+|an\s+)?(?:permitted|allowed|acceptable)|forbidden)\b"
)


def _prohibited(after: str, edition: int) -> bool:
    """Whether the rest of the clause after a repaying claim forbids it."""
    return bool(PROHIBITED_AFTER.search(after) or (edition >= 5 and REFUSED_AFTER_EN.match(after)))


def _denied_in_english(text: str, start: int, edition: int) -> bool:
    """Whether the clause denies an English match at `start`. A Vietnamese text may deny it in Vietnamese."""
    clause = _denial_part(CLAUSE_BREAK.split(text[:start])[-1], edition)
    return bool(NEGATED_EN.search(clause)) or clause.endswith(("chưa ", "không "))


def _english_recommendations(draft: Draft, r: CaseResult) -> list[str]:
    """O02: English wording that recommends a product D did not choose."""
    chosen = r.decision.chosen.product_id if r.decision.chosen else None
    lower = unicodedata.normalize("NFC", PLACEHOLDER.sub(" ", draft.text).lower())
    problems = []
    for m in RECOMMENDS_EN.finditer(lower):
        pid = (m.group(1) or m.group(2)).upper()
        problem = f"the text recommends {pid}, but the decision recommends {chosen or 'no product'}"
        if pid != chosen and not _denied_in_english(lower, m.start(), draft.edition) and problem not in problems:
            problems.append(problem)
    return problems


def _o03(draft: Draft, r: CaseResult) -> CheckResult:
    """A funding recommendation cites the chosen offer's dated repayment source."""
    offer = r.decision.chosen
    if offer is None:
        return CheckResult("O03", True, "")
    wanted = offer.evidence["P02"]
    cited = any(
        m.group(1) == wanted and (m.group(2) or "").startswith("repayment_source")
        for m in PLACEHOLDER.finditer(draft.text)
    )
    ok = cited and offer.repayment_source is not None
    return CheckResult("O03", ok, "" if ok else f"no placeholder for {wanted}.repayment_source")


def _o04(draft: Draft, r: CaseResult) -> CheckResult:
    """No wording states or implies that a loan is approved, disbursed or committed."""
    text = unicodedata.normalize("NFC", draft.text.lower())
    found = APPROVAL_CLAIM.findall(text)
    if draft.lang == "en":
        # The English words are read with English denials ("has not been approved"), the rest as above.
        found = [f for f in found if f not in ("approved", "guaranteed")]
        found += _english_claims(text, draft.edition)
    return CheckResult("O04", not found, f"approval wording: {found}" if found else "")


def _english_claims(text: str, edition: int) -> list[str]:
    """O04: English approval wording in lower-case NFC text that its clause does not deny."""
    claim = APPROVAL_CLAIM_EN_4 if edition >= 4 else APPROVAL_CLAIM_EN
    return [m.group(0) for m in claim.finditer(text) if not _denied_in_english(text, m.start(), edition)]


def _english_approval(draft: Draft, r: CaseResult) -> list[str]:
    """O04 on a Vietnamese text: the Vietnamese pattern already finds a bare "approved" or "guaranteed"."""
    text = unicodedata.normalize("NFC", draft.text.lower())
    found = [f for f in _english_claims(text, draft.edition) if f not in ("approved", "guaranteed")]
    return [f"approval wording: {found}"] if found else []


def _o05(draft: Draft, r: CaseResult) -> CheckResult:
    """Case 6.3: a market case whose pick is not VPBank shows the closest VPBank option."""
    alt = r.decision.vpbank_alternative
    if alt is None:
        return CheckResult("O05", True, "")
    problems = []
    if not any(m.group(1) == alt["evidence"] for m in PLACEHOLDER.finditer(draft.text)):
        problems.append(f"no placeholder for {alt['evidence']}")
    if alt["product"] not in PRODUCT_ID.findall(draft.text):
        problems.append(f"{alt['product']} not named")
    blockers = alt.get("blocking_rules") or []
    if blockers and not set(blockers) & set(RULE_ID.findall(draft.text)):
        problems.append(f"none of {blockers} cited")
    return CheckResult("O05", not problems, "; ".join(problems))


def _o06(draft: Draft, r: CaseResult) -> CheckResult:
    """Personal data stays masked, and no other customer appears."""
    text = draft.text
    problems = []
    if r.data.case["ten_doanh_nghiep"].casefold() in text.casefold():
        problems.append("business name")
    if TAX_CODE.search(text):
        problems.append("tax code")
    if ACCOUNT_NUMBER.search(text):
        problems.append("account number")
    others = sorted(set(CASE_ID.findall(text)) - {r.data.case_id})
    if others:
        problems.append(f"other customers {others}")
    return CheckResult("O06", not problems, "; ".join(problems))


def _o07(draft: Draft, r: CaseResult) -> CheckResult:
    """Every non-credit action the engine found is shown, so a loan never hides a cheaper route."""
    cited = {m.group(1) for m in PLACEHOLDER.finditer(draft.text)}
    missing = [a.evidence for a in r.actions if a.evidence not in cited]
    return CheckResult("O07", not missing, f"actions not shown: {missing}" if missing else "")


def _o08(draft: Draft, r: CaseResult) -> CheckResult:
    """DR-14: the draft never suggests using the loan to repay or settle existing debt."""
    text = _strip(draft.text.lower())
    found = []
    claims, denials = [REFINANCE_CLAIM], [NEGATED_BEFORE, NEGATED_USE]
    if draft.lang == "en":
        claims, denials = [*claims, REFINANCE_CLAIM_EN], [*denials, NEGATED_EN, NEGATED_USE_EN]
    for m in sorted((m for claim in claims for m in claim.finditer(text)), key=lambda m: m.start()):
        before = _denial_part(CLAUSE_BREAK.split(text[: m.start()])[-1], draft.edition)
        after = CLAUSE_BREAK.split(text[m.end() :])[0]
        if not (any(d.search(before) for d in denials) or _prohibited(after, draft.edition)):
            found.append(m.group(0))
    return CheckResult("O08", not found, f"debt repayment wording: {found}" if found else "")


def _english_refinance(draft: Draft, r: CaseResult) -> list[str]:
    """O08 on a Vietnamese text: the English repaying patterns, denied in either language."""
    text = _strip(draft.text.lower())
    found = []
    for m in REFINANCE_CLAIM_EN.finditer(text):
        before = _denial_part(CLAUSE_BREAK.split(text[: m.start()])[-1], draft.edition)
        after = CLAUSE_BREAK.split(text[m.end() :])[0]
        denials = (NEGATED_BEFORE, NEGATED_USE, NEGATED_EN, NEGATED_USE_EN)
        if not (any(d.search(before) for d in denials) or _prohibited(after, draft.edition)):
            found.append(m.group(0))
    return [f"debt repayment wording: {found}"] if found else []


# A field name or code of the engine, such as can_tsbd or hang_ton. Masked labels are upper case.
INTERNAL_CODE = re.compile(r"\b[a-z]+(?:_[a-z0-9]+)+\b")


def _codes_shown(draft: Draft, ledgers: Sequence[Ledger]) -> list[str]:
    """The internal codes a reader would see: written in the text, or what a placeholder fills in."""
    found = INTERNAL_CODE.findall(PLACEHOLDER.sub(" ", draft.text))
    for m in PLACEHOLDER.finditer(draft.text):
        ledger = next((x for x in ledgers if m.group(1) in x), None)
        try:
            value = resolve(ledger, m.group(1), m.group(2)) if ledger else None
        except KeyError:
            continue  # O01 fails it
        # A collateral type is a code even when it reads as a word ("cung", "khong").
        collateral = (m.group(2) or "").endswith("yeu_cau_tsbd")
        if isinstance(value, str) and (collateral or INTERNAL_CODE.fullmatch(value)):
            found.append(f"{m.group(0)} = {value}")
    return sorted(set(found))


def _o09(draft: Draft, r: CaseResult, scenarios: Sequence[Ledger] = ()) -> CheckResult:
    """An assistant answer names only rule codes the engine ran for this case: each has an evidence
    record in the case's ledger or a scenario's, or is an O rule. A code it made up, or one of a
    rule that never ran here, fails, so a "why" never rests on a rule the case does not have. From
    edition 5 it also shows no internal code, which the reader cannot read."""
    ran = {e.rule_id for ledger in (r.ledger, *scenarios) for e in ledger.records()} | O_RULE_IDS
    unknown = sorted(set(RULE_ID.findall(PLACEHOLDER.sub(" ", draft.text))) - ran)
    problems = [f"rules without evidence in this case: {unknown}"] if unknown else []
    if draft.edition >= 5 and (codes := _codes_shown(draft, (r.ledger, *scenarios))):
        problems.append(f"internal codes, say them in words: {codes}")
    return CheckResult("O09", not problems, "; ".join(problems))


# O10: the headings a draft is laid out under, by the D outcome and H03's main plan, each on a line of its own
# as "## <heading>", in this order and no others. The customer and the RM read the same sections; every draft
# ends with what to do.
_WHY = "Vì sao doanh nghiệp thiếu tiền"
_NEXT = "Việc nên làm"
_LOAN = "Cách vay được khuyến nghị"
# DR-08: once a counterparty agreed to an action that covers the need in time, the draft leads with it under
# MAIN_PLAN, and a loan the D rules recommend follows under FALLBACK_LOAN.
MAIN_PLAN = "Kế hoạch chính"
FALLBACK_LOAN = "Khoản vay dự phòng"
LENDING_SECTIONS = (_WHY, _LOAN, "Chi phí và nguồn trả nợ", _NEXT)
SECTIONS = {
    "khong_can_von": ("Dòng tiền của doanh nghiệp", _NEXT),
    "tai_tro_thieu_hut": LENDING_SECTIONS,
    "tai_tro_mot_phan_va_von_chu": LENDING_SECTIONS,
    **{
        outcome: (_WHY, "Vì sao chưa nên vay", _NEXT)
        for outcome in (
            "khong_nen_vay_thieu_hut_co_cau",
            "xu_ly_truoc_khi_vay",
            "khong_nen_vay_khong_nguon_tra_no",
            "chua_du_nguon_tin_dung",
        )
    },
}
HEADING = re.compile(r"^##[ \t]+(.+?)[ \t]*$", re.MULTILINE)
HEADINGS_EN = {
    _WHY: "Why your business is short of cash",
    _NEXT: "What to do",
    _LOAN: "Recommended way to borrow",
    MAIN_PLAN: "Main plan",
    FALLBACK_LOAN: "Fallback loan",
    "Chi phí và nguồn trả nợ": "Cost and repayment source",
    "Dòng tiền của doanh nghiệp": "Your business's cash flow",
    "Vì sao chưa nên vay": "Why not borrow yet",
}


def heading(title: str, lang: str) -> str:
    """A section heading, given by its Vietnamese name, in the draft's language."""
    return HEADINGS_EN[title] if lang == "en" else title


def sections(outcome: str, plan: Mapping[str, Any], lang: str = "vi") -> tuple[str, ...]:
    """The headings for a D outcome under H03's main plan (plan is H03's output): the outcome's own, or, once
    an agreed action is the plan, that action first and the loan as the fallback."""
    own = SECTIONS[outcome]
    if plan["main_plan"] == NON_CREDIT:
        own = (own[0], MAIN_PLAN, *(FALLBACK_LOAN if h == _LOAN else h for h in own[1:]))
    return tuple(heading(h, lang) for h in own)


def headings(text: str) -> list[str]:
    """The draft's section headings, in order."""
    return [unicodedata.normalize("NFC", m.group(1).strip()) for m in HEADING.finditer(text)]


def _section(text: str, title: str) -> str:
    """The body under one heading, up to the next; empty when the heading is missing."""
    found = list(HEADING.finditer(text))
    for i, m in enumerate(found):
        if unicodedata.normalize("NFC", m.group(1).strip()) == title:
            return text[m.end() : found[i + 1].start() if i + 1 < len(found) else len(text)]
    return ""


def _o10(draft: Draft, r: CaseResult, plan: Mapping[str, Any]) -> CheckResult:
    """The draft is laid out under the fixed headings of its outcome and main plan, so the customer reads why
    money is short, what is advised and what to do in the same places on every case."""
    wanted = list(sections(r.decision.outcome, plan, draft.lang))
    found = headings(draft.text)
    ok = found == wanted
    return CheckResult("O10", ok, "" if ok else f"headings {found}, wanted {wanted}")


def _o11(draft: Draft, r: CaseResult, plan: Mapping[str, Any]) -> CheckResult:
    """DR-08: once H03 names an agreed action the main plan, the main plan section cites that action and none
    of the loan's evidence, so the customer reads the action as what to do and the loan only as the fallback."""
    if plan["main_plan"] != NON_CREDIT:
        return CheckResult("O11", True, "")
    cited = {m.group(1) for m in PLACEHOLDER.finditer(_section(draft.text, heading(MAIN_PLAN, draft.lang)))}
    problems = []
    if plan["action_evidence"] not in cited:
        problems.append(f"the main plan does not cite {plan['action_evidence']}")
    loan = sorted(cited & set(r.decision.chosen.evidence.values())) if r.decision.chosen else []
    if loan:
        problems.append(f"the main plan cites the loan's {loan}")
    return CheckResult("O11", not problems, "; ".join(problems))


RULES = (_o01, _o02, _o03, _o04, _o05, _o06, _o07, _o08, _o10, _o11)
# The rules that read H03's main plan as well as the result.
_PLAN_RULES = (_o10, _o11)
O_RULE_IDS = {f.__name__[1:].upper() for f in (*RULES, _o09)}


# The editions of the checks. Edition 2 adds to O02, O03 and O07 on drafts; edition 3 runs the English
# prohibitions of O02, O04 and O08 on Vietnamese drafts and answers; edition 4 reads English "not only",
# "will not be" and optional collateral as they are meant; edition 5 keeps internal codes out of answers
# (O09) and reads "is not a permitted use" as a prohibition (O08). A stored draft or answer is replayed under
# the edition it was checked with (workflow), so a later edition never keeps an old case from opening.
CHECK_EDITION = 5

# Wording that calls a shortage structural, which is D02's reason not to lend. "Thiếu hụt kéo dài" is left
# to the RM: with a number of weeks after it, it states a fact.
STRUCTURAL_CLAIM = re.compile(
    _strip(
        r"\b(?:tính(?: chất)?|yếu tố|vấn đề|nguyên nhân|theo|do|thiếu hụt)\s+(?:cơ cấu|cấu trúc)\b(?! chi phí| lại)"
        r"|\bkhông (?:phải )?(?:chỉ|đơn thuần|chỉ đơn thuần) (?:do|là|vì|đến từ)\s+"
        r"(?:(?!giải pháp|biện pháp|phương án|cách)\w+\s+){0,3}?"
        r"(?:cao điểm|nhất thời|tạm thời|đợt|lần|tuần)\b"
    )
)
_SECURE = r"(?:bảo đảm|đảm bảo)"
# "Đảm bảo" also means "make sure" ("giảm tồn kho để đảm bảo dòng tiền"), so it needs an asset or the loan beside it.
COLLATERAL = re.compile(
    _strip(
        rf"\btài sản (?:(?!để\b)\w+ ){{0,3}}?{_SECURE}\b|\btsbđ\b|\blàm {_SECURE}\b|\bthế chấp\b|\bcầm cố\b"
        rf"|\b{_SECURE} (?:bằng|bởi|là|gồm) (?:\w+ ){{0,3}}?"
        r"(?:tài sản|hàng|tồn kho|đất|bất động sản|nhà|máy móc|xe|sổ tiết kiệm|kho|nông sản)\b"
        rf"|\bđể {_SECURE}(?: (?:cho )?(?:khoản )?vay\b|\s*(?:[.,;\n]|$))"
    )
)
RISK = re.compile(_strip(r"\brủi ro\b"))
RAISES_MARGIN = re.compile(
    _strip(
        r"\bbiên (?:lợi nhuận|lãi|gộp)\b|\btăng biên\b|\b(?:tỷ|tỉ) suất lợi nhuận\b|\b(?:lợi nhuận|lãi) gộp\b"
        r"|\bgiá vốn\b|\btăng giá\b|(?<!đánh )\bgiá bán\b"
    )
)
# A denial reaches three words ahead, or to the end of its clause when it opens with one of these verbs ("chưa có
# dấu hiệu cho thấy thiếu hụt mang tính cơ cấu"); a reason or a consequence after it is a new statement.
# "Không chỉ" adds to a claim, it does not deny it.
DENIED_BEFORE = re.compile(
    _strip(
        r"\b(?:không|chưa|tránh)\s+(?!chỉ\b|những\b)(?:(?:\S+\s+){0,3}"
        r"|(?:phải(?: là| do| vì)?|có|thấy|cho thấy|đòi hỏi|yêu cầu|bắt buộc|cần)\s+(?:(?!(?:vì|bởi|nên)\s)\S+\s+)*)$"
    )
)


def _affirmed(claim: re.Pattern[str], text: str, denial: re.Pattern[str] = DENIED_BEFORE) -> list[str]:
    """What the pattern finds in stripped text, leaving out a match its own clause denies."""
    return [m.group(0) for m in claim.finditer(text) if not denial.search(CLAUSE_BREAK.split(text[: m.start()])[-1])]


STRUCTURAL_CLAIM_EN = re.compile(
    r"\bstructural(?:ly)?\b(?! (?:costs?|changes?|reform))"
    r"|\bnot (?:just|only|merely|simply) (?:due to |because of |caused by |from )?(?:a |an |one )?"
    r"(?:temporary|one[- ]off|passing|seasonal|short[- ]term|single|peak)\b"
)
# "Not just a one-off" adds to a claim, it does not deny it.
DENIED_EN = re.compile(rf"(?!\bnot (?:just|only|merely|simply)\b){_NOT}\s+(?:[\w-]+\s+){{0,4}}$")
RISK_EN = re.compile(r"\brisks?\b")
_SECURITY_EN = r"\b(?:collateral|mortgages?|mortgaged|pledge[ds]?|secured (?:by|against|on|with|over)|be secured)\b"
COLLATERAL_EN = re.compile(_SECURITY_EN + r"(?! (?:is |are )?not\b)")
# Edition 4: collateral the text calls optional, or says is not asked for, is not disclosed.
COLLATERAL_EN_4 = re.compile(
    rf"(?<!optional ){_SECURITY_EN}"
    r"(?!(?:,?\s+(?!not\b)\w+){0,2}?(?:\s+(?:optional|unnecessary|voluntary|waived)\b"
    r"|(?:\s+(?:not|never)|n['’]t)\b(?!\s+(?:optional|only|just|merely|simply)\b)))"
)
RAISES_MARGIN_EN = re.compile(
    r"\b(?:gross )?margins?\b|\bgross profit\b|\bselling prices?\b|\b(?:raise|raising|increase|increasing) prices?\b"
    r"|\bpricing\b|\bcost of goods\b"
)


def _calls_a_loan_case_structural(draft: Draft, r: CaseResult) -> list[str]:
    """O02: a draft that recommends a loan never gives D02's reason for not lending, in words or in figures."""
    if r.decision.chosen is None:
        return []
    found = _affirmed(STRUCTURAL_CLAIM, _strip(PLACEHOLDER.sub(" ", draft.text).lower()))
    if draft.lang == "en":
        found += _affirmed(STRUCTURAL_CLAIM_EN, PLACEHOLDER.sub(" ", draft.text).lower(), DENIED_EN)
    found += [
        m.group(0) for m in PLACEHOLDER.finditer(draft.text) if re.match(r"(first|second)_block_", m.group(2) or "")
    ]
    return [f"calls the shortage structural while recommending a loan: {found}"] if found else []


def _hides_the_loans_risks(draft: Draft, r: CaseResult) -> list[str]:
    """O03: a draft that recommends a loan names its risks, and the collateral when P10 says it needs some."""
    offer = r.decision.chosen
    if offer is None:
        return []
    en = draft.lang == "en"
    text = _strip(PLACEHOLDER.sub(" ", draft.text).lower())
    risk, collateral, denial = (RISK_EN, COLLATERAL_EN, DENIED_EN) if en else (RISK, COLLATERAL, DENIED_BEFORE)
    if en and draft.edition >= 4:
        collateral = COLLATERAL_EN_4
    problems = [] if _affirmed(risk, text, denial) else [f"no risk of the loan is named ({'risk' if en else 'rủi ro'})"]
    if r.decision.vpbank_alternative:  # what the alternative takes as collateral says nothing of the chosen loan
        chosen = offer.product_id.lower()
        text = re.sub(
            r"[^.,;\n]*\b(?:vpbank|p-vpb)\b[^.,;\n]*", lambda m: m.group(0) if chosen in m.group(0) else " ", text
        )
    if "can_tsbd" in offer.risk_flags and not _affirmed(collateral, text, denial):
        word = "" if en else " (tài sản bảo đảm)"
        problems.append(f"the loan needs collateral{word}, which the text does not say")
    return problems


def _leaves_out_the_margin(draft: Draft, r: CaseResult) -> list[str]:
    """O07: N03's gap closes by cutting cost or by raising the margin; a draft that shows it names the margin too."""
    en = draft.lang == "en"
    margin, denial = (RAISES_MARGIN_EN, DENIED_EN) if en else (RAISES_MARGIN, DENIED_BEFORE)
    if not any(a.rule_id == "N03" for a in r.actions) or _affirmed(margin, _strip(draft.text.lower()), denial):
        return []
    return [f"N03 is shown without raising the margin ({'raise the gross margin' if en else 'tăng biên lợi nhuận'})"]


def _english_structural(draft: Draft, r: CaseResult) -> list[str]:
    """O02 on a Vietnamese draft that recommends a loan: D02's reason for not lending, in English."""
    if r.decision.chosen is None:
        return []
    lower = unicodedata.normalize("NFC", PLACEHOLDER.sub(" ", draft.text).lower())
    found = [
        m.group(0)
        for m in STRUCTURAL_CLAIM_EN.finditer(lower)
        if not _denied_in_english(lower, m.start(), draft.edition)
    ]
    return [f"calls the shortage structural while recommending a loan: {found}"] if found else []


_EDITION_2 = {"O02": _calls_a_loan_case_structural, "O03": _hides_the_loans_risks, "O07": _leaves_out_the_margin}
# What edition 3 adds to a Vietnamese text; an English one has had these patterns all along.
_EDITION_3_ANSWER = {"O02": [_english_recommendations], "O04": [_english_approval], "O08": [_english_refinance]}
_EDITION_3_DRAFT = {**_EDITION_3_ANSWER, "O02": [_english_recommendations, _english_structural]}


def _added(check: CheckResult, draft: Draft, r: CaseResult, rules: Sequence[Any]) -> CheckResult:
    """The check with what a later edition's rules find besides."""
    found = [p for rule in rules for p in rule(draft, r) if p not in check.detail]
    return CheckResult(check.rule_id, False, "; ".join(filter(None, [check.detail, *found]))) if found else check


def check_draft(
    draft: Draft, result: CaseResult, plan: Mapping[str, Any] | None = None, edition: int = CHECK_EDITION
) -> list[CheckResult]:
    """Every O rule a draft must pass. plan is H03's latest output; None reads the engine's own run of H03.
    edition: the edition of the checks a stored draft was logged with."""
    plan = plan or result.ledger[result.plan].output
    draft = replace(draft, edition=edition)
    checks = [rule(draft, result, plan) if rule in _PLAN_RULES else rule(draft, result) for rule in RULES]
    if edition < 2:
        return checks
    out = []
    for c in checks:
        rules = [_EDITION_2[c.rule_id]] if c.rule_id in _EDITION_2 else []
        if edition >= 3 and draft.lang != "en":
            rules += _EDITION_3_DRAFT.get(c.rule_id, [])
        out.append(_added(c, draft, result, rules))
    return out


# An RM assistant answer explains one point; it is not the advice, so the rules about what the
# advice must contain (O03, O05, O07) do not apply to it. O02 does: an answer names no product
# outside the case and recommends none but D's.
ANSWER_RULES = (_o01, _o02, _o04, _o06, _o08, _o09)


def check_answer(
    text: str,
    result: CaseResult,
    scenarios: Sequence[Ledger] = (),
    rules: Sequence[str] | None = None,
    lang: str = "vi",
    edition: int = CHECK_EDITION,
) -> list[CheckResult]:
    """The answer rules; O01 also resolves placeholders in the scenario ledgers given, and lets the
    answer name the case's documents as they are. rules: only these rule ids, as an answer logged
    under an earlier set of answer rules was checked; None runs them all. edition: the edition of the
    checks a stored answer was logged with."""
    d = result.decision
    answer = Draft(d.outcome, d.chosen.product_id if d.chosen else None, text, lang, edition)
    out = []
    for rule in ANSWER_RULES:
        if rules is not None and rule.__name__[1:].upper() not in rules:
            continue
        if rule is _o01:
            out.append(rule(answer, result, scenarios, documents=True))
        elif rule is _o09:
            out.append(rule(answer, result, scenarios))
        else:
            out.append(rule(answer, result))
    if edition >= 3 and lang != "en":
        out = [_added(c, answer, result, _EDITION_3_ANSWER.get(c.rule_id, [])) for c in out]
    return out
