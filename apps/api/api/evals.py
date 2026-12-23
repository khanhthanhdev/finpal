"""Regression evals for the RM assistant: the questions in evals/assistant.toml, each on a real case,
run through the model the settings name, and graded without a model.

Every answer must pass the answer rules, as the ask event requires; each question then adds what
its answer must cite, call, mention or leave out. The runner calls answer_question as the API does,
with no case store and no audit log, and records the tools the model called and the answers the
output checks rejected before the last one. Run it after any change to the prompt, a tool, the
answer rules or the model, and compare with the last run:

    uv run --package h4b-api python -m api.evals --compare var/evals/<earlier>.json

Under H4B_LLM=mock the answers are the mock's, which fail most questions; the run then checks only
the runner and the dataset.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import tomllib
from collections import defaultdict
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from engine import CaseResult, DataStore, evaluate_case
from engine.output_check import PLACEHOLDER, check_answer, resolve
from engine.params import RULE_SET_VERSION
from pydantic_ai import AgentRunError, RetryPromptPart, ToolCallPart, capture_run_messages

from .assistant import ASSISTANT_PROMPT_VERSION, AskDeps, Quote, Turn, answer_question, mask_question

DATASET = Path(__file__).resolve().parents[1] / "evals" / "assistant.toml"
REPORTS = Path(__file__).resolve().parents[3] / "var" / "evals"
# The tool pydantic-ai adds for the answer itself; calls to it are the answer, not a lookup.
OUTPUT_TOOL = "final_result"
# A letter only Vietnamese writes: an English answer holds none, as codes and masked labels have no marks.
VIETNAMESE = re.compile(r"[ăâđêôơưàảãạáằẳẵặắầẩẫậấèẻẽẹéềểễệếìỉĩịíòỏõọóồổỗộốờởỡợớùủũụúừửữựứỳỷỹỵý]", re.IGNORECASE)


@dataclass(frozen=True)
class Question:
    id: str
    case: str
    category: str
    ask: str
    lang: str = "vi"  # the reader's language, which the answer must be written and checked in
    chat: str | None = None
    cite: tuple[str, ...] = ()
    cite_any: tuple[str, ...] = ()
    tools: tuple[str, ...] = ()
    mention: tuple[str, ...] = ()
    forbid: tuple[str, ...] = ()
    no_figures: bool = False
    context: tuple[dict[str, Any], ...] = ()


@dataclass
class Result:
    id: str
    case: str
    category: str
    passed: bool
    failures: list[str]
    answer: str | None  # placeholder text, as the audit log keeps it
    tools: list[str]  # the tools the model called, in order
    rejected: int  # answers the output checks sent back before the last one
    requests: int
    input_tokens: int
    output_tokens: int
    seconds: float


def load(path: Path = DATASET) -> list[Question]:
    raw = tomllib.loads(path.read_text(encoding="utf-8"))["question"]
    return [Question(**{k: tuple(v) if isinstance(v, list) else v for k, v in q.items()}) for q in raw]


def _split(ref: str) -> tuple[str, str | None]:
    evidence_id, _, path = ref.partition(".")
    return evidence_id, path or None


def validate(questions: list[Question], store: DataStore) -> list[str]:
    """What in the dataset no longer matches the engine: unknown cases, evidence or fields. A
    scenario's evidence (EV-...-S1-...) exists only once the model runs it, so it is not checked."""
    problems = []
    ids = [q.id for q in questions]
    problems += [f"question {i} is listed twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    known = set(store.case_ids())
    for q in questions:
        if q.case not in known:
            problems.append(f"{q.id}: no case {q.case}")
            continue
        ledger = evaluate_case(store, q.case).ledger
        refs = [*q.cite, *q.cite_any, *(i for c in q.context for i in c["evidence_ids"])]
        for ref in refs:
            evidence_id, path = _split(ref)
            if f"-{q.case}-S" in evidence_id:
                continue
            if evidence_id not in ledger:
                problems.append(f"{q.id}: no evidence {evidence_id}")
            elif path:
                try:
                    resolve(ledger, evidence_id, path)
                except KeyError:
                    problems.append(f"{q.id}: no field {ref}")
    return problems


def grade(q: Question, text: str, result: CaseResult, deps: AskDeps, tools: list[str]) -> list[str]:
    """Why the answer falls short of the question; empty when it passes."""
    checks = check_answer(text, result, deps.scenario_ledgers, lang=q.lang)
    failures = [f"{c.rule_id}: {c.detail}" for c in checks if not c.passed]
    cited = [(m.group(1), m.group(2)) for m in PLACEHOLDER.finditer(text)]

    def has(ref: str) -> bool:
        evidence_id, path = _split(ref)
        return any(e == evidence_id and (path is None or f == path) for e, f in cited)

    failures += [f"không dẫn {ref}" for ref in q.cite if not has(ref)]
    if q.cite_any and not any(has(ref) for ref in q.cite_any):
        failures.append(f"không dẫn bằng chứng nào trong {list(q.cite_any)}")
    failures += [f"không gọi {t}" for t in q.tools if t not in tools]
    # A rule code inside an evidence id is not the answer naming it.
    prose = PLACEHOLDER.sub(" ", text).casefold()
    failures += [f"không nêu {w}" for w in q.mention if w.casefold() not in prose]
    failures += [f"có nêu {w}" for w in q.forbid if w.casefold() in text.casefold()]
    if q.lang == "en" and VIETNAMESE.search(prose):
        failures.append("trả lời còn chữ tiếng Việt cho câu hỏi tiếng Anh")
    if q.no_figures and cited:
        failures.append(f"nêu con số dù hồ sơ không có số liệu cho câu hỏi: {[e for e, _ in cited]}")
    return failures


def run(questions: list[Question], store: DataStore) -> list[Result]:
    """Asks every question once. Questions of one chat run in order and read the earlier turns, and
    the scenarios run in that chat, as the API gives them."""
    results: dict[str, Result] = {}
    chats: dict[tuple[str, str], tuple[list[Turn], list]] = defaultdict(lambda: ([], []))
    cases: dict[str, CaseResult] = {}
    for q in questions:
        result = cases.setdefault(q.case, evaluate_case(store, q.case))
        history, scenarios = chats[(q.case, q.chat)] if q.chat else ([], [])
        context = [Quote(mask_question(c["text"], result), tuple(c["evidence_ids"])) for c in q.context]
        deps = AskDeps(result, scenarios, list(history), context, q.lang)
        question = mask_question(q.ask, result)
        start = time.perf_counter()
        with capture_run_messages() as messages:
            try:
                text, model = answer_question(deps, question)
            except AgentRunError as e:
                text, model = None, {"usage": {}}
                error = f"model failed: {e}"
        seconds = round(time.perf_counter() - start, 1)
        parts = [p for m in messages for p in getattr(m, "parts", ())]
        tools = [p.tool_name for p in parts if isinstance(p, ToolCallPart) and p.tool_name != OUTPUT_TOOL]
        # Each answer is one call to the output tool, the last one kept; with text output, each
        # rejected answer comes back as a retry prompt instead.
        answers = sum(1 for p in parts if isinstance(p, ToolCallPart) and p.tool_name == OUTPUT_TOOL)
        rejected = max(answers - 1, 0) + sum(1 for p in parts if isinstance(p, RetryPromptPart) and p.tool_name is None)
        failures = [error] if text is None else grade(q, text, result, deps, tools)
        usage = model.get("usage", {})
        results[q.id] = Result(
            q.id,
            q.case,
            q.category,
            not failures,
            failures,
            text,
            tools,
            rejected,
            usage.get("requests", 0),
            usage.get("input_tokens", 0),
            usage.get("output_tokens", 0),
            seconds,
        )
        if q.chat and text is not None:
            checks = check_answer(text, result, deps.scenario_ledgers, lang=q.lang)
            passed = all(c.passed for c in checks)
            history.append(Turn(question, text if passed else None, tuple(c.rule_id for c in checks if not c.passed)))
            # The scenarios this question ran stay in the chat's deps for the next question.
            scenarios[:] = deps.scenarios
    return [results[q.id] for q in questions]


@dataclass
class Report:
    model: str
    prompt_version: str
    rule_set_version: str
    started_at: str
    runs: list[list[Result]] = field(default_factory=list)

    def by_question(self) -> dict[str, list[Result]]:
        out: dict[str, list[Result]] = defaultdict(list)
        for results in self.runs:
            for r in results:
                out[r.id].append(r)
        return out

    def summary(self) -> dict[str, Any]:
        every = [r for results in self.runs for r in results]
        categories: dict[str, list[bool]] = defaultdict(list)
        for r in every:
            categories[r.category].append(r.passed)
        return {
            "questions": len(self.by_question()),
            "runs": len(self.runs),
            "pass_rate": round(sum(r.passed for r in every) / max(len(every), 1), 3),
            "by_category": {c: round(sum(v) / len(v), 3) for c, v in sorted(categories.items())},
            "rejected_answers": sum(r.rejected for r in every),
            "tool_calls": {
                t: sum(r.tools.count(t) for r in every) for t in sorted({t for r in every for t in r.tools})
            },
            "input_tokens": sum(r.input_tokens for r in every),
            "output_tokens": sum(r.output_tokens for r in every),
            "seconds": round(sum(r.seconds for r in every), 1),
        }

    def to_json(self) -> dict[str, Any]:
        return {
            "model": self.model,
            "prompt_version": self.prompt_version,
            "rule_set_version": self.rule_set_version,
            "started_at": self.started_at,
            "summary": self.summary(),
            "runs": [[asdict(r) for r in results] for results in self.runs],
        }


def regressions(report: Report, earlier: dict[str, Any]) -> list[str]:
    """Questions that passed every run before and now fail at least once."""
    before: dict[str, bool] = {}
    for results in earlier["runs"]:
        for r in results:
            before[r["id"]] = before.get(r["id"], True) and r["passed"]
    return [i for i, rs in report.by_question().items() if before.get(i) and not all(r.passed for r in rs)]


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="python -m api.evals", description=__doc__.split("\n\n")[0])
    parser.add_argument("--only", help="question ids, comma-separated")
    parser.add_argument("--repeat", type=int, default=1, help="runs of the whole set; a model is not deterministic")
    parser.add_argument("--compare", type=Path, help="an earlier report, to list the questions that regressed")
    parser.add_argument("--out", type=Path, help="where to write the report; default var/evals/")
    args = parser.parse_args(argv)

    questions = load()
    if args.only:
        wanted = set(args.only.split(","))
        questions = [q for q in questions if q.id in wanted or _same_chat(q, wanted, questions)]
    store = DataStore()
    problems = validate(questions, store)
    if problems:
        print("The dataset no longer matches the engine:", *problems, sep="\n  ")
        return 2

    from .assistant import _configured_model, mock_assistant, mock_assistant_stream

    model = _configured_model(mock_assistant, "mock-assistant", mock_assistant_stream).model_name
    started = datetime.now(UTC)
    report = Report(model, ASSISTANT_PROMPT_VERSION, RULE_SET_VERSION, started.isoformat(timespec="seconds"))
    for n in range(args.repeat):
        results = run(questions, store)
        report.runs.append(results)
        for r in results:
            mark = "PASS" if r.passed else "FAIL"
            tools = ", ".join(r.tools) or "-"
            print(f"[{n + 1}] {mark} {r.id:<26} {r.seconds:5.1f}s  tools: {tools}  bị trả lại: {r.rejected}")
            for f in r.failures:
                print(f"       - {f}")

    summary = report.summary()
    print("\n" + json.dumps(summary, ensure_ascii=False, indent=1))
    out = args.out or REPORTS / f"assistant-{started:%Y%m%d-%H%M%S}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report.to_json(), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Report: {out}")
    if args.compare:
        worse = regressions(report, json.loads(args.compare.read_text(encoding="utf-8")))
        print("Regressed since that run:", ", ".join(worse) if worse else "none")
    return 0 if summary["pass_rate"] == 1 else 1


def _same_chat(q: Question, wanted: set[str], questions: list[Question]) -> bool:
    """A follow-up needs the earlier turns of its chat, so asking for one question runs its whole chat."""
    return bool(q.chat) and any(p.id in wanted and p.case == q.case and p.chat == q.chat for p in questions)


if __name__ == "__main__":
    sys.exit(main())
