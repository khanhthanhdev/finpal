"""What-if scenarios: N01 or N02 rerun with the RM's assumptions in place of the method's.

A scenario runs on the document the engine already picked for that action in this case, and
records its one evidence entry in a ledger of its own, so its ids (EV-<case>-S<n>-N01) never
mix with the case's. The case's ledger, actions and decision stay as they are: a scenario is
for the RM to explore, never part of the advice. The workflow's run_scenario event logs the
assumptions, and a replay reruns the scenario from them.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import TYPE_CHECKING, Any

from . import params
from .actions import Action, _early_collection, _supplier_deferral
from .evidence import Ledger
from .terms import refusal

if TYPE_CHECKING:
    from . import CaseResult

RULES = ("N01", "N02")


class ScenarioRefused(ValueError):
    """The scenario cannot run: an assumption out of range, or no such action in this case."""


@dataclass(frozen=True)
class Scenario:
    number: int  # S<number> in its evidence ids; the case's scenarios count from 1
    rule_id: str
    assumptions: dict[str, Any]  # as logged: extension_days (N01), share_pct, discount_annual_pct (N02)
    base: Action  # the case's own action on the same document
    action: Action
    ledger: Ledger

    @property
    def evidence(self) -> str:
        return self.action.evidence


def _text(d: Decimal) -> str:
    return format(d.normalize(), "f")


def _pct(name: str, value: Any, default: Decimal, bounds: tuple[Decimal, Decimal]) -> Decimal:
    if value is None:
        return default
    try:
        d = Decimal(str(value)) if not isinstance(value, bool) else None
    except InvalidOperation:
        d = None
    if d is None or not d.is_finite():
        raise ScenarioRefused(refusal("kich_ban_khong_phai_so", name=name, value=value))
    if not bounds[0] <= d <= bounds[1]:
        low, high = map(_text, bounds)
        raise ScenarioRefused(refusal("kich_ban_ngoai_khoang", name=name, low=low, high=high, value=_text(d)))
    return d


def run_scenario(
    result: CaseResult,
    number: int,
    rule_id: str,
    *,
    extension_days: Any = None,
    share_pct: Any = None,
    discount_annual_pct: Any = None,
) -> Scenario:
    """Reruns rule_id with the given assumptions; one left out keeps the method's value."""
    if rule_id not in RULES:
        raise ScenarioRefused(refusal("kich_ban_sai_luat", rules=", ".join(RULES), rule=rule_id))
    base = next((a for a in result.actions if a.rule_id == rule_id), None)
    if base is None:
        raise ScenarioRefused(refusal("kich_ban_khong_co_bien_phap", rule=rule_id))
    if rule_id == "N01" and discount_annual_pct is not None:
        raise ScenarioRefused(refusal("chiet_khau_chi_n02"))
    if rule_id == "N02" and extension_days is not None:
        raise ScenarioRefused(refusal("gia_han_chi_n01"))
    share = _pct("share_pct", share_pct, Decimal(100), params.SCENARIO_SHARE_PCT)
    ledger = Ledger(result.data.case_id, result.ledger.data_date, scope=f"S{number}")
    data, cash = result.data, result.cash
    if rule_id == "N01":
        days = params.SUPPLIER_EXTENSION_DAYS if extension_days is None else extension_days
        low, high = params.SCENARIO_EXTENSION_DAYS
        if not isinstance(days, int) or isinstance(days, bool):
            raise ScenarioRefused(refusal("kich_ban_khong_phai_ngay_nguyen", value=days))
        if not low <= days <= high:
            raise ScenarioRefused(
                refusal("kich_ban_ngoai_khoang", name="extension_days", low=low, high=high, value=days)
            )
        assumptions = {"extension_days": days, "share_pct": _text(share)}
        action = _supplier_deferral(data, cash, ledger, days=days, share=share / 100, assumed=assumptions)
    else:
        rate = _pct(
            "discount_annual_pct",
            discount_annual_pct,
            params.EARLY_PAYMENT_DISCOUNT_ANNUAL * 100,
            params.SCENARIO_DISCOUNT_ANNUAL_PCT,
        )
        assumptions = {"share_pct": _text(share), "discount_annual_pct": _text(rate)}
        action = _early_collection(data, cash, ledger, share=share / 100, rate=rate / 100, assumed=assumptions)
    # The same data picks the same document; anything else would be a different action.
    if action is None or action.document != base.document:
        raise ScenarioRefused(refusal("kich_ban_khong_chay_lai", rule=rule_id, document=base.document))
    return Scenario(number, rule_id, assumptions, base, action, ledger)
