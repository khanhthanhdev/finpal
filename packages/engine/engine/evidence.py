"""Evidence records: one per rule run, so every figure traces back to its inputs and rule.

The same data and the same rule set version always produce the same records. The time a
record is written belongs to the audit log, not to the evidence.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .params import RULE_SET_VERSION


@dataclass(frozen=True)
class Evidence:
    evidence_id: str
    case_id: str
    rule_id: str
    subject: str | None
    inputs: dict[str, Any]
    output: Any
    passed: bool | None
    fix_hint: str | None
    rule_set_version: str
    data_date: str


class Ledger:
    def __init__(self, case_id: str, data_date: str, scope: str | None = None):
        """scope names a ledger apart from the case's own, such as what-if scenario S1, whose ids
        then read EV-<case>-S1-<rule>."""
        self.case_id = case_id
        self.data_date = data_date
        self.scope = scope
        self._records: dict[str, Evidence] = {}

    def add(
        self,
        rule_id: str,
        inputs: dict[str, Any],
        output: Any = None,
        *,
        subject: str | None = None,
        passed: bool | None = None,
        fix_hint: str | None = None,
    ) -> str:
        evidence_id = "-".join(part for part in ("EV", self.case_id, self.scope, rule_id, subject) if part)
        if evidence_id in self._records:
            raise ValueError(f"duplicate evidence {evidence_id}")
        self._records[evidence_id] = Evidence(
            evidence_id,
            self.case_id,
            rule_id,
            subject,
            inputs,
            output,
            passed,
            fix_hint,
            RULE_SET_VERSION,
            self.data_date,
        )
        return evidence_id

    def __getitem__(self, evidence_id: str) -> Evidence:
        return self._records[evidence_id]

    def __contains__(self, evidence_id: object) -> bool:
        return evidence_id in self._records

    def records(self) -> list[Evidence]:
        return list(self._records.values())
