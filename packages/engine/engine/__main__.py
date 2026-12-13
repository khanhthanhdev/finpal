"""Usage: python -m engine SME0009 [SME1091 ...]   prints each case's result as JSON
       python -m engine --summary               counts outcomes over all 1,350 cases
"""

import json
import sys
from collections import Counter
from dataclasses import asdict

from . import DataStore, evaluate_case


def _offer(o):
    return {
        "product": o.product_id,
        "amount": o.amount,
        "coverage": str(o.coverage.quantize(o.coverage.__class__("0.0001"))),
        "rate": str(o.rate),
        "days_of_use": o.days_of_use,
        "cost": o.cost,
        "on_time": o.on_time,
        "score": str(o.score),
        "excluded_by": o.excluded_by,
        "repayment_source": o.repayment_source,
    }


def report(result) -> dict:
    c, d = result.cash, result.decision
    return {
        "case": result.data.case_id,
        "scope": result.data.case["pham_vi_tu_van"],
        "cash": {
            "factual_deficit": c.factual_deficit,
            "lowest": c.lowest,
            "lowest_week": c.lowest_week,
            "first_negative_week": c.first_negative_week,
            "negative_weeks": c.negative_weeks,
            "buffer": c.buffer,
            "need": c.need,
            "recovery_week": c.recovery_week,
        },
        "eligibility": {r.product_id: list(r.failed_rules) or "ok" for r in result.eligibility},
        "offers": [_offer(o) for o in result.offers],
        "actions": [result.ledger[a.evidence].output | {"rule": a.rule_id} for a in result.actions],
        "decision": {"rule": d.rule_id, "outcome": d.outcome, "product": d.chosen.product_id if d.chosen else None},
        "vpbank_alternative": d.vpbank_alternative,
        "missing_documents": [m["ten_ho_so"] for m in result.missing_documents],
        "evidence_count": len(result.ledger.records()),
    }


def main(argv: list[str]) -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    store = DataStore()
    if argv == ["--summary"]:
        counts = Counter()
        for sme_id in store.case_ids():
            r = evaluate_case(store, sme_id)
            counts[(r.data.case["pham_vi_tu_van"], r.decision.outcome)] += 1
        for (scope, outcome), n in sorted(counts.items()):
            print(f"{scope:12} {outcome:34} {n:5}")
        return
    for sme_id in argv:
        print(json.dumps(report(evaluate_case(store, sme_id)), ensure_ascii=False, indent=2, default=str))


if __name__ == "__main__":
    main(sys.argv[1:])
