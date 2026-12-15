"""The RM assistant: a second agent, which answers the RM's questions about one case's engine results.

Like the drafting agent it only explains. Figures are ledger placeholders, and the answer is
checked against O01, O04, O06 and O08 (engine.output_check.check_answer) twice: here, so the
model can correct itself once, and again in the workflow's ask event, which decides whether the
RM reads it. Its tools read the case only through ctx.deps and return masked data; a new tool
is one more @assistant.tool below.
"""

from __future__ import annotations

import hashlib
import json
from contextlib import nullcontext
from pathlib import Path
from typing import Any

from engine import CaseResult
from engine.output_check import CASE_ID, check_answer
from pydantic import BaseModel, Field
from pydantic_ai import (
    Agent,
    ModelResponse,
    ModelRetry,
    NativeOutput,
    PromptedOutput,
    RunContext,
    TextPart,
    ToolCallPart,
    ToolOutput,
    UserPromptPart,
)
from pydantic_ai.models import Model
from pydantic_ai.models.function import AgentInfo

from . import agent as drafting
from .agent import OUTPUT_MODE, _configured_model, _mask, _ph, case_prompt, get_evidence
from .settings import settings

ASSISTANT_PROMPT = (Path(__file__).resolve().parents[1] / "prompts" / "assistant.md").read_text(encoding="utf-8")
# Logged with every answer, as PROMPT_VERSION is with every draft.
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
QUESTION_HEADING = "Câu hỏi của RM:"


class AnswerText(BaseModel):
    text: str = Field(description="Câu trả lời tiếng Việt; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}.")


assistant = Agent(
    deps_type=CaseResult,
    output_type={"tool": ToolOutput, "native": NativeOutput, "prompted": PromptedOutput}[OUTPUT_MODE](AnswerText),
    instructions=ASSISTANT_PROMPT,
    retries={"tools": 1, "output": 1},
)

# The drafting agent's evidence reader: masked, and reads this case only through ctx.deps.
assistant.tool(get_evidence)


@assistant.output_validator
def _passes_answer_checks(ctx: RunContext[CaseResult], out: AnswerText) -> AnswerText:
    failed = [c for c in check_answer(out.text, ctx.deps) if not c.passed]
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


def answer_question(result: CaseResult, question: str, model: Model | None = None) -> tuple[str, dict[str, Any]]:
    """Runs the assistant once on a masked question; returns the answer text and its model record."""
    model = model or _configured_model(mock_assistant, "mock-assistant")
    params = {"temperature": settings().llm_temperature}
    tracer = drafting._tracer
    span = (
        tracer.start_as_current_span("answer_question", attributes={"h4b.case_id": result.data.case_id})
        if tracer
        else nullcontext()
    )
    with span as s:
        run = assistant.run_sync(question_prompt(result, question), model=model, deps=result, model_settings=params)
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


def mock_assistant(messages: list, info: AgentInfo) -> ModelResponse:
    prompt = next(p.content for m in messages for p in getattr(m, "parts", ()) if isinstance(p, UserPromptPart))
    b = json.loads(prompt.split("```json\n", 1)[1].rsplit("\n```", 1)[0])
    question = prompt.rsplit(QUESTION_HEADING, 1)[1].strip().lower()
    out = {"text": mock_answer(b, question)}
    if info.output_tools:
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])
    return ModelResponse(parts=[TextPart(json.dumps(out, ensure_ascii=False))])


def mock_answer(b: dict[str, Any], question: str) -> str:
    cash, d = b["cash"], b["decision"]
    topic = next((t for words, t in _TOPICS if any(w in question for w in words)), "need")
    s = []
    if topic == "buffer":
        s.append(f"Mức đệm an toàn engine dùng là {_ph(cash['C03'])} đồng, tách riêng khỏi thâm hụt thực tế.")
    elif topic == "lowest":
        c02 = cash["C02"]
        s.append(
            f"Số dư thấp nhất là {_ph(c02, 'lowest')} đồng vào tuần {_ph(c02, 'lowest_week')}, "
            f"thâm hụt thực tế {_ph(c02, 'factual_deficit')} đồng."
        )
    s.append(f"Theo luật C04, nhu cầu vốn là {_ph(cash['C04'], 'need')} đồng.")
    outcome = OUTCOME_WORDS.get(d["outcome"], "như bảng kết luận")
    product = f", với sản phẩm {_ph(d['evidence'], 'product')}" if d["product"] else ""
    s.append(f"Kết luận của engine theo luật {d['rule']} là {outcome}{product}.")
    s.append("Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.")
    return " ".join(s)
