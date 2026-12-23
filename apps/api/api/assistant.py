"""The RM assistant: a second agent, which answers the RM's questions about one case's engine results.

Like the drafting agent it only explains. The model answers in parts: text without digits, and
references to evidence, which join into the placeholder text the rest of the app reads. The
answer is checked against the answer rules (engine.output_check.check_answer: O01, O02, O04, O06,
O08 and O09) twice: here, so the model can correct itself once, and again in the workflow's ask
event, which decides whether the RM reads it. Its tools read the case only through ctx.deps and
return masked data; a new tool is one more @assistant.tool below. find_evidence and get_evidence
are its retrieval: the model looks up the record it cites instead of guessing an id or a field.

The RM asks within a chat: the model reads that chat's latest turns, as logged, and the passages
the RM selected on the case page for this question, with the evidence records shown in them.

stream_answer runs the same agent and reports as it goes: each step, and each finished sentence
that passes those checks on its own. A sentence that fails stops the rest of that attempt.

run_scenario asks the engine for a what-if: N01 or N02 rerun with the assumptions of the RM's
question. The engine computes it in a ledger of its own, on the immutable engine result, so it
runs outside the case lock; the API then logs each one as a run_scenario event before the ask.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import AsyncIterator
from contextlib import nullcontext
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal

import pydantic_core
from engine import CaseResult
from engine.evidence import Ledger
from engine.output_check import CASE_ID, PLACEHOLDER, _strip, check_answer
from engine.scenarios import Scenario, ScenarioRefused, run_scenario
from engine.terms import TERMS, TERMS_EN
from pydantic import BaseModel, Field, ValidationError
from pydantic_ai import (
    Agent,
    AgentRunResultEvent,
    FunctionToolCallEvent,
    ModelResponse,
    ModelRetry,
    NativeOutput,
    PartDeltaEvent,
    PartEndEvent,
    PartStartEvent,
    PromptedOutput,
    RetryPromptPart,
    RunContext,
    TextPart,
    TextPartDelta,
    ThinkingPart,
    ToolCallPart,
    ToolCallPartDelta,
    ToolOutput,
    ToolReturnPart,
    UsageLimits,
    UserPromptPart,
)
from pydantic_ai.models import Model
from pydantic_ai.models.function import AgentInfo, DeltaToolCall
from pydantic_ai.usage import RunUsage

from . import agent as drafting
from .agent import OUTPUT_MODE, _configured_model, _mask, _ph, case_prompt
from .settings import settings

# A question rarely needs more; this keeps a looping model from filling the audit log.
MAX_SCENARIOS_PER_QUESTION = 3
# Model requests for one question. Measured answers took 2 or 3; the longest a sound one can take is
# about 8: two rounds of evidence, three scenarios, the answer, one rewrite and one corrected tool
# call. A model that keeps calling tools instead of answering (DeepSeek did, with native output)
# stops here after a few minutes, not at pydantic-ai's default of 50 requests, some 18 minutes.
QUESTION_LIMITS = UsageLimits(request_limit=8)
# find_evidence lists at most this many records; a case has some three hundred, most of them E rules.
MAX_FOUND_EVIDENCE = 40
# The earlier turns of a chat the model reads; older ones stay in the log and on screen.
MAX_HISTORY_TURNS = 6

ASSISTANT_PROMPT = (Path(__file__).resolve().parents[1] / "prompts" / "assistant.md").read_text(encoding="utf-8")
# Logged with every answer, as PROMPT_VERSION is with every draft.
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
QUESTION_HEADING = "Câu hỏi của RM:"
# Said in the prompt only for English, so a Vietnamese question reads as it did before there was a choice.
IN_ENGLISH = "Ngôn ngữ trả lời: tiếng Anh. Answer in English."


class TextPiece(BaseModel):
    text: str = Field(
        description="Văn bản theo ngôn ngữ trả lời (mặc định tiếng Việt), không chứa chữ số ngoài mã sản phẩm, "
        "mã luật và mã chứng từ."
    )


class EvidenceRef(BaseModel):
    evidence_id: str = Field(description="Mã bằng chứng, ví dụ EV-SME0000-C04.")
    field: str | None = Field(
        None,
        description="Trường trong đầu ra của bằng chứng, ví dụ need; hoặc khóa đầu vào ghi đúng như bằng chứng, "
        "ví dụ financing_products.phi_khoan_vay_pct; bỏ trống khi đầu ra là một giá trị đơn.",
    )


class AnswerParts(BaseModel):
    parts: list[TextPiece | EvidenceRef] = Field(
        description="Câu trả lời theo thứ tự đọc: mảnh văn bản và mảnh con số, mỗi con số là một bằng chứng."
    )


def join_parts(parts: list[TextPiece | EvidenceRef]) -> str:
    """The parts as the placeholder text that is checked, logged and rendered."""
    return "".join(
        p.text if isinstance(p, TextPiece) else "{{" + p.evidence_id + (f".{p.field}" if p.field else "") + "}}"
        for p in parts
    )


@dataclass(frozen=True)
class Turn:
    """An earlier question of the same chat and its answer as logged, placeholders and all; None
    when the answer was withheld, with the rules it failed."""

    question: str
    answer: str | None
    failed: tuple[str, ...] = ()


@dataclass(frozen=True)
class Quote:
    """A passage the RM selected on the case page, masked, and the evidence ids shown in it."""

    text: str
    evidence_ids: tuple[str, ...] = ()


@dataclass
class AskDeps:
    """What the assistant reads for one question: the case's engine result, which never changes,
    the case's what-if scenarios, the earlier turns of the RM's chat and the passages the RM
    selected for this question. run_scenario appends the scenarios it runs, after those the case
    already held, for the API to log."""

    result: CaseResult
    scenarios: list[Scenario]
    history: list[Turn] = field(default_factory=list)
    context: list[Quote] = field(default_factory=list)
    lang: str = "vi"  # the RM's language, "vi" or "en", which the answer is written and checked in
    held: int = field(init=False)
    # The O rules the last rejected answer failed, for stream_answer to report.
    rejected: list[str] = field(init=False, default_factory=list)

    def __post_init__(self) -> None:
        self.held = len(self.scenarios)

    @property
    def new_scenarios(self) -> list[Scenario]:
        return self.scenarios[self.held :]

    @property
    def scenario_ledgers(self) -> list[Ledger]:
        return [s.ledger for s in self.scenarios]


assistant = Agent(
    deps_type=AskDeps,
    output_type={"tool": ToolOutput, "native": NativeOutput, "prompted": PromptedOutput}[OUTPUT_MODE](AnswerParts),
    instructions=ASSISTANT_PROMPT,
    retries={"tools": 1, "output": 1},
)


@assistant.tool
def get_evidence(ctx: RunContext[AskDeps], evidence_id: str) -> dict[str, Any]:
    """Inputs and output of one evidence record of this case, or of a what-if scenario run for it,
    with whether the rule passed and the engine's hint for fixing it when it did not."""
    # deps holds this case only, so no evidence id reaches another customer's data.
    ledger = next((x for x in (ctx.deps.result.ledger, *ctx.deps.scenario_ledgers) if evidence_id in x), None)
    if ledger is None:
        raise ModelRetry(f"không có bằng chứng {evidence_id} trong hồ sơ này; dùng find_evidence để tìm đúng mã")
    e = ledger[evidence_id]
    return _mask(
        {"rule": e.rule_id, "inputs": e.inputs, "output": e.output, "passed": e.passed, "fix_hint": e.fix_hint},
        ctx.deps.result,
    )


@assistant.tool
def find_evidence(ctx: RunContext[AskDeps], rule: str | None = None, subject: str | None = None) -> dict[str, Any]:
    """Lists the evidence records of this case and of its what-if scenarios, to find the evidence id
    and field to cite. Each record gives its rule, subject, whether it passed, and the fields of its
    output that hold one value. Read one with get_evidence.

    Args:
        rule: a rule id or the start of one, for example E07, P04 or E (every eligibility rule).
        subject: the product or document a record is about, or part of it, for example P-VPB-REV.
    """
    found = [
        e
        for ledger in (ctx.deps.result.ledger, *ctx.deps.scenario_ledgers)
        for e in ledger.records()
        if (not rule or e.rule_id.upper().startswith(rule.strip().upper()))
        and (not subject or subject.strip().upper() in (e.subject or "").upper())
    ]
    records = [
        {
            "evidence_id": e.evidence_id,
            "rule": e.rule_id,
            "subject": e.subject,
            "passed": e.passed,
            "fields": _scalar_fields(e.output),
        }
        for e in found[:MAX_FOUND_EVIDENCE]
    ]
    return _mask({"records": records, "not_listed": max(0, len(found) - MAX_FOUND_EVIDENCE)}, ctx.deps.result)


def _scalar_fields(output: Any) -> list[str] | None:
    """The paths in an output that a placeholder may cite; None when the output is one value,
    which a placeholder cites without a field."""
    if not isinstance(output, dict | list):
        return None

    def walk(v: Any, prefix: str) -> list[str]:
        if isinstance(v, dict):
            return [p for k, x in v.items() for p in walk(x, f"{prefix}{k}.")]
        return [] if isinstance(v, list) else [prefix[:-1]]

    return walk(output, "")


# Sequential: each scenario takes the next number, so two calls in one model turn must not race.
@assistant.tool(name="run_scenario", sequential=True)
def run_scenario_tool(
    ctx: RunContext[AskDeps],
    rule: Literal["N01", "N02"],
    extension_days: int | None = None,
    share_pct: Decimal | None = None,
    discount_annual_pct: Decimal | None = None,
) -> dict[str, Any]:
    """Asks the engine to rerun N01 (supplier extension) or N02 (early payment by a buyer) of this
    case with the RM's assumptions, on the same document. An assumption left out keeps the
    engine's value. The result is a scenario for the RM only; it changes no conclusion.

    Args:
        rule: N01 or N02; the case must already have that action.
        extension_days: N01 only: days the supplier extends the bill.
        share_pct: percent of the bill (N01) or invoice (N02) moved, for example 50.
        discount_annual_pct: N02 only: annual early-payment discount in percent, for example 8.
    """
    deps = ctx.deps
    if len(deps.new_scenarios) >= MAX_SCENARIOS_PER_QUESTION:
        raise ModelRetry(f"đã chạy đủ số kịch bản cho một câu hỏi ({MAX_SCENARIOS_PER_QUESTION}); hãy trả lời")
    try:
        s = run_scenario(
            deps.result,
            len(deps.scenarios) + 1,
            rule,
            extension_days=extension_days,
            share_pct=share_pct,
            discount_annual_pct=discount_annual_pct,
        )
    except ScenarioRefused as e:
        raise ModelRetry(f"Engine không chạy kịch bản này: {e}") from e
    deps.scenarios.append(s)
    return _mask(
        {
            "scenario_evidence": s.evidence,
            "rule": s.rule_id,
            "assumptions": s.assumptions,
            "output": s.ledger[s.evidence].output,
            "need_before_evidence": deps.result.cash.evidence["C04"],
            "case_action_evidence": s.base.evidence,
        },
        deps.result,
    )


@assistant.output_validator
def _passes_answer_checks(ctx: RunContext[AskDeps], out: AnswerParts) -> AnswerParts:
    deps = ctx.deps
    checks = check_answer(join_parts(out.parts), deps.result, deps.scenario_ledgers, lang=deps.lang)
    failed = [c for c in checks if not c.passed]
    # The last attempt goes through as it is: the ask event logs it as withheld, with why.
    if failed and ctx.retry < ctx.max_retries:
        ctx.deps.rejected = [c.rule_id for c in failed]
        raise ModelRetry("Câu trả lời vi phạm: " + "; ".join(f"{c.rule_id} {c.detail}" for c in failed))
    return out


def mask_question(question: str, result: CaseResult) -> str:
    """The question as it may be logged and sent: personal data and other customers' ids masked."""
    own = result.data.case_id
    masked = _mask(question.strip(), result)
    return CASE_ID.sub(lambda m: m.group(0) if m.group(0) == own else "[MA_KHACH_HANG_KHAC]", masked)


HISTORY_HEADING = "Các lượt trước trong đoạn chat này, cũ trước mới sau:"
CONTEXT_HEADING = "Đoạn RM bôi đen trên màn hình hồ sơ để hỏi kèm:"


def question_prompt(deps: AskDeps, question: str) -> str:
    """The case brief, the chat's latest turns, the selected passages with the evidence shown in
    them, and last the already masked question. Turns and passages are masked as they were logged."""
    out = [case_prompt(deps.result)]
    if deps.history:
        lines = [HISTORY_HEADING]
        for t in deps.history[-MAX_HISTORY_TURNS:]:
            lines.append(f"- RM hỏi: {t.question}")
            withheld = f"(bị chặn, không qua {', '.join(t.failed)}; RM không đọc được câu này)"
            lines.append(f"  Trợ lý đáp: {t.answer if t.answer is not None else withheld}")
        out.append("\n".join(lines))
    if deps.context:
        ledgers = (deps.result.ledger, *deps.scenario_ledgers)
        lines = [CONTEXT_HEADING]
        for n, q in enumerate(deps.context, 1):
            lines.append(f"{n}. «{q.text}»")
            shown = {
                i: {"rule": ledger[i].rule_id, "output": ledger[i].output}
                for i in q.evidence_ids
                for ledger in ledgers
                if i in ledger
            }
            if shown:
                lines.append(
                    "   Bằng chứng hiện trong đoạn: " + json.dumps(_mask(shown, deps.result), ensure_ascii=False)
                )
        out.append("\n".join(lines))
    if deps.lang == "en":
        out.append(IN_ENGLISH)
    return "\n\n".join([*out, f"{QUESTION_HEADING}\n{question}"])


def _span(name: str, result: CaseResult):
    tracer = drafting._tracer
    return (
        tracer.start_as_current_span(name, attributes={"h4b.case_id": result.data.case_id}) if tracer else nullcontext()
    )


def _record(model: Model, params: dict[str, Any], usage: RunUsage, span: Any) -> dict[str, Any]:
    return {
        "name": model.model_name,
        "parameters": {**params, "output_mode": OUTPUT_MODE},
        "prompt_version": ASSISTANT_PROMPT_VERSION,
        "usage": {"requests": usage.requests, "input_tokens": usage.input_tokens, "output_tokens": usage.output_tokens},
        "trace_id": format(span.get_span_context().trace_id, "032x") if span else None,
    }


def answer_question(deps: AskDeps, question: str, model: Model | None = None) -> tuple[str, dict[str, Any]]:
    """Runs the assistant once on a masked question; returns the answer text and its model record.

    The scenarios it ran are deps.new_scenarios."""
    model = model or _configured_model(mock_assistant, "mock-assistant", mock_assistant_stream)
    params = {"temperature": settings().llm_temperature}
    with _span("answer_question", deps.result) as s:
        run = assistant.run_sync(
            question_prompt(deps, question),
            model=model,
            deps=deps,
            model_settings=params,
            usage_limits=QUESTION_LIMITS,
        )
    return join_parts(run.output.parts), _record(model, params, run.usage, s)


# --- Streaming: steps, then the answer sentence by sentence, each checked before it is sent. ---

# A sentence ends at . ! ? or … before white space, or at a line break. Placeholders never match:
# the dot in {{EV-X.need}} is followed by a letter, and the text pieces hold no digits.
SENTENCE_END = re.compile(r"(?<=[.!?…])\s+|\n+")


def _step(tool: str, args: Any) -> str:
    """What the RM reads while a tool runs; names evidence ids and rules only, never a figure."""
    if isinstance(args, str):
        try:
            args = json.loads(args or "{}")
        except ValueError:
            args = {}
    args = args if isinstance(args, dict) else {}
    if tool == "run_scenario":
        return "Đang tính kịch bản tham khảo"
    if tool == "get_evidence" and isinstance(args.get("evidence_id"), str):
        return f"Đang đọc căn cứ {args['evidence_id']}"
    if tool == "find_evidence":
        about = " ".join(v for v in (args.get("rule"), args.get("subject")) if isinstance(v, str) and v)
        return f"Đang tìm căn cứ {about}".strip()
    return "Đang tra cứu hồ sơ"


def _complete_parts(raw: str, ended: bool) -> list[TextPiece | EvidenceRef]:
    """The pieces of a partial output whose JSON is complete. Until the output ends, the last piece
    may still be growing (a truncated text, or a reference still missing its field), so it waits."""
    try:
        data = pydantic_core.from_json(raw or "{}", allow_partial=True)
    except ValueError:
        return []
    pieces = data.get("parts") if isinstance(data, dict) else None
    if not isinstance(pieces, list):
        return []
    pieces = pieces if ended else pieces[:-1]
    try:
        return AnswerParts.model_validate({"parts": pieces}).parts
    except ValidationError:
        return []


async def stream_answer(deps: AskDeps, question: str, model: Model | None = None) -> AsyncIterator[dict[str, Any]]:
    """Runs the assistant on a masked question and yields, as they happen:

    {"type": "step", "text"}: a tool call, or the model starting to write;
    {"type": "sentence", "text"}: a finished sentence, with placeholders, that passed the answer
      rules on its own; once a sentence fails, the rest of that attempt is held back;
    {"type": "restart", "rules"}: the whole answer failed those rules, so the sentences sent so far
      are void and the model writes again;
    {"type": "done", "text", "model"}: the final answer and its model record, as answer_question
      returns them.

    The scenarios it ran are deps.new_scenarios, as for answer_question."""
    model = model or _configured_model(mock_assistant, "mock-assistant", mock_assistant_stream)
    params = {"temperature": settings().llm_temperature}
    writing = OUTPUT_MODE == "tool"  # the output arrives as a tool call; otherwise as text
    raw, ended, sent, held_back, attempts, at = "", False, 0, False, 0, -1

    def sentences() -> list[str]:
        nonlocal sent, held_back
        if held_back:
            return []
        text = join_parts(_complete_parts(raw, ended))
        cut = len(text) if ended else max((m.end() for m in SENTENCE_END.finditer(text, sent)), default=sent)
        out = []
        for chunk in SENTENCE_END.split(text[sent:cut]):
            if not chunk.strip():
                continue
            if not all(c.passed for c in check_answer(chunk, deps.result, deps.scenario_ledgers, lang=deps.lang)):
                held_back = True
                break
            out.append(chunk.strip())
        sent = cut
        return out

    with _span("answer_question", deps.result) as s:
        async with assistant.run_stream_events(
            question_prompt(deps, question),
            model=model,
            deps=deps,
            model_settings=params,
            usage_limits=QUESTION_LIMITS,
        ) as events:
            async for e in events:
                if isinstance(e, FunctionToolCallEvent):
                    yield {"type": "step", "text": _step(e.part.tool_name, e.part.args)}
                elif isinstance(e, PartStartEvent) and isinstance(e.part, ThinkingPart):
                    # A reasoning model thinks for many seconds first; what it thinks is never sent.
                    yield {"type": "step", "text": "Đang phân tích câu hỏi"}
                elif isinstance(e, PartStartEvent) and (
                    getattr(e.part, "tool_kind", None) == "output" if writing else isinstance(e.part, TextPart)
                ):
                    if attempts:
                        yield {"type": "restart", "rules": deps.rejected}
                    attempts += 1
                    at, ended, sent, held_back = e.index, False, 0, False
                    raw = (e.part.args_as_json_str() if e.part.args else "") if writing else e.part.content
                    yield {"type": "step", "text": "Đang viết câu trả lời"}
                elif isinstance(e, PartDeltaEvent) and attempts and not ended and e.index == at:
                    d = e.delta
                    if writing and isinstance(d, ToolCallPartDelta) and isinstance(d.args_delta, str):
                        raw += d.args_delta
                    elif not writing and isinstance(d, TextPartDelta):
                        raw += d.content_delta
                    else:
                        continue
                    for t in sentences():
                        yield {"type": "sentence", "text": t}
                elif isinstance(e, PartEndEvent) and attempts and not ended and e.index == at:
                    if writing and getattr(e.part, "tool_kind", None) == "output":
                        raw = e.part.args_as_json_str()
                    elif not writing and isinstance(e.part, TextPart):
                        raw = e.part.content
                    else:
                        continue
                    ended = True
                    for t in sentences():
                        yield {"type": "sentence", "text": t}
                    yield {"type": "step", "text": "Đang kiểm tra câu trả lời"}
                elif isinstance(e, AgentRunResultEvent):
                    run = e.result
                    yield {
                        "type": "done",
                        "text": join_parts(run.output.parts),
                        "model": _record(model, params, run.usage, s),
                    }


# --- Mock: a deterministic answer from the question and the case, for tests and offline demos. ---

# Words in the question -> what the answer cites first.
_TOPICS = (
    (("đệm", "dem", "mức dự phòng", "muc du phong", "buffer"), "buffer"),
    (
        ("thấp nhất", "thap nhat", "âm", "thâm hụt", "tham hut", "thiếu hụt", "thieu hut", "lowest", "shortfall"),
        "lowest",
    ),
)


OUTCOME_WORDS = TERMS["ket_luan_tro_ly_ai"]


_NUMBER = r"(\d+(?:[.,]\d+)?)"


def mock_whatif(question: str) -> dict[str, Any] | None:
    """run_scenario's arguments for a what-if question ("nếu ... gia hạn 60 ngày"), else None."""
    q = _strip(question.lower())
    if "neu" not in q and not re.search(r"\bif\b", q):
        return None
    pcts = [(m.start(), m.group(1).replace(",", ".")) for m in re.finditer(_NUMBER + r"\s*%", q)]
    if any(words in q for words in ("tra som", "chiet khau", "early", "discount")):
        args: dict[str, Any] = {"rule": "N02"}
        # "a 20% annual discount" puts the rate first; "discount of 20%" after.
        rate_first = _NUMBER + r"\s*%\s*(?:(?:annual|yearly|a year|per year)\s+)?discount"
        discount = re.search(rate_first, q) or re.search(r"(?:chiet khau|discount)\D{0,20}?" + _NUMBER + r"\s*%", q)
        if discount:
            args["discount_annual_pct"] = discount.group(1).replace(",", ".")
        share = next((v for at, v in pcts if not discount or at != discount.start(1)), None)
        if share:
            args["share_pct"] = share
        return args if len(args) > 1 else None
    days = re.search(r"(\d+)\s*(?:ngay|days?)", q)
    if days:
        args = {"rule": "N01", "extension_days": int(days.group(1))}
        if pcts:
            args["share_pct"] = pcts[0][1]
        return args
    return None


def mock_assistant(messages: list, info: AgentInfo) -> ModelResponse:
    parts = [p for m in messages for p in getattr(m, "parts", ())]
    prompt = next(p.content for p in parts if isinstance(p, UserPromptPart))
    b = json.loads(prompt.split("```json\n", 1)[1].split("\n```", 1)[0])
    before, question = prompt.rsplit(QUESTION_HEADING, 1)
    question = question.strip().lower()
    lang = "en" if IN_ENGLISH in before else "vi"
    # A selected passage says what "this" in the question is about.
    selected = before.rsplit(CONTEXT_HEADING, 1)[1].lower() if CONTEXT_HEADING in before else ""
    # The engine's scenario comes back as a dict; a refusal as the retry message.
    returned = [
        p.content for p in parts if isinstance(p, ToolReturnPart | RetryPromptPart) and p.tool_name == "run_scenario"
    ]
    ran = next((c for c in returned if isinstance(c, dict)), None)
    refused = ran is None and bool(returned)
    whatif = mock_whatif(question)
    if whatif and not returned:
        return ModelResponse(parts=[ToolCallPart("run_scenario", whatif)])
    answer = mock_answer_en if lang == "en" else mock_answer
    out = {"parts": to_parts(answer(b, f"{question}\n{selected}", ran, refused))}
    if info.output_tools:
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])
    return ModelResponse(parts=[TextPart(json.dumps(out, ensure_ascii=False))])


def to_parts(text: str) -> list[dict[str, str]]:
    """Placeholder text as the parts a model answers in."""
    out, pos = [], 0
    for m in PLACEHOLDER.finditer(text):
        if m.start() > pos:
            out.append({"text": text[pos : m.start()]})
        out.append({"evidence_id": m.group(1), **({"field": m.group(2)} if m.group(2) else {})})
        pos = m.end()
    if pos < len(text):
        out.append({"text": text[pos:]})
    return out


def streaming(fn: Any) -> Any:
    """A FunctionModel stream function that sends fn's response in small chunks, as a real model does."""

    async def stream(messages: list, info: AgentInfo) -> AsyncIterator[str | dict[int, DeltaToolCall]]:
        for i, part in enumerate(fn(messages, info).parts):
            if isinstance(part, TextPart):
                for k in range(0, len(part.content), 24):
                    yield part.content[k : k + 24]
                continue
            args = part.args_as_json_str()
            yield {i: DeltaToolCall(name=part.tool_name, tool_call_id=part.tool_call_id)}
            for k in range(0, len(args), 24):
                yield {i: DeltaToolCall(json_args=args[k : k + 24])}

    return stream


mock_assistant_stream = streaming(mock_assistant)


def _scenario_sentence(sc: dict[str, Any]) -> str:
    e, before = sc["scenario_evidence"], _ph(sc["need_before_evidence"], "need")
    part = "" if sc["assumptions"]["share_pct"] == "100" else f"{_ph(e, 'share_pct')}% "
    if sc["rule"] == "N01":
        change = (
            f"nhà cung cấp gia hạn {part}hóa đơn {_ph(e, 'document')} thêm {_ph(e, 'extension_days')} ngày, "
            f"đến {_ph(e, 'to_date')}"
        )
    else:
        change = (
            f"người mua trả sớm {part}hóa đơn {_ph(e, 'document')} vào {_ph(e, 'to_date')} "
            f"với chiết khấu {_ph(e, 'discount_annual_pct')}%/năm, chi phí {_ph(e, 'cost')} đồng"
        )
    return (
        f"Theo kịch bản giả định engine vừa tính lại: nếu {change}, "
        f"nhu cầu vốn đi từ {before} đồng còn {_ph(e, 'need_after')} đồng. "
        "Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine."
    )


def mock_answer(b: dict[str, Any], question: str, scenario: dict[str, Any] | None = None, refused=False) -> str:
    """scenario: what run_scenario returned for this question; refused: the engine refused to run it."""
    cash, d = b["cash"], b["decision"]
    topic = _topic(question, scenario)
    s = []
    if refused:
        s.append(
            "Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép "
            "hoặc hồ sơ không có hành động tương ứng."
        )
    if topic == "scenario":
        s.append(_scenario_sentence(scenario))
    elif topic == "buffer":
        s.append(f"Mức đệm an toàn engine dùng là {_ph(cash['C03'])} đồng, tách riêng khỏi thâm hụt thực tế.")
    elif topic == "lowest":
        c02 = cash["C02"]
        s.append(
            f"Số dư thấp nhất là {_ph(c02, 'lowest')} đồng vào tuần {_ph(c02, 'lowest_week')}, "
            f"thâm hụt thực tế {_ph(c02, 'factual_deficit')} đồng."
        )
    if topic != "scenario":
        s.append(f"Theo luật C04, nhu cầu vốn là {_ph(cash['C04'], 'need')} đồng.")
    outcome = OUTCOME_WORDS.get(d["outcome"], "như bảng kết luận")
    product = f", với sản phẩm {_ph(d['evidence'], 'product')}" if d["product"] else ""
    s.append(f"Kết luận của engine theo luật {d['rule']} là {outcome}{product}.")
    s.append("Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.")
    return " ".join(s)


OUTCOME_WORDS_EN = TERMS_EN["ket_luan_tro_ly_ai"]


def _topic(question: str, scenario: dict[str, Any] | None) -> str:
    return "scenario" if scenario else next((t for words, t in _TOPICS if any(w in question for w in words)), "need")


def mock_answer_en(b: dict[str, Any], question: str, scenario: dict[str, Any] | None = None, refused=False) -> str:
    """mock_answer in English."""
    cash, d = b["cash"], b["decision"]
    topic = _topic(question, scenario)
    s = []
    if refused:
        s.append(
            "The engine could not run this what-if: the assumption is outside the allowed range or the case "
            "has no matching action."
        )
    if topic == "scenario":
        e, before = scenario["scenario_evidence"], _ph(scenario["need_before_evidence"], "need")
        part = "" if scenario["assumptions"]["share_pct"] == "100" else f"{_ph(e, 'share_pct')}% of "
        if scenario["rule"] == "N01":
            change = (
                f"the supplier extends {part}invoice {_ph(e, 'document')} by {_ph(e, 'extension_days')} days, "
                f"to {_ph(e, 'to_date')}"
            )
        else:
            change = (
                f"the buyer pays {part}invoice {_ph(e, 'document')} early, on {_ph(e, 'to_date')}, for a discount "
                f"of {_ph(e, 'discount_annual_pct')}% a year, costing {_ph(e, 'cost')} VND"
            )
        s.append(
            f"In the what-if the engine has just worked out: if {change}, the funding need goes from {before} VND "
            f"to {_ph(e, 'need_after')} VND. This is for the RM only, needs the other side to agree and does not "
            "change the engine's conclusion."
        )
    elif topic == "buffer":
        s.append(f"The cash buffer the engine uses is {_ph(cash['C03'])} VND, kept apart from the actual shortfall.")
    elif topic == "lowest":
        c02 = cash["C02"]
        s.append(
            f"The lowest balance is {_ph(c02, 'lowest')} VND in week {_ph(c02, 'lowest_week')}, an actual "
            f"shortfall of {_ph(c02, 'factual_deficit')} VND."
        )
    if topic != "scenario":
        s.append(f"Under rule C04, the funding need is {_ph(cash['C04'], 'need')} VND.")
    outcome = OUTCOME_WORDS_EN.get(d["outcome"], "as in the conclusion table")
    product = f", with product {_ph(d['evidence'], 'product')}" if d["product"] else ""
    s.append(f"The engine's conclusion under rule {d['rule']} is: {outcome}{product}.")
    s.append("This explains the engine's result and is not a credit decision.")
    return " ".join(s)
