"""Parameters of the rule set that are the team's own method, not binding conditions.

Every evidence record carries RULE_SET_VERSION. Change a value here only together with
the version, so a case can always be re-run with the rules it was decided by. Unless noted,
the values are the starting values from docs/recommendation-logic.md; the BRD gives the
rationale for each one.
"""

from decimal import Decimal

RULE_SET_VERSION = "0.2.1"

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
REV_UNSECURED_CAP_VND = 2_000_000_000

# P05: a shortage starting in week 1 counts at most this many days to the critical payment.
WEEK1_MAX_DAYS_TO_CRITICAL = 4
LATE_TIMING_SCORE = Decimal("0.15")

# P06: score weights. URGENT applies when the critical payment is URGENT_DAYS away or less
# and the owner cannot bridge any days himself.
WEIGHTS_NORMAL = {
    "coverage": Decimal("0.34"),
    "cost": Decimal("0.36"),
    "timing": Decimal("0.16"),
    "tenor": Decimal("0.14"),
}
WEIGHTS_URGENT = {
    "coverage": Decimal("0.30"),
    "cost": Decimal("0.16"),
    "timing": Decimal("0.40"),
    "tenor": Decimal("0.14"),
}
URGENT_DAYS = 4
COST_CEILING = Decimal("0.10")  # a cost of 10% of the amount scores 0 on cost
TENOR_PENALTY_RATIO = Decimal("1.25")
TENOR_PENALTY_POINTS = Decimal(25)

# P07, P08: an offer is dropped below this amount or above this multiple of the max tenor.
MIN_AMOUNT_VND = 50_000_000
TENOR_EXCLUDE_RATIO = Decimal("1.5")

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

# Workflow: after this many drafts fail the O rules, the RM gets the engine's tables alone.
MAX_DRAFT_ATTEMPTS = 2
