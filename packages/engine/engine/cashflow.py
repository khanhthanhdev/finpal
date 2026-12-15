"""C rules: weekly balance, factual deficit, safety buffer and capital need.

C01 and C02 follow the reference cash position in Appendix A of the case, so the factual
deficit is comparable across teams. C03 and C04 are the team's own buffer and need.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from . import params
from .data import CaseData, num
from .evidence import Ledger


@dataclass(frozen=True)
class CashPosition:
    balances: tuple[int, ...]
    lowest: int
    lowest_week: int
    first_negative_week: int | None
    negative_weeks: int
    factual_deficit: int
    buffer: int
    need: int
    first_below_buffer_week: int | None
    weeks_below_buffer: int
    recovery_week: int | None  # first week after the lowest one that is back at or above the buffer
    evidence: dict[str, str]


def balance_path(opening: int, inflows: list[int], outflows: list[int]) -> list[int]:
    """C01: end-of-week balances B(1..n)."""
    balances, balance = [], opening
    for inflow, outflow in zip(inflows, outflows):
        balance += inflow - outflow
        balances.append(balance)
    return balances


def need_for(lowest: int, buffer: int) -> int:
    """C04: what must be added so the lowest balance stays at the buffer, rounded up to a million."""
    return -(-max(0, buffer - lowest) // 1_000_000) * 1_000_000


def compute_cash_position(data: CaseData, ledger: Ledger) -> CashPosition:
    case = data.case
    evidence = {}

    opening = num(case, "tien_kha_dung_vnd")
    balances = balance_path(opening, [w.inflow for w in data.weeks], [w.outflow for w in data.weeks])
    evidence["C01"] = ledger.add(
        "C01",
        {
            "working_capital_cases.tien_kha_dung_vnd": opening,
            "weekly_cashflow_forecast": f"tuan 1-{len(data.weeks)}: thu_ky_vong_vnd - chi_ky_vong_vnd",
        },
        balances,
    )

    lowest = min(balances)
    lowest_week = balances.index(lowest) + 1
    negative = [k for k, b in enumerate(balances, 1) if b < 0]
    # DR-09: each run of consecutive negative weeks is its own stretch; one ending at the last
    # week has no recovery inside the forecast.
    stretches = []
    for k in negative:
        if stretches and stretches[-1][1] == k - 1:
            stretches[-1][1] = k
        else:
            stretches.append([k, k])
    deficit = max(0, -lowest)
    evidence["C02"] = ledger.add(
        "C02",
        {f"{evidence['C01']}.balances": "B(1..26)"},
        {
            "lowest": lowest,
            "lowest_week": lowest_week,
            "first_negative_week": negative[0] if negative else None,
            "negative_weeks": len(negative),
            "negative_stretches": [
                {"from_week": a, "to_week": b, "lowest": min(balances[a - 1 : b]), "open_at_end": b == len(balances)}
                for a, b in stretches
            ],
            "factual_deficit": deficit,
        },
    )

    opex = num(case, "chi_phi_van_hanh_thang_vnd")
    by_days = (Decimal(opex) * params.BUFFER_DAYS / 30 / 1000).quantize(Decimal(1), ROUND_HALF_UP) * 1000
    buffer = max(int(by_days), params.BUFFER_FLOOR_VND)
    evidence["C03"] = ledger.add(
        "C03",
        {
            "working_capital_cases.chi_phi_van_hanh_thang_vnd": opex,
            "params.BUFFER_DAYS": params.BUFFER_DAYS,
            "params.BUFFER_FLOOR_VND": params.BUFFER_FLOOR_VND,
        },
        buffer,
    )

    need = need_for(lowest, buffer)
    below = [k for k, b in enumerate(balances, 1) if b < buffer]
    recovery = next((k for k in range(lowest_week + 1, len(balances) + 1) if balances[k - 1] >= buffer), None)
    evidence["C04"] = ledger.add(
        "C04",
        {f"{evidence['C03']}.buffer": buffer, f"{evidence['C02']}.lowest": lowest},
        {
            "need": need,
            "first_below_buffer_week": below[0] if below else None,
            "weeks_below_buffer": len(below),
            "recovery_week": recovery,
        },
    )

    return CashPosition(
        balances=tuple(balances),
        lowest=lowest,
        lowest_week=lowest_week,
        first_negative_week=negative[0] if negative else None,
        negative_weeks=len(negative),
        factual_deficit=deficit,
        buffer=buffer,
        need=need,
        first_below_buffer_week=below[0] if below else None,
        weeks_below_buffer=len(below),
        recovery_week=recovery,
        evidence=evidence,
    )
