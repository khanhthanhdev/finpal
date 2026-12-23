"""The drafting agent: the one step where a model acts, writing the RM's draft from engine results.

The model only explains. Outcome and product come from the D rules, every figure is a ledger
placeholder, and engine.output_check gates the text twice: here, so the model can correct
itself once, and again in the workflow's run_checks, which decides.

H4B_LLM picks the model: "mock" (default) is a deterministic writer that needs no key;
"openai" calls any OpenAI-compatible endpoint at LLM_BASE_URL with LLM_API_KEY and LLM_MODEL.
"""

from __future__ import annotations

import hashlib
import inspect
import json
import os
import re
from contextlib import nullcontext
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx2  # the HTTP library of the openai client
from engine import CaseResult
from engine.output_check import (
    ACCOUNT_NUMBER,
    LENDING_SECTIONS,
    MAIN_PLAN,
    TAX_CODE,
    Draft,
    check_draft,
    heading,
    sections,
)
from engine.terms import TERMS, TERMS_EN
from engine.workflow import TEMPLATE_WRITER
from pydantic import BaseModel, Field, SecretStr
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
from pydantic_ai.models.function import AgentInfo, FunctionModel

from .settings import settings

# pydantic-ai otherwise prints an advert for its hosted tracing; tracing here is H4B_OTLP_ENDPOINT.
os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")

SYSTEM_PROMPT = (Path(__file__).resolve().parents[1] / "prompts" / "system.md").read_text(encoding="utf-8")
PROMPT_VERSION = "system.md@" + hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest()[:12]


class DraftText(BaseModel):
    text: str = Field(
        description="Bản nháp bằng tiếng Việt, hoặc tiếng Anh khi `language` là `en`; mọi con số chỉ qua "
        "placeholder {{mã_bằng_chứng.trường}}."
    )


@dataclass(frozen=True)
class DraftDeps:
    """What one draft reads: the engine's result and H03's latest output, the main plan (DR-08)."""

    result: CaseResult
    plan: dict[str, Any]
    lang: str = "vi"


def _plan(result: CaseResult, plan: dict[str, Any] | None) -> dict[str, Any]:
    """H03's latest output, or the engine's own run of H03 when no rerun is given."""
    return plan or result.ledger[result.plan].output


# tool (default) suits most endpoints; native and prompted serve those without tool calling.
OUTPUT_MODE = settings().llm_output_mode
agent = Agent(
    deps_type=DraftDeps,
    output_type={"tool": ToolOutput, "native": NativeOutput, "prompted": PromptedOutput}[OUTPUT_MODE](DraftText),
    instructions=SYSTEM_PROMPT,
    retries={"tools": 1, "output": 1},
)


@agent.tool
def get_evidence(ctx: RunContext[DraftDeps], evidence_id: str) -> dict[str, Any]:
    """Inputs and output of one evidence record of this case."""
    # deps holds this case only, so no evidence id reaches another customer's data.
    r = ctx.deps.result
    if evidence_id not in r.ledger:
        raise ModelRetry(f"no evidence {evidence_id} in this case")
    e = r.ledger[evidence_id]
    return _mask({"rule": e.rule_id, "inputs": e.inputs, "output": e.output}, r)


@agent.output_validator
def _passes_output_checks(ctx: RunContext[DraftDeps], out: DraftText) -> DraftText:
    r = ctx.deps.result
    failed = [c for c in check_draft(_draft(r, out.text, ctx.deps.lang), r, ctx.deps.plan) if not c.passed]
    # The last attempt goes through as it is: run_checks rejects it and logs why.
    if failed and ctx.retry < ctx.max_retries:
        raise ModelRetry("Bản nháp vi phạm: " + "; ".join(f"{c.rule_id} {c.detail}" for c in failed))
    return out


_tracer = None


def enable_tracing(endpoint: str, api_key: SecretStr | None = None) -> None:
    """Sends agent runs, model calls and tool calls to an OTLP/HTTP collector such as Phoenix.

    Span content is what the model sees: the masked brief and placeholder text, never raw data.
    """
    global _tracer
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    from pydantic_ai import InstrumentationSettings

    provider = TracerProvider(resource=Resource.create({"service.name": "h4b-api"}))
    headers = {"Authorization": f"Bearer {api_key.get_secret_value()}"} if api_key else None
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint, headers=headers)))
    Agent.instrument_all(InstrumentationSettings(tracer_provider=provider))
    _tracer = provider.get_tracer("h4b.agent")


def write_draft(
    result: CaseResult,
    model: Model | None = None,
    rm_comment: str | None = None,
    plan: dict[str, Any] | None = None,
    lang: str = "vi",
) -> tuple[Draft, dict[str, Any]]:
    """Runs the agent once and returns the draft with the model record the audit log needs.

    rm_comment is the RM's note from returning or reopening the case, which the redraft must address.
    plan is H03's latest output; None reads the engine's own run. lang: "vi" or "en", the draft's language."""
    deps = DraftDeps(result, _plan(result, plan), lang)
    model = model or _configured_model()
    params = {"temperature": settings().llm_temperature}
    span = (
        _tracer.start_as_current_span("write_draft", attributes={"h4b.case_id": result.data.case_id})
        if _tracer
        else nullcontext()
    )
    with span as s:
        prompt = case_prompt(result, rm_comment, deps.plan, lang)
        run = agent.run_sync(prompt, model=model, deps=deps, model_settings=params)
    usage = run.usage
    record = {
        "name": model.model_name,
        "parameters": {**params, "output_mode": OUTPUT_MODE},
        "prompt_version": PROMPT_VERSION,
        "rm_comment": rm_comment is not None,
        "usage": {"requests": usage.requests, "input_tokens": usage.input_tokens, "output_tokens": usage.output_tokens},
        # Links this audit entry to its trace in Phoenix.
        "trace_id": format(s.get_span_context().trace_id, "032x") if s else None,
    }
    return _draft(result, run.output.text, lang), record


def case_prompt(
    result: CaseResult, rm_comment: str | None = None, plan: dict[str, Any] | None = None, lang: str = "vi"
) -> str:
    """The case brief the model reads, with personal data masked, and the RM's note when there is one."""
    b = brief(result, plan, lang) if rm_comment is None else {**brief(result, plan, lang), "rm_comment": rm_comment}
    text = json.dumps(_mask(b, result), ensure_ascii=False, indent=1)
    return "Bản tóm tắt hồ sơ:\n```json\n" + text + "\n```"


def _mask(value: Any, result: CaseResult) -> Any:
    """Everything sent to the model passes here: business name, tax code and account numbers."""
    name = re.compile(re.escape(result.data.case["ten_doanh_nghiep"]), re.IGNORECASE)

    # Strings only: an amount such as 8806000000 looks like an account number but is a figure.
    def mask(v: Any) -> Any:
        if isinstance(v, dict):
            return {k: mask(x) for k, x in v.items()}
        if isinstance(v, list):
            return [mask(x) for x in v]
        if isinstance(v, str):
            return ACCOUNT_NUMBER.sub("[SO_TAI_KHOAN]", TAX_CODE.sub("[MA_SO_THUE]", name.sub("[TEN_DOANH_NGHIEP]", v)))
        return v

    return mask(_plain(value))


def brief(r: CaseResult, plan: dict[str, Any] | None = None, lang: str = "vi") -> dict[str, Any]:
    """Only the fields a draft needs; nothing names the business, its owner or its accounts. plan is H03's
    latest output; None reads the engine's own run. lang: the language of the draft."""
    h03 = _plan(r, plan)
    d, cash = r.decision, {k: v for k, v in r.cash.evidence.items() if k != "C01"}
    ids = [*cash.values(), d.evidence]
    chosen = None
    if d.chosen:
        offer_ev = {k: d.chosen.evidence[k] for k in ("P01", "P02", "P04")}
        chosen = {
            "product": d.chosen.product_id,
            "evidence": offer_ev,
            # O03: the draft tells the customer these.
            "risk_flags": list(d.chosen.risk_flags),
            "collateral": d.chosen.product["yeu_cau_tsbd"],
        }
        ids += offer_ev.values()
    alt = None
    if d.vpbank_alternative:
        alt = {
            k: d.vpbank_alternative[k]
            for k in ("product", "eligible", "blocking_rules", "evidence")
            if k in d.vpbank_alternative
        }
        ids.append(alt["evidence"])
    actions = [{"rule": a.rule_id, "evidence": a.evidence} for a in r.actions]
    ids += [a["evidence"] for a in actions]
    case = r.data.case
    return {
        "case": {
            "scope": case["pham_vi_tu_van"],
            "business_type": case["loai_hinh"],
            "industry": case["nganh"],
            "critical_payment_date": case["ngay_chi_trong_yeu"] or None,
        },
        "decision": {
            "rule": d.rule_id,
            "outcome": d.outcome,
            "product": d.chosen.product_id if d.chosen else None,
            "evidence": d.evidence,
        },
        # H03 (DR-08): the main plan; once it is an agreed action, the draft leads with it (O11).
        "plan": {k: h03[k] for k in ("main_plan", "action", "action_evidence")},
        # O10: the headings the draft is laid out under, in order.
        "sections": list(sections(d.outcome, h03, lang)),
        **({} if lang == "vi" else {"language": lang}),
        "cash": cash,
        "chosen_offer": chosen,
        "vpbank_alternative": alt,
        "actions": actions,
        "eligible": [e.product_id for e in r.eligibility if e.eligible],
        "ineligible": [
            {"product": e.product_id, "failed_rules": list(e.failed_rules)} for e in r.eligibility if not e.eligible
        ],
        "evidence": {i: {"rule": r.ledger[i].rule_id, "output": r.ledger[i].output} for i in ids},
    }


def _draft(r: CaseResult, text: str, lang: str = "vi") -> Draft:
    return Draft(r.decision.outcome, r.decision.chosen.product_id if r.decision.chosen else None, text, lang)


def _plain(value: Any) -> Any:
    return json.loads(json.dumps(value, default=str))


def _configured_model(mock: Any = None, mock_name: str = "mock-writer", mock_stream: Any = None) -> Model:
    """The model H4B_LLM names; under mock, the given deterministic function (the draft writer by
    default), and mock_stream for a streamed run."""
    s = settings()
    if s.h4b_llm == "mock":
        return FunctionModel(mock or mock_writer, stream_function=mock_stream, model_name=mock_name)
    from pydantic_ai.models.openai import OpenAIChatModel
    from pydantic_ai.providers.openai import OpenAIProvider

    key = s.llm_api_key.get_secret_value() if s.llm_api_key else None
    provider = OpenAIProvider(base_url=s.llm_base_url, api_key=key, http_client=_http_client())
    return OpenAIChatModel(s.llm_model, provider=provider)


class _CompletionLabel(httpx2.AsyncBaseTransport):
    """Some OpenAI-compatible gateways, such as UnoRouter, label a whole (not streamed) completion
    "chat.completion.chunk", which the OpenAI client refuses. This relabels it; a stream, sent as
    text/event-stream, passes through untouched."""

    def __init__(self) -> None:
        self._inner = httpx2.AsyncHTTPTransport()

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        request.headers["Accept-Encoding"] = "identity"  # so the body can be read and relabelled here
        response = await self._inner.handle_async_request(request)
        if "application/json" not in response.headers.get("content-type", ""):
            return response
        body = (await response.aread()).replace(b'"object":"chat.completion.chunk"', b'"object":"chat.completion"', 1)
        headers = [(k, v) for k, v in response.headers.items() if k.lower() != "content-length"]
        return httpx2.Response(response.status_code, headers=headers, content=body, request=request)

    async def aclose(self) -> None:
        await self._inner.aclose()


def _http_client() -> httpx2.AsyncClient:
    """A client for one model, kept apart from every other: run_sync (POST /ask, drafts) and the
    streamed answer run on different event loops, and a connection pooled on one fails on another.
    No connection outlives its response, so a client dropped after its run holds none open."""
    return httpx2.AsyncClient(
        transport=_CompletionLabel(),
        timeout=httpx2.Timeout(600, connect=5),
        limits=httpx2.Limits(max_keepalive_connections=0),
    )


# --- Template: deterministic text from the same brief a real model gets. The mock model writes it
# through the output tool, and the workflow falls back to it once the model's drafts keep failing. ---

SOURCE_WORDS = TERMS["nguon_tra_no_trong_ban_nhap"]


# What the loan takes as collateral, by the product's yeu_cau_tsbd.
COLLATERAL_WORDS = {
    "cung": "tài sản như bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm",
    "hang_ton": "hàng tồn kho hoặc tài sản khác làm bảo đảm",
    "dat_nong_nghiep": "đất nông nghiệp hoặc kho nông sản làm bảo đảm",
    "tuy_chon": "tài sản bảo đảm",
}


def mock_writer(messages: list, info: AgentInfo) -> ModelResponse:
    prompt = next(p.content for m in messages for p in getattr(m, "parts", ()) if isinstance(p, UserPromptPart))
    b = json.loads(prompt.split("```json\n", 1)[1].rsplit("\n```", 1)[0])
    out = {"text": template_text_en(b) if b.get("language") == "en" else template_text(b)}
    if info.output_tools:
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, out)])
    return ModelResponse(parts=[TextPart(json.dumps(out, ensure_ascii=False))])


def _ph(evidence_id: str, field: str | None = None) -> str:
    return "{{" + evidence_id + (f".{field}" if field else "") + "}}"


def template_draft(
    result: CaseResult, plan: dict[str, Any] | None = None, lang: str = "vi"
) -> tuple[Draft, dict[str, Any]]:
    """The template's draft, with a model record like write_draft's so the audit log reads the same."""
    write, version = (template_text_en, TEMPLATE_VERSION_EN) if lang == "en" else (template_text, TEMPLATE_VERSION)
    record = {"name": TEMPLATE_WRITER, "parameters": {}, "prompt_version": version}
    return _draft(result, write(_plain(brief(result, plan, lang))), lang), record


def template_text(b: dict[str, Any]) -> str:
    ev, cash, d = b["evidence"], b["cash"], b["decision"]
    c02, c03, c04 = cash["C02"], cash["C03"], cash["C04"]
    # One list of sentences per heading of b["sections"] (O10): why, the main plan once a counterparty
    # agreed (O11), the advice (one or two headings), then what to do.
    why: list[str] = [f"Theo dự báo, số dư thấp nhất là {_ph(c02, 'lowest')} đồng vào tuần {_ph(c02, 'lowest_week')}."]
    if ev[c02]["output"]["factual_deficit"] > 0:
        why.append(f"Như vậy doanh nghiệp thâm hụt thực tế {_ph(c02, 'factual_deficit')} đồng.")
    if ev[c04]["output"]["need"] > 0:
        why.append(f"Cộng thêm mức đệm an toàn {_ph(c03)} đồng, nhu cầu vốn là {_ph(c04, 'need')} đồng.")
    else:
        why.append(f"Số dư luôn trên mức đệm an toàn {_ph(c03)} đồng, nên doanh nghiệp chưa cần thêm vốn.")
    main: list[str] = []
    advice: list[str] = []
    cost: list[str] = []
    todo: list[str] = []
    lead = b["plan"]["action_evidence"]

    rule = d["rule"]
    if rule == "D02":
        dv = d["evidence"]
        advice.append(
            f"Tạm dừng khuyến nghị vay: dòng tiền ròng âm {_ph(dv, 'first_block_net')} đồng từ tuần "
            f"{_ph(dv, 'first_block_from_week')} đến tuần {_ph(dv, 'first_block_to_week')} và tiếp tục âm "
            f"{_ph(dv, 'second_block_net')} đồng từ tuần {_ph(dv, 'second_block_from_week')} đến tuần "
            f"{_ph(dv, 'second_block_to_week')}, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay "
            "có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại."
        )
    elif rule == "D03":
        advice.append(TERMS["cau_ket_luan_trong_ban_nhap"]["chua_du_dieu_kien"])
        advice += [
            f"{p['product']} chưa đủ điều kiện theo {', '.join(p['failed_rules'])}." for p in b["ineligible"][:3]
        ]
    elif rule == "D04":
        advice.append(TERMS["cau_ket_luan_trong_ban_nhap"]["khong_nguon_tra_no"])
    elif rule == "D07":
        advice.append(TERMS["cau_ket_luan_trong_ban_nhap"]["chua_du_nguon_tin_dung"])
    elif rule in ("D05", "D06"):
        offer = b["chosen_offer"]
        p01, p02, p04 = (offer["evidence"][k] for k in ("P01", "P02", "P04"))
        advice.append(
            f"Phương án đề xuất là {offer['product']} số tiền {_ph(p01, 'amount')} đồng, dùng trong "
            f"{_ph(p02, 'days_of_use')} ngày."
        )
        if rule == "D06":
            advice.append(TERMS["cau_ket_luan_trong_ban_nhap"]["chi_phu_mot_phan"])
        cost.append(f"Chi phí vốn ước tính {_ph(p04)} đồng.")
        source = ev[p02]["output"]["repayment_source"]
        named = f" {_ph(p02, 'repayment_source.id')}" if "id" in source else ""
        cost.append(
            f"Nguồn trả nợ là {SOURCE_WORDS.get(source['kind'], 'nguồn thu dự kiến')}{named}, dự kiến ngày {_ph(p02, 'repayment_source.date')}."
        )
        risks = ["nếu nguồn trả nợ này về chậm, doanh nghiệp phải có nguồn khác để trả đúng hạn và chi phí vay tăng"]
        if "khong_chung_tu_tra_no" in offer["risk_flags"]:
            risks.append("nguồn trả nợ mới chỉ là dự báo, chưa có chứng từ xác nhận")
        if "can_tsbd" in offer["risk_flags"]:
            risks.append(f"khoản vay cần {COLLATERAL_WORDS[offer['collateral']]}")
        if "tre_han_chi" in offer["risk_flags"]:
            risks.append("tiền vay về sau hạn chi")
        if "lai_suat_minh_hoa" in offer["risk_flags"]:
            risks.append("lãi suất đang dùng là mức minh họa, mức thật có thể khác")
        cost.append(f"Rủi ro cần cân nhắc: {'; '.join(risks)}.")

    if lead and advice and d["product"]:
        advice.insert(0, TERMS["cau_ket_luan_trong_ban_nhap"]["khoan_vay_du_phong"])

    alt = b["vpbank_alternative"]
    if alt:
        v01 = alt["evidence"]
        if alt["eligible"] and "blocking_rules" not in alt:
            out = ev[v01]["output"]
            compare = (
                f"chi phí cao hơn phương án đề xuất {_ph(v01, 'cost_gap')} đồng"
                if out["tier"] == out["chosen_tier"] and out["cost_gap"] > 0
                else "nhưng tiền về không kịp hạn chi hoặc không đủ nhu cầu như phương án đề xuất"
            )
            advice.append(
                f"Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, {alt['product']} đáp ứng được với số tiền "
                f"{_ph(v01, 'amount')} đồng và chi phí {_ph(v01, 'cost')} đồng, {compare}."
            )
        else:
            advice.append(
                f"Sản phẩm VPBank gần nhất là {alt['product']}, hiện chưa dùng được (đủ điều kiện: {_ph(v01, 'eligible')}) "
                f"vì chưa đạt {', '.join(alt['blocking_rules'])}; khi đáp ứng các điều kiện này, doanh nghiệp có thể cân nhắc lại."
            )

    # An action that closes the whole gap still needs the counterparty to agree, so a recommended
    # loan stays the fallback; the text says so instead of "the need falls to 0" next to a loan.
    def after(e: str) -> str:
        if ev[e]["output"]["need_after"] > 0:
            return f"nhu cầu vốn giảm còn {_ph(e, 'need_after')} đồng"
        if d["product"]:
            return "doanh nghiệp không cần vay nữa; khoản vay đề xuất ở trên chỉ là phương án dự phòng khi bên kia chưa đồng ý"
        return "doanh nghiệp không còn thiếu vốn"

    for a in b["actions"]:
        e = a["evidence"]
        if e == lead:
            agreed = (
                f"Nhà cung cấp đã đồng ý gia hạn hóa đơn {_ph(e, 'document')} đến {_ph(e, 'to_date')}"
                if a["rule"] == "N01"
                else f"Người mua đã đồng ý trả sớm hóa đơn {_ph(e, 'document')} vào {_ph(e, 'to_date')} "
                f"với chiết khấu {_ph(e, 'cost')} đồng"
            )
            main.append(f"{agreed}, nên doanh nghiệp đủ tiền chi trả đúng hạn mà không cần vay.")
            todo.insert(0, TERMS["cau_ket_luan_trong_ban_nhap"]["ghi_nhan_thoa_thuan"])
        elif a["rule"] == "N01":
            todo.append(
                f"Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {_ph(e, 'document')} đến {_ph(e, 'to_date')}, {after(e)}."
            )
        elif a["rule"] == "N02":
            todo.append(
                f"Nếu người mua đồng ý trả sớm hóa đơn {_ph(e, 'document')} vào {_ph(e, 'to_date')} với chiết khấu {_ph(e, 'cost')} đồng, {after(e)}."
            )
        elif a["rule"] == "N03":
            todo.append(
                f"Mỗi tháng chi vượt thu {_ph(e, 'monthly_gap')} đồng. Có thể thu hẹp khoảng này từ hai phía: tăng biên "
                "lợi nhuận, như xem lại giá bán và giá vốn, và giảm chi phí vận hành. Khoản chi định kỳ lớn nhất là "
                f"{_ph(e, 'largest_recurring_cost')} với {_ph(e, 'largest_recurring_cost_amount')} đồng, nên rà soát "
                "cùng các khoản khác."
            )
        else:
            field = next(k for k, v in ev[e]["output"].items() if not isinstance(v, (dict, list)))
            todo.append(f"Hành động khác cần xem: {_ph(e, field)}.")

    todo.append(TERMS["cau_ket_luan_trong_ban_nhap"]["luu_y_tu_van"])
    heads = b["sections"]
    if len(heads) == 2:  # no heading of its own for the advice
        why += advice
    # Every other heading holds the advice: the loan, its fallback, or why not to borrow.
    bodies = {heads[0]: why, heads[-1]: todo, MAIN_PLAN: main, LENDING_SECTIONS[2]: cost}
    return "\n\n".join(f"## {title}\n" + " ".join(bodies.get(title, advice)) for title in heads)


# Changes whenever the template's wording does, as PROMPT_VERSION does for system.md.
TEMPLATE_VERSION = (
    "template@"
    + hashlib.sha256(
        (
            inspect.getsource(template_text)
            + repr((SOURCE_WORDS, COLLATERAL_WORDS, TERMS["cau_ket_luan_trong_ban_nhap"]))
        ).encode()
    ).hexdigest()[:12]
)


# --- The same template in English, sentence for sentence. ---

SOURCE_WORDS_EN = TERMS_EN["nguon_tra_no_trong_ban_nhap"]
SENTENCES_EN = TERMS_EN["cau_ket_luan_trong_ban_nhap"]
COLLATERAL_WORDS_EN = {
    "cung": "collateral such as property, machinery or savings deposits",
    "hang_ton": "inventory or other assets as collateral",
    "dat_nong_nghiep": "farmland or a farm-produce warehouse as collateral",
    "tuy_chon": "collateral",
}


def template_text_en(b: dict[str, Any]) -> str:
    ev, cash, d = b["evidence"], b["cash"], b["decision"]
    c02, c03, c04 = cash["C02"], cash["C03"], cash["C04"]
    why: list[str] = [
        f"The forecast puts the lowest balance at {_ph(c02, 'lowest')} VND in week {_ph(c02, 'lowest_week')}."
    ]
    if ev[c02]["output"]["factual_deficit"] > 0:
        why.append(f"This means an actual shortfall of {_ph(c02, 'factual_deficit')} VND.")
    if ev[c04]["output"]["need"] > 0:
        why.append(f"With a cash buffer of {_ph(c03)} VND added, the funding need is {_ph(c04, 'need')} VND.")
    else:
        why.append(
            f"The balance stays above the cash buffer of {_ph(c03)} VND, so your business needs no extra funding yet."
        )
    main: list[str] = []
    advice: list[str] = []
    cost: list[str] = []
    todo: list[str] = []
    lead = b["plan"]["action_evidence"]

    rule = d["rule"]
    if rule == "D02":
        dv = d["evidence"]
        advice.append(
            f"We advise against borrowing for now: net cash flow is {_ph(dv, 'first_block_net')} VND from week "
            f"{_ph(dv, 'first_block_from_week')} to week {_ph(dv, 'first_block_to_week')} and stays negative at "
            f"{_ph(dv, 'second_block_net')} VND from week {_ph(dv, 'second_block_from_week')} to week "
            f"{_ph(dv, 'second_block_to_week')}, with no proven source of repayment, so a loan could prolong the "
            "shortfall; operations need attention and a fresh review."
        )
    elif rule == "D03":
        advice.append(SENTENCES_EN["chua_du_dieu_kien"])
        advice += [
            f"{p['product']} is not yet eligible under {', '.join(p['failed_rules'])}." for p in b["ineligible"][:3]
        ]
    elif rule == "D04":
        advice.append(SENTENCES_EN["khong_nguon_tra_no"])
    elif rule == "D07":
        advice.append(SENTENCES_EN["chua_du_nguon_tin_dung"])
    elif rule in ("D05", "D06"):
        offer = b["chosen_offer"]
        p01, p02, p04 = (offer["evidence"][k] for k in ("P01", "P02", "P04"))
        advice.append(
            f"The proposed option is {offer['product']} for {_ph(p01, 'amount')} VND, used over "
            f"{_ph(p02, 'days_of_use')} days."
        )
        if rule == "D06":
            advice.append(SENTENCES_EN["chi_phu_mot_phan"])
        cost.append(f"The estimated cost of funds is {_ph(p04)} VND.")
        source = ev[p02]["output"]["repayment_source"]
        named = f" {_ph(p02, 'repayment_source.id')}" if "id" in source else ""
        cost.append(
            f"The repayment source is {SOURCE_WORDS_EN.get(source['kind'], 'expected income')}{named}, due on "
            f"{_ph(p02, 'repayment_source.date')}."
        )
        late = "if this source comes in late, your business must find other money to meet the due date"
        risks = [f"{late} and the cost of the loan rises"]
        if "khong_chung_tu_tra_no" in offer["risk_flags"]:
            risks.append("the repayment source is only a forecast, with no document confirming it")
        if "can_tsbd" in offer["risk_flags"]:
            risks.append(f"the loan requires {COLLATERAL_WORDS_EN[offer['collateral']]}")
        if "tre_han_chi" in offer["risk_flags"]:
            risks.append("the funds arrive after the payment date")
        if "lai_suat_minh_hoa" in offer["risk_flags"]:
            risks.append("the interest rate shown is illustrative and the actual rate may differ")
        cost.append(f"Risks to consider: {'; '.join(risks)}.")

    if lead and advice and d["product"]:
        advice.insert(0, SENTENCES_EN["khoan_vay_du_phong"])

    alt = b["vpbank_alternative"]
    if alt:
        v01 = alt["evidence"]
        if alt["eligible"] and "blocking_rules" not in alt:
            out = ev[v01]["output"]
            compare = (
                f"which costs {_ph(v01, 'cost_gap')} VND more than the proposed option"
                if out["tier"] == out["chosen_tier"] and out["cost_gap"] > 0
                else "but it does not match the proposed option on timing or on the amount covered"
            )
            advice.append(
                f"If you prefer a VPBank product, {alt['product']} can provide {_ph(v01, 'amount')} VND at a cost "
                f"of {_ph(v01, 'cost')} VND, {compare}."
            )
        else:
            advice.append(
                f"The closest VPBank product is {alt['product']}, which cannot be used yet (eligible: "
                f"{_ph(v01, 'eligible')}) because it does not meet {', '.join(alt['blocking_rules'])}; once these "
                "conditions are met, your business can consider it again."
            )

    def after(e: str) -> str:
        if ev[e]["output"]["need_after"] > 0:
            return f"the funding need falls to {_ph(e, 'need_after')} VND"
        if d["product"]:
            return (
                "your business no longer needs to borrow; the loan proposed above is only the fallback while the "
                "other side has not agreed"
            )
        return "your business is no longer short of funds"

    for a in b["actions"]:
        e = a["evidence"]
        if e == lead:
            agreed = (
                f"The supplier has agreed to extend invoice {_ph(e, 'document')} to {_ph(e, 'to_date')}"
                if a["rule"] == "N01"
                else f"The buyer has agreed to pay invoice {_ph(e, 'document')} early, on {_ph(e, 'to_date')}, "
                f"for a discount of {_ph(e, 'cost')} VND"
            )
            main.append(f"{agreed}, so your business can pay on time without borrowing.")
            todo.insert(0, SENTENCES_EN["ghi_nhan_thoa_thuan"])
        elif a["rule"] == "N01":
            todo.append(
                f"Cheaper than borrowing: if the supplier agrees to extend invoice {_ph(e, 'document')} to "
                f"{_ph(e, 'to_date')}, {after(e)}."
            )
        elif a["rule"] == "N02":
            todo.append(
                f"If the buyer agrees to pay invoice {_ph(e, 'document')} early, on {_ph(e, 'to_date')}, for a "
                f"discount of {_ph(e, 'cost')} VND, {after(e)}."
            )
        elif a["rule"] == "N03":
            todo.append(
                f"Each month your spending exceeds gross profit by {_ph(e, 'monthly_gap')} VND. Narrow this from "
                "both sides: raise the gross margin, for example by reviewing selling prices and the cost of goods, "
                f"and cut operating costs. The largest recurring expense is {_ph(e, 'largest_recurring_cost')} at "
                f"{_ph(e, 'largest_recurring_cost_amount')} VND, so review it along with the others."
            )
        else:
            field = next(k for k, v in ev[e]["output"].items() if not isinstance(v, (dict, list)))
            todo.append(f"Another action to look at: {_ph(e, field)}.")

    todo.append(SENTENCES_EN["luu_y_tu_van"])
    heads = b["sections"]
    if len(heads) == 2:
        why += advice
    bodies = {
        heads[0]: why,
        heads[-1]: todo,
        heading(MAIN_PLAN, "en"): main,
        heading(LENDING_SECTIONS[2], "en"): cost,
    }
    return "\n\n".join(f"## {title}\n" + " ".join(bodies.get(title, advice)) for title in heads)


TEMPLATE_VERSION_EN = (
    "template-en@"
    + hashlib.sha256(
        (inspect.getsource(template_text_en) + repr((SOURCE_WORDS_EN, COLLATERAL_WORDS_EN, SENTENCES_EN))).encode()
    ).hexdigest()[:12]
)
