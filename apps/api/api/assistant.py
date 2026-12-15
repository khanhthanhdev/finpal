"""The RM assistant: a second agent, which answers the RM's questions about one case's engine results.

Like the drafting agent it only explains. Figures are ledger placeholders, and the answer is
checked against O01, O04, O06 and O08 (engine.output_check.check_answer) twice: here, so the
model can correct itself once, and again in the workflow's ask event, which decides whether the
RM reads it. Its tools read the case only through ctx.deps and return masked data; a new tool
is one more @assistant.tool below.

run_scenario asks the engine for a what-if: N01 or N02 rerun with the assumptions of the RM's
question. The engine computes it in a ledger of its own, on the immutable engine result, so it
runs outside the case lock; the API then logs each one as a run_scenario event before the ask.
"""

from __future__ import annotations

import hashlib
import json
import re
from contextlib import nullcontext
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal

from engine import CaseResult
from engine.evidence import Ledger
from engine.output_check import CASE_ID, _strip, check_answer
from engine.scenarios import Scenario, ScenarioRefused, run_scenario
from pydantic import BaseModel, Field
from pydantic_ai import (
    Agent,
    ModelResponse,
    ModelRetry,
    NativeOutput,
    PromptedOutput,
    RetryPromptPart,
    RunContext,
    TextPart,
    ToolCallPart,
    ToolOutput,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.models import Model
from pydantic_ai.models.function import AgentInfo

from . import agent as drafting
from .agent import OUTPUT_MODE, _configured_model, _mask, _ph, case_prompt
from .settings import settings

# A question rarely needs more; this keeps a looping model from filling the audit log.
MAX_SCENARIOS_PER_QUESTION = 3

ASSISTANT_PROMPT = (Path(__file__).resolve().parents[1] / "prompts" / "assistant.md").read_text(encoding="utf-8")
# Logged with every answer, as PROMPT_VERSION is with every draft.
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
QUESTION_HEADING = "Câu hỏi của RM:"


class AnswerText(BaseModel):
    text: str = Field(description="Câu trả lời tiếng Việt; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}.")


@dataclass
class AskDeps:
    """What the assistant reads for one question: the case's engine result, which never changes,
    and the case's what-if scenarios. run_scenario appends the ones it runs, after those the case
    already held, for the API to log."""

    result: CaseResult
    scenarios: list[Scenario]
    held: int = field(init=False)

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
    output_type={"tool": ToolOutput, "native": NativeOutput, "prompted": PromptedOutput}[OUTPUT_MODE](AnswerText),
    instructions=ASSISTANT_PROMPT,
    retries={"tools": 1, "output": 1},
)


@assistant.tool
def get_evidence(ctx: RunContext[AskDeps], evidence_id: str) -> dict[str, Any]:
    """Inputs and output of one evidence record of this case, or of a what-if scenario run for it."""
    # deps holds this case only, so no evidence id reaches another customer's data.
    ledger = next((x for x in (ctx.deps.result.ledger, *ctx.deps.scenario_ledgers) if evidence_id in x), None)
    if ledger is None:
        raise ModelRetry(f"no evidence {evidence_id} in this case")
    e = ledger[evidence_id]
    return _mask({"rule": e.rule_id, "inputs": e.inputs, "output": e.output}, ctx.deps.result)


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
def _passes_answer_checks(ctx: RunContext[AskDeps], out: AnswerText) -> AnswerText:
    failed = [c for c in check_answer(out.text, ctx.deps.result, ctx.deps.scenario_ledgers) if not c.passed]
    # The last attempt goes through as it is: the ask event logs it as withheld, with why.
    if failed and ctx.retry < ctx.max_retries:
        raise ModelRetry("Câu trả lời vi phạm: " + "; ".join(f"{c.rule_id} {c.detail}" for c in failed))
    return out


def mask_question(question: str, result: CaseResult) -> str:
    """The question as it may be logged and sent: personal data and other customers' ids masked."""
    own = result.data.case_id
    masked = _mask(question.strip(), result)
    return CASE_ID.sub(lambda m: m.group(0) if m.group(0) == own else "[MA_KHACH_HANG_KHAC]", masked)


def question_prompt(result: CaseResult, question: str) -> str:
    """The case brief and the already masked question."""
    return case_prompt(result) + f"\n\n{QUESTION_HEADING}\n{question}"


def answer_question(deps: AskDeps, question: str, model: Model | None = None) -> tuple[str, dict[str, Any]]:
    """Runs the assistant once on a masked question; returns the answer text and its model record.

    The scenarios it ran are deps.new_scenarios."""
    result = deps.result
    model = model or _configured_model(mock_assistant, "mock-assistant")
    params = {"temperature": settings().llm_temperature}
    tracer = drafting._tracer
    span = (
        tracer.start_as_current_span("answer_question", attributes={"h4b.case_id": result.data.case_id})
        if tracer
        else nullcontext()
    )
    with span as s:
        run = assistant.run_sync(question_prompt(result, question), model=model, deps=deps, model_settings=params)
    usage = run.usage
    record = {
        "name": model.model_name,
        "parameters": {**params, "output_mode": OUTPUT_MODE},
        "prompt_version": ASSISTANT_PROMPT_VERSION,
        "usage": {"requests": usage.requests, "input_tokens": usage.input_tokens, "output_tokens": usage.output_tokens},
        "trace_id": format(s.get_span_context().trace_id, "032x") if s else None,
    }
    return run.output.text, record


# --- Mock: a deterministic answer from the question and the case, for tests and offline demos. ---

# Words in the question -> what the answer cites first.
_TOPICS = (
    (("đệm", "dem", "buffer"), "buffer"),
    (("thấp nhất", "thap nhat", "âm", "thâm hụt", "tham hut"), "lowest"),
)


OUTCOME_WORDS = {
    "khong_can_von": "chưa cần thêm vốn",
    "khong_nen_vay_thieu_hut_co_cau": "tạm dừng khuyến nghị vay vì thiếu hụt có tính cơ cấu",
    "xu_ly_truoc_khi_vay": "xử lý điều kiện trước khi lập hồ sơ vay",
    "khong_nen_vay_khong_nguon_tra_no": "không nên vay vì chưa có nguồn trả nợ",
    "tai_tro_thieu_hut": "nên tài trợ phần thiếu hụt",
    "tai_tro_mot_phan_va_von_chu": "tài trợ một phần, phần còn lại bằng vốn chủ",
    "chua_du_nguon_tin_dung": "chưa có phương án tín dụng phủ đủ nhu cầu",
}


_NUMBER = r"(\d+(?:[.,]\d+)?)"


def mock_whatif(question: str) -> dict[str, Any] | None:
    """run_scenario's arguments for a what-if question ("nếu ... gia hạn 60 ngày"), else None."""
    q = _strip(question.lower())
    if "neu" not in q:
        return None
    pcts = [(m.start(), m.group(1).replace(",", ".")) for m in re.finditer(_NUMBER + r"\s*%", q)]
    if "tra som" in q or "chiet khau" in q:
        args: dict[str, Any] = {"rule": "N02"}
        discount = re.search(r"chiet khau\D{0,20}?" + _NUMBER + r"\s*%", q)
        if discount:
            args["discount_annual_pct"] = discount.group(1).replace(",", ".")
        share = next((v for at, v in pcts if not discount or at != discount.start(1)), None)
        if share:
            args["share_pct"] = share
        return args if len(args) > 1 else None
    days = re.search(r"(\d+)\s*ngay", q)
    if days and ("gia han" in q or "ngay" in q):
        args = {"rule": "N01", "extension_days": int(days.group(1))}
        if pcts:
            args["share_pct"] = pcts[0][1]
        return args
    return None


def mock_assistant(messages: list, info: AgentInfo) -> ModelResponse:
    parts = [p for m in messages for p in getattr(m, "parts", ())]
    prompt = next(p.content for p in parts if isinstance(p, UserPromptPart))
    b = json.loads(prompt.split("```json\n", 1)[1].rsplit("\n```", 1)[0])
    question = prompt.rsplit(QUESTION_HEADING, 1)[1].strip().lower()
    # The engine's scenario comes back as a dict; a refusal as the retry message.
    returned = [
        p.content for p in parts if isinstance(p, ToolReturnPart | RetryPromptPart) and p.tool_name == "run_scenario"
    ]
    ran = next((c for c in returned if isinstance(c, dict)), None)
    refused = ran is None and bool(returned)
    whatif = mock_whatif(question)
    if whatif and not returned:
        return ModelResponse(parts=[ToolCallPart("run_scenario", whatif)])
    out = {"text": mock_answer(b, question, ran, refused)}
    if info.output_tools:
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])
    return ModelResponse(parts=[TextPart(json.dumps(out, ensure_ascii=False))])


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
    topic = "scenario" if scenario else next((t for words, t in _TOPICS if any(w in question for w in words)), "need")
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
