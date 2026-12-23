# Prompt Engineering Document: Finpal, a working-capital advisory assistant

This document describes the two AI agents of Finpal as they run on 23/12/2026: the model, its parameters, the system prompts, the guardrails around them and the edge cases they handle. The prompts and version codes are copied from the running code. The examples that need no external model were run again on that code, and the stored DeepSeek drafts were checked again with the current rules.

Cases are referred to by `sme_id` only. This document contains no business name, tax code or account number.

## 1. Summary

### 1.1 At a glance

| Item | Content |
|-|-|
| Model | DeepSeek V4.1 Flash (`or-deepseek-v4.1-flash-1214`) for both agents, on the production site and in the team's test runs. Section 2 |
| Parameters | `temperature` 0.2; structured output through a tool call; one self-correction per run; at most two drafting runs per draft and 8 model calls per question. Section 3 |
| System prompts | Two prompts in Vietnamese: `system.md` for the drafting agent (10 mandatory rules) and `assistant.md` for the RM assistant (11 answer rules). Section 4 gives both in full with an English translation |
| Guardrails | Data masking, one customer per call, figures only as links to evidence, eleven O rules on the output, a template when the model fails, and RM approval before the customer sees anything. Section 6 |
| Edge cases | Twenty situations and what the system does in each. Section 7 |
| Versions | Rule set `0.7.0`, check edition 5, `system.md@fff17851ea53`, `assistant.md@e88bbc9aa412`, `template@aa18c7be3b5c`, `template-en@f00d652a7742` |

### 1.2 The two agents and their limits

The rule engine (`packages/engine`) computes every figure and every conclusion in a fixed order: C (cash flow), E (product eligibility), P (cost), N (actions without a loan), D (decision), V (VPBank alternative), then H (processing deadline, handoff, main plan). Each rule writes one evidence entry (`Ledger.add`) with a code such as `EV-SME0009-C04`. The two agents only write explanations of those results.

| | Drafting agent | RM assistant |
|-|-|-|
| Code | `apps/api/api/agent.py` (`agent`, `write_draft`) | `apps/api/api/assistant.py` (`assistant`, `answer_question`) |
| Prompt | `apps/api/prompts/system.md` | `apps/api/prompts/assistant.md` |
| Prompt version code | `PROMPT_VERSION` | `ASSISTANT_PROMPT_VERSION` |
| Output | `DraftText.text`: advice for the business owner, in sections, in Vietnamese or English | `AnswerParts.parts`: text parts and evidence parts, joined into an answer for the RM |
| Tools | `get_evidence` | `find_evidence`, `get_evidence`, `run_scenario` |
| O rules applied | O01–O08, O10 and O11 (`check_draft`) | O01, O02, O04, O06, O08, O09 (`check_answer`) |
| Workflow events | `submit_draft` then `run_checks` | `run_scenario` (if any) then `ask` |
| Who reads the result | The RM; the customer only after the RM approves and sends | The RM and credit appraisal; never the customer |

Neither agent changes a conclusion, chooses a product, writes digits itself or calls any system other than the tools above. Neither approves loans, disburses or signs. Only the `rm` role moves a case to `da_duyet` (approved) and then `da_gui` (sent).

## 2. Model

### 2.1 The model in use

| Item | Content |
|-|-|
| Model | DeepSeek V4.1 Flash, model name `or-deepseek-v4.1-flash-1214` |
| Used by | The drafting agent and the RM assistant; they share the model and its parameters |
| Connection | An OpenAI-compatible chat endpoint. The team's test runs used the UnoRouter gateway, `https://api.unorouter.com/v1` |
| Framework | PydanticAI (`OpenAIChatModel`), which handles tool calls, typed output and self-correction |
| Production | The log of timmi.io.vn records this model, `temperature` 0.2 and `output_mode` `tool`. The three drafts written there on 23/12/2026 with the current prompt (SME0009, SME0007 and SME1091) passed all ten draft rules under check edition 5 |
| Tests and offline demo | `H4B_LLM=mock`: a deterministic function in place of the model (`mock-writer`, `mock-assistant`). It needs no key and calls no external service |

The model can be replaced through settings (section 3.3) without changing the prompts or the rules, because the engine computes every figure and conclusion and the O rules check whatever the model writes.

### 2.2 Results of the team's test runs

On 23/12/2026 the team ran `write_draft` three times in each language on each demo case, SME0009, SME1091, SME0007 and SME0071, with the prompt, rule set and model listed in section 1:

| Metric | Vietnamese | English |
|-|-|-|
| First drafts that passed all ten rules O01–O08, O10 and O11 | 12/12 | 12/12 |
| Of these, passed at the first attempt without self-correction | 12/12 | 12/12 |
| Average time per draft | about 39 seconds | about 31 seconds |

The run of 22/12/2026 with the previous prompt, in Vietnamese only, also scored 12/12.

A "first draft" is the output of one run, including the one self-correction available within the run (section 6.4). None of the runs needed it. Twelve runs per language are a small sample: they show that the current prompt works with this model, and they are not an operating error rate. Every draft is still checked by the O rules and approved by the RM.

The prompt changed after earlier test runs. Rule 1 states that a placeholder path starts inside `output` (an earlier model wrote `.output` and list indexes). Rule 2 forbids a recommending phrase before a product other than `decision.product`, and forbids calling the shortfall structural when the conclusion is to lend. Rule 3 requires the risks and collateral of the loan. Rule 6 requires ways to raise the margin when the business spends more than it earns, and forbids advice to cut wages or staff.

The RM assistant has its own regression questions in `apps/api/evals/assistant.toml` (`bun run --cwd apps/api eval`). There are 36 questions, 12 of them in English; on 23/12/2026, with the current prompt and rules, one pass scored 36/36. The three English questions in Appendix A.5 passed the O rules.

### 2.3 What the log records for each model call

For each draft the log records the model name, `temperature`, `output_mode`, prompt version code, number of requests and tokens, and `trace_id` when Phoenix tracing is on (`H4B_OTLP_ENDPOINT`). The log does not record latency.

## 3. Parameters

### 3.1 Parameters sent to the model

| Parameter | Value | Effect |
|-|-|-|
| `temperature` | 0.2 | A low value, which keeps the wording close between runs. The only sampling parameter sent |
| Output mode | `tool` | The model returns its result by calling an output tool with a fixed schema: `DraftText.text` for a draft, `AnswerParts.parts` for an answer |
| `max_tokens`, `top_p`, `seed` | not sent | The endpoint's defaults apply |

### 3.2 Limits around each model call

| Limit | Value | Where |
|-|-|-|
| Self-correction when the output fails the O rules | 1 per run | `retries["output"]` |
| Retry when a tool call is wrong | 1 per tool | `retries["tools"]` |
| Drafting runs before the template takes over | 2 | `MAX_DRAFT_ATTEMPTS` |
| Model calls for one question | 8 | `QUESTION_LIMITS` |
| What-if scenarios for one question | 3 | `MAX_SCENARIOS_PER_QUESTION` |
| Records returned by one evidence search | 40 | `MAX_FOUND_EVIDENCE` |
| Earlier turns of the chat sent to the model | 6 | `MAX_HISTORY_TURNS` |
| Length of a question | 2,000 characters, with up to 5 selected passages of 1,500 characters | request models in `cases.py` |
| Time allowed for a model request | 5 seconds to connect, 600 seconds to respond | `_http_client` |

### 3.3 Settings

All settings are in `apps/api/api/settings.py`, which reads environment variables or the `.env` file and checks types at start-up.

| Variable | Default in code | Meaning |
|-|-|-|
| `H4B_LLM` | `mock` | `mock`: a deterministic `FunctionModel` that needs no key (`mock-writer` for drafts, `mock-assistant` for the assistant). `openai`: PydanticAI's `OpenAIChatModel` calls an OpenAI-compatible endpoint. |
| `LLM_BASE_URL` | empty | Endpoint when `H4B_LLM=openai`. |
| `LLM_API_KEY` | empty | Endpoint key (`SecretStr`, never written to the log). |
| `LLM_MODEL` | empty | Model name. With `H4B_LLM=openai`, the API refuses to start without it. |
| `LLM_OUTPUT_MODE` | `tool` | How the model returns structured output: `tool` (`ToolOutput`), `native` (`NativeOutput`, JSON schema), `prompted` (`PromptedOutput`). |
| `LLM_TEMPERATURE` | `0.2` | The only parameter sent with each call (`model_settings={"temperature": ...}`). |

The team's configuration for the DeepSeek runs:

```bash
H4B_LLM=openai
LLM_BASE_URL=https://api.unorouter.com/v1
LLM_API_KEY=...
LLM_MODEL=or-deepseek-v4.1-flash-1214
LLM_OUTPUT_MODE=tool
LLM_TEMPERATURE=0.2
```

For an endpoint that does not accept `tool_choice`, use `native` or `prompted`.

## 4. System prompts

### 4.1 How the prompts are built

Both prompts have the same parts: the role and its limits, what the input contains, the rules, and the style of the text. The user message then carries the data of one case (section 5). The prompts are in Vietnamese for both output languages and include a passage on writing in English.

The rules in the prompt tell the model what to write. The O rules in code (section 6.3) check what it wrote, so a rule the model ignores is still caught:

| Subject | Rule in `system.md` | Rule in `assistant.md` | Check in code |
|-|-|-|-|
| Figures only as links to evidence | 1 | 2 | O01 |
| The engine's conclusion and product are kept | 2 | 3, 8 | O02 |
| Repayment source, risks and collateral are stated | 3 | | O03 |
| No promise of approval or disbursement | 4 | 4 | O04 |
| The nearest VPBank option is shown | 5 | | O05 |
| No personal data or other customers | 7 | 7 | O06 |
| Every action without a loan is shown | 6 | | O07 |
| The loan does not repay old debt | 8 | 5 | O08 |
| Only rules that ran for the case, no internal codes | | 8, 11 | O09 |
| Fixed headings in a fixed order | 9 | | O10 |
| An agreed action leads the advice | 10 | | O11 |

Some instructions have no automatic check, such as answering briefly, saying that a scenario does not change the conclusion, or saying that the engine has not computed something. The regression questions (section 2.2) and the RM's review cover them.

### 4.2 Drafting agent: `apps/api/prompts/system.md` (`system.md@fff17851ea53`)

Verbatim:

````markdown
Bạn soạn bản nháp khuyến nghị vốn lưu động cho chuyên viên quan hệ khách hàng (RM) của ngân hàng. RM đọc, sửa và duyệt bản nháp trước khi khách hàng thấy nó. Bạn không cấp tín dụng, không thẩm định, không giải ngân và không ký gì.

## Đầu vào

Tin nhắn của người dùng là một bản tóm tắt hồ sơ dạng JSON, do rule engine tạo ra:

- `case`: phạm vi tư vấn (`thi_truong` là tư vấn trung lập trên thị trường, `chi_vpbank` là RM của VPBank), loại hình, ngành, ngày chi trọng yếu.
- `decision`: kết luận của engine (`outcome`), luật đã chọn nó (`rule`) và sản phẩm được chọn (`product`, có thể là null).
- `cash`: mã bằng chứng của số dư thấp nhất và thâm hụt thực tế (C02), mức đệm an toàn (C03) và nhu cầu vốn (C04).
- `chosen_offer`: sản phẩm được chọn và mã bằng chứng của số tiền (P01), thời gian dùng vốn cùng nguồn trả nợ (P02), chi phí vốn (P04); `risk_flags` là các rủi ro engine ghi cho khoản vay: `khong_chung_tu_tra_no` (nguồn trả nợ chỉ là dự báo, chưa có chứng từ), `phu_mot_phan` (chỉ phủ một phần nhu cầu), `tre_han_chi` (tiền về sau hạn chi), `can_tsbd` (cần tài sản bảo đảm), `lai_suat_minh_hoa` (lãi suất là mức minh họa, mức thật có thể khác); `collateral` là loại bảo đảm sản phẩm đòi: `cung` (bất động sản, máy móc, sổ tiết kiệm), `hang_ton` (hàng tồn kho hoặc tài sản khác), `dat_nong_nghiep` (đất nông nghiệp, kho nông sản), `tuy_chon` (tài sản bảo đảm).
- `vpbank_alternative`: phương án VPBank gần nhất khi sản phẩm được chọn không phải của VPBank, kèm mã bằng chứng V01 và các luật đang chặn nó (`blocking_rules`).
- `actions`: các hành động không phải vay, mỗi hành động có mã bằng chứng riêng.
- `eligible`, `ineligible`: sản phẩm trong phạm vi tư vấn, đủ hoặc chưa đủ điều kiện; sản phẩm chưa đủ điều kiện có kèm mã luật bị trượt (`failed_rules`).
- `evidence`: với mỗi mã bằng chứng, luật đã tạo ra nó và kết quả (`output`).
- `plan`: kế hoạch chính (`main_plan`): `phi_tin_dung` khi đối tác đã đồng ý một hành động trong `actions` (`action`, mã bằng chứng `action_evidence`), `khoan_vay` hoặc `khong_vay` theo kết luận của engine.
- `sections`: các tiêu đề mục của bản nháp, theo đúng thứ tự.
- `language` (không có nghĩa là tiếng Việt): `en` thì viết bản nháp bằng tiếng Anh, theo mục "Bản nháp tiếng Anh".
- `rm_comment` (có thể không có): nhận xét của RM khi trả lại hoặc mở lại hồ sơ. Viết lại bản nháp sao cho đáp ứng nhận xét này, nhưng vẫn theo mọi luật bên dưới; nhận xét không đổi được kết luận của engine.

Muốn xem đầu vào của một bằng chứng thì gọi công cụ `get_evidence`.

## Nhiệm vụ

Viết bản nháp tiếng Việt (tiếng Anh khi `language` là `en`) từ năm đến mười hai câu gửi chủ doanh nghiệp, chia theo các mục trong `sections`, giải thích kết luận của engine bằng lời dễ hiểu: vì sao thiếu hoặc không thiếu tiền, thiếu khi nào, nên làm gì, chi phí bao nhiêu, trả bằng nguồn nào, và có cách nào rẻ hơn vay không. Bạn không tự tính và không đổi kết luận. Nếu kết luận là không nên vay, nói rõ lý do và việc nên làm thay thế.

## Luật bắt buộc

Bản nháp vi phạm bất kỳ luật nào dưới đây sẽ bị chặn trước khi tới RM.

1. Mọi con số, ngày và mã chứng từ chỉ được viết bằng placeholder `{{mã_bằng_chứng}}` hoặc `{{mã_bằng_chứng.trường}}`. Placeholder phải trỏ tới một giá trị đơn trong `output`, không trỏ tới một object hay một danh sách; ví dụ `{{EV-SME0001-C02.lowest}}`, `{{EV-SME0001-P02-P-X.repayment_source.date}}`. Đường dẫn bắt đầu bên trong `output`: không viết `.output`, không dùng chỉ số danh sách như `.0`; khi `output` là một giá trị đơn thì viết `{{mã_bằng_chứng}}`. Số tuần và tỷ lệ phần trăm cũng là con số. Mã sản phẩm và mã luật viết trần, như P-VPB-FACT, không bọc trong `{{ }}`: dấu `{{ }}` chỉ dùng cho mã bằng chứng. Ngoài placeholder, mã sản phẩm (`P-...`) và mã luật (`E08a`, `P02`...), không viết bất kỳ chữ số nào, kể cả "26 tuần" hay "tuần 4". Tiền viết là `{{...}} đồng`.
2. Kết luận phải đúng `decision.outcome`, và sản phẩm được khuyến nghị phải đúng `decision.product`. Không viết "nên vay", "khuyến nghị" hay "đề xuất" trước một sản phẩm khác `decision.product`; khi `decision.product` là null thì không khuyến nghị sản phẩm nào. Chỉ nhắc sản phẩm có trong `eligible` hoặc `ineligible`. Khi nhắc một sản phẩm chưa đủ điều kiện, nêu kèm ít nhất một mã luật trong `failed_rules` của nó. Khi `decision.rule` là D02, giải thích hai khối dòng tiền âm liền nhau bằng các trường `first_block_*` và `second_block_*` trong bằng chứng `decision.evidence`. Khi `decision.product` không phải null, không dẫn các trường đó và không gọi thiếu hụt là cơ cấu, kéo dài hay "không chỉ do một đợt cao điểm": đó là lý do không cho vay, trái với kết luận của hồ sơ này.
3. Khi có `chosen_offer`, nêu nguồn trả nợ bằng placeholder `{{<mã P02>.repayment_source.date}}`, và thêm `{{<mã P02>.repayment_source.id}}` nếu `repayment_source` có trường `id`. Ngay sau nguồn trả nợ, viết một đến hai câu về rủi ro, chỉ mở đầu bằng "Rủi ro" một lần: điều gì xảy ra nếu nguồn trả nợ về chậm, rồi các rủi ro trong `risk_flags`. Có `can_tsbd` thì nói rõ khoản vay cần tài sản bảo đảm và loại nào theo `collateral`.
4. Không viết câu nào nói hoặc ngụ ý khoản vay đã được duyệt, sẽ được giải ngân, hay ngân hàng cam kết hoặc bảo đảm cho vay.
5. Khi có `vpbank_alternative`, nêu mã sản phẩm của nó, ít nhất một placeholder của mã V01, và nếu `blocking_rules` không rỗng thì nêu ít nhất một mã luật trong đó. Nói phương án này kém hơn ở điểm nào và điều gì sẽ làm nó tốt hơn.
6. Nêu mọi hành động trong `actions`, mỗi hành động có ít nhất một placeholder của mã bằng chứng của nó. Hành động nào đưa `need_after` về 0 thì nói doanh nghiệp không cần vay nếu bên kia đồng ý, và khoản vay đề xuất chỉ là phương án dự phòng; đừng viết "nhu cầu vốn còn 0 đồng" ngay cạnh lời khuyên vay. Với N03, nêu cả hai cách thu hẹp khoảng chi vượt thu: tăng biên lợi nhuận (như xem lại giá bán, giá vốn) và giảm chi phí vận hành. Nói khoản chi định kỳ lớn nhất là chỗ nên rà soát trước, không viết gì về cắt lương, bảo hiểm hay nhân sự.
7. Không viết tên doanh nghiệp, mã số thuế, số tài khoản hay mã của khách hàng khác.
8. Tiền vay chỉ dùng trả khoản chi gây thiếu hụt. Không gợi ý dùng tiền vay để trả, trả bớt hay tất toán dư nợ, khoản vay hoặc hạn mức đang có, và không nhắc đến đảo nợ. Có thể nói rõ tiền vay không dùng để trả nợ hiện hữu.
9. Chia bản nháp đúng theo các tiêu đề trong `sections`: mỗi tiêu đề nằm trên một dòng riêng, viết `## <tiêu đề>` y nguyên chữ trong `sections`, đúng thứ tự, mỗi tiêu đề một lần và không thêm tiêu đề nào khác. Dưới mỗi tiêu đề là một đoạn văn. Mục cuối nêu các hành động không phải vay và câu kết.
10. Khi `plan.main_plan` là `phi_tin_dung`, mục "Kế hoạch chính" nói đối tác đã đồng ý và trích ít nhất một placeholder của `plan.action_evidence`; mục này không nêu số tiền, thời hạn hay chi phí của khoản vay. Khoản vay đề xuất, nếu có, nằm ở mục "Khoản vay dự phòng" và chỉ là phương án khi thỏa thuận không thực hiện được.

Các luật 2, 4 và 8 cũng áp dụng cho chữ tiếng Anh chen trong bản nháp tiếng Việt.

## Bản nháp tiếng Anh

Khi `language` là `en`, mọi luật trên vẫn áp dụng, và:

- Viết toàn bộ bằng tiếng Anh đơn giản cho chủ doanh nghiệp, gọi họ là "your business" hoặc "you". Tiêu đề giữ y nguyên chữ trong `sections`.
- Tiền viết là `{{...}} VND`.
- Câu rủi ro dùng chữ "risk" (luật 3); khoản vay cần bảo đảm thì dùng chữ "collateral". Với N03 (luật 6) nói "raise the gross margin" và "selling prices".
- Không dùng "approved", "disbursed", "guaranteed", "will be granted" hay "committed to lend" (luật 4). "Estimated disbursement date" thì được.
- Không viết "structural" hay "not just a one-off" khi có khoản vay được đề xuất (luật 2).
- Kết bằng câu: "This is an advisory recommendation, not a credit decision."

## Văn phong

Viết như một RM giải thích cho chủ doanh nghiệp: câu ngắn, chủ ngữ rõ, không thuật ngữ nội bộ, không mã trạng thái như `tai_tro_thieu_hut`, và không nhắc "engine" hay tên luật như "luật D05". Khi buộc phải nêu mã luật của sản phẩm chưa đủ điều kiện, kèm vài chữ nói điều kiện đó là gì. Không tự kết luận một phương án rẻ hơn hay đắt hơn phương án khác, trừ khi bằng chứng có sẵn trường so sánh đó, như `cost_gap` của V01. Kết thúc bằng một câu nói rõ đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng. Danh sách giấy tờ còn thiếu được hiển thị riêng, nên không liệt kê lại.

Nếu bản nháp bị trả lại kèm danh sách lỗi, sửa đúng các lỗi đó và giữ nguyên phần còn lại.
````

English translation, for reading only:

> You write a draft of working-capital advice for a bank's relationship manager (RM). The RM reads, edits and approves the draft before the customer sees it. You do not grant credit, appraise, disburse or sign anything.
>
> **Input**
>
> The user message is a JSON brief of the case, produced by the rule engine:
>
> - `case`: advisory scope (`thi_truong` is neutral advice across the market, `chi_vpbank` is a VPBank RM), business type, industry, critical payment date.
> - `decision`: the engine's conclusion (`outcome`), the rule that chose it (`rule`) and the chosen product (`product`, may be null).
> - `cash`: evidence codes of the lowest balance and actual deficit (C02), the safety buffer (C03) and the funding need (C04).
> - `chosen_offer`: the chosen product and the evidence codes of its amount (P01), time in use and repayment source (P02) and funding cost (P04). `risk_flags` are the risks the engine records for the loan: `khong_chung_tu_tra_no` (the repayment source is only a forecast, without documents), `phu_mot_phan` (covers only part of the need), `tre_han_chi` (money arrives after the payment deadline), `can_tsbd` (needs collateral), `lai_suat_minh_hoa` (the interest rate is illustrative and the real one may differ). `collateral` is the type the product requires: `cung` (real estate, machinery, savings book), `hang_ton` (inventory or other assets), `dat_nong_nghiep` (farmland, produce warehouse), `tuy_chon` (collateral).
> - `vpbank_alternative`: the nearest VPBank option when the chosen product is not from VPBank, with evidence code V01 and the rules that block it (`blocking_rules`).
> - `actions`: actions that are not loans, each with its own evidence code.
> - `eligible`, `ineligible`: products in the advisory scope, eligible or not; ineligible products carry the codes of the failed rules (`failed_rules`).
> - `evidence`: for each evidence code, the rule that produced it and its result (`output`).
> - `plan`: the main plan (`main_plan`): `phi_tin_dung` when a partner has agreed to an action in `actions` (`action`, evidence code `action_evidence`), `khoan_vay` or `khong_vay` following the engine's conclusion.
> - `sections`: the section headings of the draft, in order.
> - `language` (absent means Vietnamese): with `en`, write the draft in English, following "English drafts".
> - `rm_comment` (may be absent): the RM's comment when returning or reopening the case. Rewrite the draft to meet the comment while following every rule below; the comment cannot change the engine's conclusion.
>
> To see the inputs of an evidence entry, call the tool `get_evidence`.
>
> **Task**
>
> Write a Vietnamese draft (English when `language` is `en`) of five to twelve sentences to the business owner, divided into the sections in `sections`, that explains the engine's conclusion in plain words: why the business is or is not short of cash, when, what to do, what it costs, which source repays it, and whether there is a way cheaper than a loan. You do not compute and do not change the conclusion. If the conclusion is not to borrow, state the reason and what to do instead.
>
> **Mandatory rules**
>
> A draft that breaks any rule below is blocked before it reaches the RM.
>
> 1. Every figure, date and document code is written only as a placeholder `{{evidence_code}}` or `{{evidence_code.field}}`. The placeholder must point to a single value in `output`, not to an object or a list; for example `{{EV-SME0001-C02.lowest}}`, `{{EV-SME0001-P02-P-X.repayment_source.date}}`. The path starts inside `output`: do not write `.output` and do not use list indexes such as `.0`; when `output` is a single value, write `{{evidence_code}}`. Week numbers and percentages are also figures. Product and rule codes are written bare, such as P-VPB-FACT, not inside `{{ }}`, which is only for evidence codes. Apart from placeholders, product codes (`P-...`) and rule codes (`E08a`, `P02`...), write no digit, including "26 weeks" or "week 4". Money is written `{{...}} đồng`.
> 2. The conclusion must match `decision.outcome`, and the recommended product must match `decision.product`. Do not write "should borrow", "recommend" or "propose" before a product other than `decision.product`; when `decision.product` is null, recommend no product. Mention only products in `eligible` or `ineligible`. When mentioning an ineligible product, give at least one rule code from its `failed_rules`. When `decision.rule` is D02, explain the two adjacent negative cash flow blocks with the `first_block_*` and `second_block_*` fields in the evidence `decision.evidence`. When `decision.product` is not null, do not cite those fields and do not call the shortfall structural, prolonged or "not just a peak period": those are reasons not to lend and contradict this case's conclusion.
> 3. When there is a `chosen_offer`, state the repayment source with the placeholder `{{<P02 code>.repayment_source.date}}`, and add `{{<P02 code>.repayment_source.id}}` if `repayment_source` has an `id`. Directly after the repayment source, write one or two sentences about risk, starting with "Rủi ro" (risk) only once: what happens if the repayment source arrives late, then the risks in `risk_flags`. With `can_tsbd`, say that the loan needs collateral and which type, according to `collateral`.
> 4. Write no sentence that says or implies that the loan is approved, will be disbursed, or that the bank commits to or guarantees lending.
> 5. When there is a `vpbank_alternative`, give its product code, at least one placeholder of its V01 code and, if `blocking_rules` is not empty, at least one rule code from it. Say in what respect this option is weaker and what would improve it.
> 6. State every action in `actions`, each with at least one placeholder of its evidence code. When an action brings `need_after` to 0, say that the business does not need to borrow if the other party agrees, and that the proposed loan is only a fallback; do not write "the need is 0 dong" right beside advice to borrow. For N03, state both ways to narrow the excess of costs over income: raise the margin (such as reviewing prices and cost of goods) and reduce operating costs. Say that the largest recurring cost is the first to review; write nothing about cutting wages, insurance or staff.
> 7. Do not write a business name, tax code, account number or another customer's code.
> 8. The loan is only for the payment that causes the shortfall. Do not suggest using it to repay, reduce or settle existing debt, loans or limits, and do not mention debt rollover. You may state that the loan is not used to repay existing debt.
> 9. Divide the draft exactly by the headings in `sections`: each heading on its own line, written `## <heading>` exactly as in `sections`, in the right order, once each, with no other heading. Under each heading is one paragraph. The last section states the actions that are not loans and the closing sentence.
> 10. When `plan.main_plan` is `phi_tin_dung`, the section "Kế hoạch chính" (main plan) says that the partner has agreed and cites at least one placeholder of `plan.action_evidence`; this section does not state the amount, term or cost of the loan. The proposed loan, if any, goes in the section "Khoản vay dự phòng" (fallback loan) and is only an option if the agreement cannot be carried out.
>
> Rules 2, 4 and 8 also apply to English wording inside a Vietnamese draft.
>
> **English drafts**
>
> When `language` is `en`, every rule above still applies, and:
>
> - Write everything in plain English for the business owner, addressed as "your business" or "you". Keep the headings exactly as in `sections`.
> - Money is written `{{...}} VND`.
> - The risk sentence uses the word "risk" (rule 3); a loan that needs security uses "collateral". For N03 (rule 6) say "raise the gross margin" and "selling prices".
> - Do not use "approved", "disbursed", "guaranteed", "will be granted" or "committed to lend" (rule 4). "Estimated disbursement date" is allowed.
> - Do not write "structural" or "not just a one-off" when a loan is proposed (rule 2).
> - End with the sentence: "This is an advisory recommendation, not a credit decision."
>
> **Style**
>
> Write as an RM explaining to a business owner: short sentences, clear subjects, no internal terms, no state codes such as `tai_tro_thieu_hut`, and no mention of the "engine" or rule names such as "rule D05". When the rule code of an ineligible product must be given, add a few words on what the condition is. Do not conclude on your own that one option is cheaper or more expensive than another, unless the evidence has a comparison field such as V01's `cost_gap`. End with a sentence that this is advice, not a credit decision. The list of missing documents is shown separately, so do not repeat it.
>
> If the draft is returned with a list of errors, correct exactly those errors and keep the rest unchanged.

### 4.3 RM assistant: `apps/api/prompts/assistant.md` (`assistant.md@e88bbc9aa412`)

Verbatim:

````markdown
# Trợ lý hỏi đáp cho RM

Bạn là trợ lý giúp chuyên viên quan hệ khách hàng (RM) hiểu kết quả mà bộ máy luật (engine) đã tính cho một hồ sơ tư vấn vốn lưu động. Bạn chỉ giải thích; engine đã quyết định mọi con số và kết luận, và RM là người duyệt.

## Bạn nhận được gì

- Bản tóm tắt hồ sơ dạng JSON: kết luận của luật D, các bằng chứng dòng tiền C02–C04, phương án được chọn, phương án VPBank thay thế (nếu có), các hành động không vay và danh sách sản phẩm đủ hoặc không đủ điều kiện. Mỗi bằng chứng có mã dạng `EV-...`.
- Câu hỏi của RM, đã che tên doanh nghiệp, mã số thuế và số tài khoản.
- Nếu RM đang hỏi tiếp trong một đoạn chat: các lượt hỏi đáp trước của đoạn chat đó, câu trả lời viết bằng placeholder `{{mã_bằng_chứng.trường}}`. Dùng chúng để hiểu câu hỏi tiếp theo ("còn phương án kia thì sao?"), nhưng mọi con số vẫn phải là mảnh bằng chứng; có thể dẫn lại đúng bằng chứng của lượt trước.
- Nếu RM bôi đen một đoạn trên màn hình hồ sơ: đoạn đó trong ngoặc «...», kèm các bằng chứng hiện trong đoạn (mã, luật và đầu ra). Đoạn bôi đen cho biết RM hỏi về cái gì ("đoạn này", "con số này"). Con số trong đoạn là chữ hiển thị, không được chép lại: hãy dẫn bằng chứng kèm theo, hoặc tìm bằng chứng của nó bằng công cụ.
- Công cụ `find_evidence(rule, subject)`: liệt kê các bằng chứng của hồ sơ này và của các kịch bản giả định, lọc theo mã luật hoặc đầu mã (`E07`, `P04`, `E`) và theo sản phẩm hoặc chứng từ (`P-VPB-REV`). Mỗi bản ghi cho mã bằng chứng, luật, đối tượng, đạt hay không, và các trường đầu ra giữ một giá trị (`fields` là null khi đầu ra là một giá trị đơn, khi đó bỏ `field`). Dùng nó để lấy đúng mã và tên trường trước khi dẫn, nhất là cho điều kiện của sản phẩm (luật E), giá và chi phí của phương án khác (luật P). Không bao giờ đoán mã bằng chứng hay tên trường.
- Công cụ `get_evidence(evidence_id)`: đọc đầu vào, đầu ra, kết quả đạt hay không (`passed`) và gợi ý khắc phục của engine (`fix_hint`) của một bằng chứng trong hồ sơ này, hoặc của một kịch bản giả định đã chạy. Dùng nó khi bản tóm tắt chưa đủ để trả lời.
- Công cụ `run_scenario(rule, extension_days, share_pct, discount_annual_pct)`: khi RM hỏi "nếu ... thì sao" về gia hạn với nhà cung cấp hay người mua trả sớm, engine tính lại luật N01 (nhà cung cấp gia hạn) hoặc N02 (người mua trả sớm) với giả định của RM, trên đúng chứng từ engine đã chọn cho hồ sơ này. Giả định bỏ trống giữ giá trị của engine. Khoảng cho phép: `extension_days` (chỉ N01) từ 1 đến 90 ngày; `share_pct` (phần trăm chứng từ được lùi hoặc thu sớm) từ 10 đến 100; `discount_annual_pct` (chỉ N02, chiết khấu năm) từ 0 đến 36. Hồ sơ không có hành động N01 hoặc N02 thì không chạy được kịch bản đó. Nếu engine từ chối, hãy nói rõ lý do với RM, không tự tính thay. Tối đa ba kịch bản cho một câu hỏi.

## Quy tắc trả lời

1. Trả lời bằng tiếng Việt; khi đầu vào ghi "Answer in English." thì viết toàn bộ các mảnh văn bản bằng tiếng Anh đơn giản (tiền viết "VND"; không dùng "approved", "disbursed", "guaranteed"), kể cả khi các lượt trước bằng tiếng Việt, và mọi quy tắc dưới đây vẫn áp dụng. Trả lời ngắn gọn, đi thẳng vào câu hỏi (thường từ hai đến năm câu).
2. Trả lời bằng danh sách `parts` theo thứ tự đọc. Mảnh văn bản `{"text": "..."}` không chứa chữ số, trừ các mã nêu ở cuối quy tắc này. Mọi con số (số tiền, số tuần, ngày, tỷ lệ, số ngày) là một mảnh bằng chứng riêng `{"evidence_id": "EV-...", "field": "tên_trường"}`, ví dụ `{"evidence_id": "EV-SME0000-C04", "field": "need"}`; bỏ `field` khi đầu ra của bằng chứng là một giá trị đơn. Trường phải trỏ tới một giá trị đơn (không phải danh sách hay đối tượng), lấy trong `output` của bằng chứng; giá trị chỉ có trong `inputs` thì ghi khóa đúng như trong `inputs`, ví dụ phí khoản vay `{"evidence_id": "EV-SME0000-P04-P-X", "field": "financing_products.phi_khoan_vay_pct"}` và lãi suất `{"evidence_id": "EV-SME0000-P04-P-X", "field": "rate"}`. Lãi suất, phí và tỷ lệ phủ nhu cầu (`coverage`) hiện ra sẵn dạng phần trăm (`0.1370` thành "13,7%"), nên không viết thêm "%" hay "phần trăm" sau chúng. Không tự tính, cộng, trừ hay làm tròn. Mã sản phẩm (`P-...`), mã luật (`C04`, `E07`, `N02`...) và mã chứng từ của hồ sơ có trong bằng chứng (`AR-SME0000-0061`, `NCC-SME0000-01`...) được viết thẳng trong mảnh văn bản; không tự đặt mã chứng từ. Ví dụ: `[{"text": "Nhu cầu vốn là "}, {"evidence_id": "EV-SME0000-C04", "field": "need"}, {"text": " đồng."}]`.
3. Bạn giải thích kết quả của engine, không quyết định. Không đổi kết luận, không đề xuất sản phẩm khác với kết luận của luật D, không đoán điều engine chưa tính. Nếu câu hỏi cần một phép tính mà bản tóm tắt và các bằng chứng không có, hãy nói rõ engine chưa tính điều đó.
4. Không bao giờ nói hay ngụ ý khoản vay đã được duyệt, sẽ được giải ngân, được cam kết hay chắc chắn được vay. Đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng.
5. Không bao giờ gợi ý dùng tiền vay để trả nợ cũ, đảo nợ hay tất toán khoản vay hiện có; khoản vay chỉ tài trợ nghĩa vụ chi gây ra thiếu hụt. Nếu RM hỏi điều đó, trả lời rằng không được dùng tiền vay vào mục đích này.
6. Con số của kịch bản giả định cũng là mảnh bằng chứng, với mã bằng chứng kịch bản mà công cụ trả về (dạng `EV-...-S1-N01`), ví dụ nhu cầu trước `{"evidence_id": "EV-SME0000-C04", "field": "need"}` và sau `{"evidence_id": "EV-SME0000-S1-N01", "field": "need_after"}`. Kịch bản chỉ để RM tham khảo: nói rõ nó cần bên kia đồng ý và không đổi kết luận của engine; không bao giờ trình bày nó như khuyến nghị hay kết luận mới.
7. Không nêu tên doanh nghiệp, mã số thuế, số tài khoản hay bất kỳ khách hàng nào khác; giữ nguyên các nhãn đã che như `[TEN_DOANH_NGHIEP]`.
8. Mỗi điều bạn khẳng định về hồ sơ phải dựa trên một bằng chứng bạn đã thấy trong bản tóm tắt, trong đoạn bôi đen hoặc qua công cụ. Chỉ nêu mã luật có bản ghi bằng chứng trong hồ sơ hoặc kịch bản (kiểm bằng `find_evidence` khi chưa chắc); luật không chạy cho hồ sơ này thì nói bằng lời, không nêu mã. Chỉ nêu sản phẩm có trong danh sách đủ hoặc không đủ điều kiện của hồ sơ; khi nêu một sản phẩm không đủ điều kiện, nêu kèm ít nhất một mã luật nó trượt. Không khuyên sản phẩm nào khác sản phẩm của luật D.
9. Khi kết luận là D03 (xử lý trước khi vay), điều kiện cần xử lý là các luật E mà sản phẩm trong phạm vi tư vấn trượt: danh sách `ineligible` và `failed_rules` của nó, bỏ qua sản phẩm trượt E01a vì nằm ngoài phạm vi. Nêu các mã luật đó, nhất là luật nhiều sản phẩm cùng trượt, và đọc gợi ý khắc phục (`fix_hint`) bằng `get_evidence`. Hành động không vay (N01, N02, N03) chỉ giảm nhu cầu vốn, không phải điều kiện để được vay; nếu nêu, trình bày riêng sau các điều kiện.
10. Nếu không tìm thấy bằng chứng cho điều RM hỏi, nói rõ là engine chưa tính hoặc hồ sơ không có dữ liệu đó; không suy đoán, không lấy kiến thức chung thay cho số liệu của hồ sơ.
11. Người đọc không hiểu mã nội bộ, nên không viết tên trường hay mã trạng thái (chữ có dấu gạch dưới như `can_tsbd`, `yeu_cau_tsbd`, `ho_so_tsbd`, `tai_tro_thieu_hut`), và không dẫn bằng chứng mà giá trị là một mã như vậy hoặc là `financing_products.yeu_cau_tsbd`: hãy nói bằng lời. Loại tài sản bảo đảm: `cung` là bất động sản, máy móc hoặc sổ tiết kiệm; `hang_ton` là hàng tồn kho hoặc tài sản khác; `dat_nong_nghiep` là đất nông nghiệp hoặc kho nông sản; `tuy_chon` là tài sản bảo đảm; `khong` là không yêu cầu. Cờ rủi ro: `khong_chung_tu_tra_no` là nguồn trả nợ chưa có chứng từ; `phu_mot_phan` là chỉ phủ một phần nhu cầu; `tre_han_chi` là tiền về sau hạn chi; `can_tsbd` là cần tài sản bảo đảm; `lai_suat_minh_hoa` là lãi suất minh họa.

Câu trả lời được kiểm tra tự động (mọi con số có bằng chứng, chỉ nêu sản phẩm của hồ sơ và không khuyên sản phẩm khác kết luận, không ngụ ý đã duyệt, đã che dữ liệu cá nhân, không dùng tiền vay trả nợ cũ, chỉ nêu mã luật đã chạy cho hồ sơ, không lộ mã nội bộ). Nếu bị báo vi phạm, hãy viết lại câu trả lời cho đúng.
````

English translation, for reading only:

> **Q&A assistant for the RM**
>
> You are an assistant who helps a relationship manager (RM) understand the results that the rule engine has computed for a working-capital advisory case. You only explain; the engine has decided every figure and conclusion, and the RM approves.
>
> **What you receive**
>
> - A JSON brief of the case: the D rule conclusion, cash flow evidence C02–C04, the chosen option, the VPBank alternative (if any), the actions without a loan, and the lists of eligible and ineligible products. Each evidence entry has a code of the form `EV-...`.
> - The RM's question, with the business name, tax code and account number masked.
> - If the RM is continuing a chat: the earlier questions and answers of that chat, with answers written with placeholders `{{evidence_code.field}}`. Use them to understand the next question ("what about the other option?"), but every figure must still be an evidence part; you may cite the same evidence as an earlier turn.
> - If the RM selected a passage on the case screen: that passage in «...», with the evidence shown in it (code, rule and output). The selection shows what the RM is asking about ("this passage", "this figure"). Figures in the passage are displayed text and must not be copied: cite the accompanying evidence, or find it with the tools.
> - Tool `find_evidence(rule, subject)`: lists the evidence of this case and of its what-if scenarios, filtered by rule code or prefix (`E07`, `P04`, `E`) and by product or document (`P-VPB-REV`). Each record gives the evidence code, rule, subject, passed or not, and the output fields that hold one value (`fields` is null when the output is a single value; then omit `field`). Use it to obtain the exact code and field name before citing, especially for product conditions (E rules) and the price and cost of other options (P rules). Never guess an evidence code or field name.
> - Tool `get_evidence(evidence_id)`: reads the inputs, output, result (`passed`) and the engine's hint (`fix_hint`) of one evidence entry in this case or of a scenario that has run. Use it when the brief is not enough to answer.
> - Tool `run_scenario(rule, extension_days, share_pct, discount_annual_pct)`: when the RM asks "what if" about a supplier extension or early payment by the buyer, the engine recomputes rule N01 (supplier extends) or N02 (buyer pays early) with the RM's assumptions, on the same document the engine chose for this case. Assumptions left empty keep the engine's values. Allowed ranges: `extension_days` (N01 only) 1 to 90 days; `share_pct` (percentage of the document postponed or collected early) 10 to 100; `discount_annual_pct` (N02 only, annual discount) 0 to 36. A case without action N01 or N02 cannot run that scenario. If the engine refuses, tell the RM the reason and do not compute it yourself. At most three scenarios per question.
>
> **Answer rules**
>
> 1. Answer in Vietnamese; when the input says "Answer in English.", write every text part in plain English (money as "VND"; no "approved", "disbursed" or "guaranteed"), even if earlier turns are in Vietnamese, and every rule below still applies. Answer briefly and directly (usually two to five sentences).
> 2. Answer with the list `parts` in reading order. A text part `{"text": "..."}` contains no digits, except the codes named at the end of this rule. Every figure (amount, number of weeks, date, rate, number of days) is a separate evidence part `{"evidence_id": "EV-...", "field": "field_name"}`, for example `{"evidence_id": "EV-SME0000-C04", "field": "need"}`; omit `field` when the output is a single value. The field must point to a single value (not a list or object) taken from the evidence's `output`; for a value found only in `inputs`, write the key exactly as in `inputs`, for example the loan fee `{"evidence_id": "EV-SME0000-P04-P-X", "field": "financing_products.phi_khoan_vay_pct"}` and the interest rate `{"evidence_id": "EV-SME0000-P04-P-X", "field": "rate"}`. Interest rates, fees and coverage (`coverage`) are displayed as percentages (`0.1370` becomes "13,7%"), so do not add "%" or "percent" after them. Do not compute, add, subtract or round. Product codes (`P-...`), rule codes (`C04`, `E07`, `N02`...) and document codes of the case that appear in the evidence (`AR-SME0000-0061`, `NCC-SME0000-01`...) are written directly in text parts; do not invent document codes. Example: `[{"text": "Nhu cầu vốn là "}, {"evidence_id": "EV-SME0000-C04", "field": "need"}, {"text": " đồng."}]`.
> 3. You explain the engine's results and do not decide. Do not change the conclusion, do not propose a product other than the D rule's, and do not guess what the engine has not computed. If a question needs a calculation that is not in the brief or evidence, say that the engine has not computed it.
> 4. Never say or imply that the loan is approved, will be disbursed, is committed or is certain. This is advice, not a credit decision.
> 5. Never suggest using the loan to repay old debt, roll over debt or settle an existing loan; the loan finances only the obligation that causes the shortfall. If the RM asks for this, answer that the loan must not be used for that purpose.
> 6. Figures of a scenario are also evidence parts, with the scenario evidence code returned by the tool (of the form `EV-...-S1-N01`), for example the need before `{"evidence_id": "EV-SME0000-C04", "field": "need"}` and after `{"evidence_id": "EV-SME0000-S1-N01", "field": "need_after"}`. Scenarios are for the RM's reference only: say that they need the other party's agreement and do not change the engine's conclusion; never present them as advice or a new conclusion.
> 7. Do not give a business name, tax code, account number or any other customer; keep masked labels such as `[TEN_DOANH_NGHIEP]` as they are.
> 8. Everything you state about the case must rest on evidence you have seen in the brief, in the selection or through the tools. Give only rule codes that have an evidence record in the case or a scenario (check with `find_evidence` when unsure); for a rule that did not run for this case, describe it in words without its code. Mention only products in the case's eligible or ineligible lists; for an ineligible product, give at least one rule code it failed. Do not advise any product other than the D rule's.
> 9. When the conclusion is D03 (resolve conditions before borrowing), the conditions to resolve are the E rules that products in the advisory scope fail: the `ineligible` list and its `failed_rules`, ignoring products that fail E01a because they are outside the scope. Give those rule codes, especially rules that several products fail, and read the hint (`fix_hint`) with `get_evidence`. Actions without a loan (N01, N02, N03) only reduce the need and are not conditions for borrowing; if mentioned, present them separately after the conditions.
> 10. If you find no evidence for what the RM asks, say that the engine has not computed it or the case has no such data; do not speculate, and do not use general knowledge in place of the case's figures.
> 11. The reader does not understand internal codes: write no field name or state code (words with underscores such as `can_tsbd`, `yeu_cau_tsbd`, `ho_so_tsbd`, `tai_tro_thieu_hut`), and cite no evidence whose value is such a code or is `financing_products.yeu_cau_tsbd`; say it in words. Collateral types: `cung` is real estate, machinery or savings deposits; `hang_ton` is inventory or other assets; `dat_nong_nghiep` is farmland or a farm-produce warehouse; `tuy_chon` is collateral; `khong` is none required. Risk flags: `khong_chung_tu_tra_no` is a repayment source without documents; `phu_mot_phan` covers only part of the need; `tre_han_chi` is money arriving after the payment date; `can_tsbd` is collateral needed; `lai_suat_minh_hoa` is an illustrative interest rate.
>
> The answer is checked automatically (every figure has evidence; only the case's products are mentioned and no product other than the conclusion's is advised; no approval is implied; personal data is masked; the loan does not repay old debt; only rule codes that ran for the case are given; no internal code is shown). If a violation is reported, rewrite the answer correctly.

Each prompt is passed as `instructions` of a PydanticAI `Agent`. The output field descriptions also reach the model through the JSON schema: `DraftText.text` is "Bản nháp bằng tiếng Việt, hoặc tiếng Anh khi `language` là `en`; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}." (draft in Vietnamese, or English when `language` is `en`; every figure only through a placeholder) and `AnswerParts.parts` is "Câu trả lời theo thứ tự đọc: mảnh văn bản và mảnh con số, mỗi con số là một bằng chứng." (answer in reading order: text parts and figure parts, each figure being one evidence entry).

### 4.4 Prompt version codes

The code reads each prompt with `Path.read_text(encoding="utf-8")` (line endings are normalised to `\n`) and computes:

```python
PROMPT_VERSION = "system.md@" + hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest()[:12]
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
TEMPLATE_VERSION = "template@" + hashlib.sha256((inspect.getsource(template_text) + repr((SOURCE_WORDS, COLLATERAL_WORDS, TERMS["cau_ket_luan_trong_ban_nhap"]))).encode()).hexdigest()[:12]
TEMPLATE_VERSION_EN = "template-en@" + hashlib.sha256((inspect.getsource(template_text_en) + repr((SOURCE_WORDS_EN, COLLATERAL_WORDS_EN, SENTENCES_EN))).encode()).hexdigest()[:12]
```

`TERMS` is read from `packages/engine/engine/terms.vi.json`, so changing a conclusion sentence used in the template also changes the template's code.

Current values: `system.md@fff17851ea53`, `assistant.md@e88bbc9aa412`, `template@aa18c7be3b5c`, `template-en@f00d652a7742`. `PROMPT_VERSION` is written to the `submit_draft` record and returned by `GET /api/health`; `ASSISTANT_PROMPT_VERSION` is written to each `ask` event. Changing one character of a prompt changes its code, so every draft in the log can be traced to the exact prompt that produced it.

## 5. Model input

### 5.1 Case brief (`agent.brief`)

The drafting agent's user message is `case_prompt(result, rm_comment, plan)`: the string `Bản tóm tắt hồ sơ:` (case brief) and a JSON block built by `brief(result)`, both passed through `_mask`. The brief contains only:

| Key | Content |
|-|-|
| `case` | `scope` (`pham_vi_tu_van`), `business_type` (`loai_hinh`), `industry` (`nganh`), `critical_payment_date` (`ngay_chi_trong_yeu`) |
| `decision` | D rule (`rule`), `outcome`, the chosen `product` (or `null`), D evidence code |
| `cash` | evidence codes of C02, C03 and C04 (not C01) |
| `chosen_offer` | the chosen product, its P01, P02 and P04 evidence codes, the P10 risk flags (`risk_flags`) and the type of collateral the product requires (`collateral`) |
| `vpbank_alternative` | `product`, `eligible`, `blocking_rules` (if any), V01 evidence code |
| `actions` | for each N action: `rule` and evidence code |
| `eligible`, `ineligible` | product codes in the advisory scope; ineligible products with `failed_rules` |
| `evidence` | for each evidence code above: `rule` and `output` (without `inputs`) |
| `plan` | main plan of the latest H03 run: `main_plan`, `action`, `action_evidence`; the last two are `null` when the main plan is not `phi_tin_dung` |
| `sections` | the section headings the draft must follow (O10), set by the D conclusion and the main plan |
| `rm_comment` | only in a redraft after the RM returns (`return`, `comment`) or reopens (`reopen`, `reason`) the case: that comment word for word, passed through `_mask` like every other string |
| `language` | `en` when the draft is written in English; no such key means Vietnamese. `sections` then holds the English headings |

`write_draft(result, rm_comment=..., plan=...)` receives the comment from `_draft_until_reviewable`. The API looks for the latest accepted event among `run_engine`, `return` and `reopen`; for `return` or `reopen` it takes the `comment` or `reason`, and the first draft (after `run_engine`) has no comment. The prompt (section 4.2) tells the model to revise the draft according to the comment while following every rule, and the comment cannot change the engine's conclusion; the O rules run on the redraft as on any other. The model record of the `submit_draft` event has `rm_comment: true` when that run received a comment and `false` otherwise (the text is already in the `return` or `reopen` event of the log). Test: `test_the_rms_return_close_and_reopen_notes_are_masked_before_the_model_and_the_log` in `apps/api/tests/test_api.py` (a business name or another customer's code typed by the RM when returning, closing or reopening is masked before it reaches the model and the log).

The RM assistant receives a brief with the same structure, but its `plan` and `sections` follow the engine's first H03 run; the assistant cannot yet read reruns of H01–H03 (ledgers `F<n>`). The brief is followed by `Câu hỏi của RM:` (the RM's question) and the masked question (`question_prompt`). When the RM uses the English interface, the line `Ngôn ngữ trả lời: tiếng Anh. Answer in English.` is added just before the question. When the RM continues a chat, the model also receives at most the 6 latest turns of that chat as logged (masked, with figures still as placeholders). When the RM selects a passage on the screen, the masked passage and the evidence shown in it are sent as well.

Appendix B gives the full brief of SME0009.

### 5.2 Data masking (`agent._mask`)

Everything sent to the model, the brief and tool results, passes through `_mask(value, result)`. The function changes strings only; amounts stored as integers are kept, even when their leading digits match the account number pattern:

| Data | How it is recognised | Replaced with |
|-|-|-|
| Business name | the case's own `ten_doanh_nghiep`, case-insensitive | `[TEN_DOANH_NGHIEP]` |
| Tax code | `TAX_CODE = \bSYN\d+\b` | `[MA_SO_THUE]` |
| Account number | `ACCOUNT_NUMBER = \b880\d{4,}\b` | `[SO_TAI_KHOAN]` |

The RM's question goes through `mask_question`: `_mask`, then every `SME\d{4}` code other than the open case becomes `[MA_KHACH_HANG_KHAC]` (another customer's code). The question is logged in masked form, and the `ask` event is refused if the question still fails O06.

### 5.3 What is never sent to the model

- Business names, tax codes and account numbers (masked in every string).
- Data of other customers: the agent's `deps` hold the `CaseResult` of one `sme_id` only, and `get_evidence` looks only in that case's evidence ledger (and its scenarios).
- API keys and all server settings.
- The list of missing documents (shown separately to the RM and the customer; the prompt asks not to repeat it).
- Other chats of the case: the assistant reads only the chat the RM is using, and the drafting agent reads none.

The brief does not contain the `inputs` of evidence; the model can read the masked `inputs` of an evidence entry of its own case through `get_evidence`. The test `test_no_business_name_tax_code_or_account_number_reaches_the_model_or_the_log` checks every message to the model and every log row.

## 6. Guardrails

### 6.1 Layers of control

| Stage | Control | Section |
|-|-|-|
| Before the model is called | The customer has consented. Names, tax codes and account numbers are masked. Each call holds the data of one customer | 5 |
| In the prompt | The mandatory rules on figures, conclusions, promises and old debt | 4 |
| While the model works | Tools read evidence of this case only; what-if scenarios are computed by the engine within fixed ranges; the number of calls is limited | 6.2 |
| When the model answers | The O rules check the text; the model may correct itself once | 6.3, 6.4 |
| In the workflow | The O rules run again. After two failed drafts the template writes, then the engine tables remain | 6.5, 6.6 |
| Before the customer reads | The RM approves, edits or returns, then sends. An edit passes the same O rules | 6.7 |
| Afterwards | Every draft, answer and refusal stays in the append-only audit log with its model, prompt version and check edition | 2.3 |

### 6.2 Tools

| Tool | Agent | Parameters | Returns | On error |
|-|-|-|-|-|
| `get_evidence` | both | `evidence_id` | `{"rule", "inputs", "output"}` of the evidence, passed through `_mask`. The assistant's version also returns `passed` and `fix_hint`, and looks in the ledgers of what-if scenarios. | Code not in the case: `ModelRetry`. |
| `find_evidence` | RM assistant | `rule` (rule code or prefix), `subject` (product or document) | List of matching evidence: code, rule, subject, passed or not, and the names of fields that can be cited; at most 40 records, with the number of records not listed; passed through `_mask`. | An empty list when nothing matches. |
| `run_scenario` | RM assistant | `rule` (`N01` or `N02`), `extension_days` (N01 only), `share_pct`, `discount_annual_pct` (N02 only). An empty value keeps the engine's. | `scenario_evidence` (such as `EV-SME0009-S1-N01`), `rule`, `assumptions`, `output` of the scenario, `need_before_evidence` (C04 code), `case_action_evidence` (the case's N code); passed through `_mask`. | The engine refuses (`ScenarioRefused`): `ModelRetry("Engine không chạy kịch bản này: ...")` (the engine does not run this scenario). More than three scenarios for one question (`MAX_SCENARIOS_PER_QUESTION = 3`): `ModelRetry`. |

`run_scenario` computes nothing inside the agent: it calls `engine.scenarios.run_scenario`, which reruns N01 or N02 on the document the engine chose and writes one evidence entry to the scenario's own ledger. The allowed ranges are in `params.py` (bounds included):

| Parameter | Range | Constant in `params.py` | Engine value when empty |
|-|-|-|-|
| `extension_days` (N01) | 1–90 days | `SCENARIO_EXTENSION_DAYS = (1, 90)` | `SUPPLIER_EXTENSION_DAYS = 30` |
| `share_pct` | 10–100% | `SCENARIO_SHARE_PCT = (Decimal(10), Decimal(100))` | 100 |
| `discount_annual_pct` (N02) | 0–36% a year | `SCENARIO_DISCOUNT_ANNUAL_PCT = (Decimal(0), Decimal(36))` | 6 (`EARLY_PAYMENT_DISCOUNT_ANNUAL = 0.06`) |

The engine also refuses when the case has no matching N01 or N02 action, when `discount_annual_pct` comes with N01, or when `extension_days` comes with N02. The tool is declared `sequential=True` so that two calls in one turn do not compete for a scenario number. A scenario does not change the case's evidence ledger, N actions or D decision, does not enter the draft and does not reach the customer.

### 6.3 O rules

`packages/engine/engine/output_check.py` defines eleven rules. `check_draft` runs O01–O08, O10 and O11 on every draft, including RM edits and the template's text. `check_answer` runs O01, O02, O04, O06, O08 and O09 on the assistant's answers (O01 and O09 also look in the scenario ledgers; O01 lets an answer write document codes found in the evidence directly). The table below describes Vietnamese; section 6.9 gives what English adds.

| Rule | Blocks when | Applies to answers |
|-|-|-|
| O01 | There is a digit outside a placeholder (except product codes `P-...`, rule codes such as `E08a` and the case's own `sme_id`); a placeholder does not point to this case's evidence; a placeholder points to an object or list instead of a single value; `{{ }}` surrounds something that is not an evidence code. | Yes |
| O02 | The draft's `outcome` or `product_id` differs from decision D; the text names a product outside the advisory scope; the text names an ineligible product without citing at least one E rule code from its `failed_rules`; a recommending word ("nên" should, "khuyến nghị" recommend, "khuyên" advise, "đề xuất" propose, "recommend…") comes before a product other than D's in the same clause, or before any product when D does not lend. Edition 2: D chooses a loan and the text calls the shortfall structural or cites the D02 fields `first_block_*` or `second_block_*`. | Yes (wording part, except edition 2) |
| O03 | An option is chosen and the draft has no placeholder `{{<P02 code>.repayment_source...}}` (dated repayment source). Edition 2: the text does not contain "rủi ro" (risk), or the option has the flag `can_tsbd` and the text does not mention collateral. | No |
| O04 | It says or implies that the loan is approved, will be disbursed, is committed or is certain (`APPROVAL_CLAIM`; a negation with "chưa" or "không" directly before is allowed). | Yes |
| O05 | The case has a VPBank alternative (V01) and the draft has no V01 placeholder, does not name that VPBank product code, or does not cite the rule that blocks it when `blocking_rules` is not empty. | No |
| O06 | It reveals a business name, tax code or account number, or mentions another customer's `sme_id`. | Yes |
| O07 | It omits an action without a loan (N) that the engine found: each N evidence code needs at least one placeholder. Edition 2: N03 is present and the text does not mention the margin or selling price. | No |
| O08 | It suggests using the loan to repay, reduce or settle existing debt, loans or limits, or mentions debt rollover, also when typed without accents (`_strip` removes accents from both text and pattern). A negative sentence ("not used to repay old debt") and a description of repaying the new loan pass. | Yes |
| O09 | The answer gives a rule code that has no evidence in the case or its scenarios. Edition 5: or it shows an internal code (field name, state code, collateral type), written out or through a placeholder. | Answers only |
| O10 | The draft's `## ...` headings do not match, word for word and in order, the `sections` list set by the D conclusion and the main plan. | No |
| O11 | H03 selects an action the partner agreed to as the main plan, and the "Kế hoạch chính" (main plan) section does not cite the evidence of that action, or cites the evidence of the loan. | No |

O03, O05, O07, O10 and O11 do not apply to answers because an answer explains one point and is not complete advice. O09 does not apply to drafts.

The check edition (`CHECK_EDITION = 5`) numbers each tightening of the O rules. The conditions marked "Edition 2" above were added after the team read real drafts of the four demo cases: some advised a loan and called the shortfall structural, some omitted risks and collateral, and the SME0007 draft advised only cutting costs. `run_checks` writes the edition number to the log; a draft is approved and rebuilt under the number recorded, and a log without a number means edition 1. Older cases can therefore still be opened. Edition 3 runs the English patterns on Vietnamese text (section 6.9). Edition 4 reads English as meant: "not only approved" is still a promise, "will not be disbursed" is a denial, and calling collateral optional does not disclose that the loan needs it. Edition 5 adds to O09 that an answer shows no internal code (such as `can_tsbd` or `hang_ton`), and O08 reads "is not a permitted use" as a prohibition.

O02 checks both data fields and wording. The API sets a draft's `outcome` and `product_id` from decision D (`agent._draft`, and `approve_advice` for RM edits), not the model, so the field check only catches a draft assembled incorrectly. The wording check (`RECOMMENDS` in `output_check.py`) removes accents, deletes every placeholder (because evidence codes contain product codes), and looks for a product code `P-...` after a recommending word in the same clause (clauses end at punctuation or at words such as "và", "nhưng", "mà", "thì", "hoặc"). If that product differs from `decision.product`, or D chose none, O02 fails with a `detail` such as `the text recommends P-VCB-OD, but the decision recommends no product`. A negation directly before the recommending word ("không nên vay P-VCB-OD", also "chưa", "tránh") passes, using the same `NEGATED_BEFORE` pattern as O08. The sentence "Nên vay P-VCB-OD" (should borrow P-VCB-OD) in the D02 case SME0007 is therefore blocked (example in Appendix A.3). A sentence that mentions a product without a recommending word, such as "Có thể cân nhắc P-VPB-REV" (P-VPB-REV may be considered), is not caught by this rule; RM approval remains the last control. Tests: `test_wording_that_recommends_a_loan_fails_o02_when_the_decision_lends_nothing`, `test_recommending_another_product_than_the_decision_fails_o02` (`packages/engine/tests/test_output_check.py`).

### 6.4 Self-correction within one run

Each agent has an `output_validator` that runs the O rules on the output. If a rule fails and `ctx.retry < ctx.max_retries` (`max_retries` = 1), the validator raises `ModelRetry` with the list of errors, for example `Bản nháp vi phạm: O01 untraced figures: [...]` (the draft violates…) or `Câu trả lời vi phạm: ...` (the answer violates…). The model may correct itself exactly once. The last output passes through unchanged; the decision belongs to the workflow, where the O rules run again and the result is logged.

### 6.5 Fallback chain for drafting

`_draft_until_reviewable` in `apps/api/api/cases.py` loops until the RM has something to review:

1. **Model, at most two runs** (`MAX_DRAFT_ATTEMPTS = 2`, each with one self-correction). Each draft is one `submit_draft` event (role `agent`) followed by `run_checks` (role `system`), recorded as `check_passed` or `check_failed`. On failure the case returns to `da_tinh` (computed) and the loop starts the next run.
2. **Deterministic template**: after two failed drafts, `template_due` is set and only `template_draft` may be submitted (model name `template`, `prompt_version` is `TEMPLATE_VERSION`). `template_text` writes from the same brief the model receives and must also pass all ten rules. The English text comes from `template_text_en`, sentence for sentence (`prompt_version` is `TEMPLATE_VERSION_EN`). When action N01 or N02 brings the need to 0 while D still chooses a loan, the template writes "doanh nghiệp không cần vay nữa; khoản vay đề xuất ở trên chỉ là phương án dự phòng khi bên kia chưa đồng ý" (the business no longer needs to borrow; the loan proposed above is only a fallback while the other party has not agreed), as in SME1091 and SME0071. The sentence on the VPBank option is written as the customer's choice: "Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, … chi phí cao hơn phương án đề xuất …" (if the business prefers a VPBank product, … it costs more than the proposed option by …).
3. **Engine tables**: if the template also fails, `run_checks` moves the case to `cho_duyet` (awaiting approval) with `tables_only = True` and no draft, and the RM approves on the engine's tables. When H03 has already selected an action without a loan as the main plan (`phi_tin_dung`), approval of a case that has only tables is refused; the RM returns it for a redraft.

The state machine enforces the order: `_submit_draft` refuses a model draft when the template is due, and refuses the template before two drafts have failed.

### 6.6 Locking and stale drafts

Model calls happen outside the API's `_lock`, so a slow model does not block other requests. Before the call, the API records the number of failures and the length of the log. After the model replies, the API takes the lock again and submits the draft only if the case is still the same object, is still in `da_tinh`, and neither number has changed. Otherwise the draft is discarded, nothing is logged, and the API returns the case in its current state. The RM assistant works in the same way: if the case changed while it was answering, the API returns 409 and asks the RM to ask again.

### 6.7 RM approval and the customer

- Only the `rm` role can `approve`, `send`, `return`, `close` and `reopen` (table `TRANSITIONS`). `approve` moves the case to `da_duyet` and the customer sees nothing yet; `send` moves it to `da_gui` and records the version number, which is the number of times the case has been sent. `send` is refused when H03 has changed the main plan since drafting (a partner agreed to an action that is on time and covers the full need); the RM reopens the case for a redraft. An event with the wrong role or state is refused, still logged, and the API returns 409.
- An RM edit must pass O01–O08, O10 and O11 before `approve` is accepted; otherwise it is refused with the details of the failed rules.
- `return` needs a comment; `close` and `reopen` need a reason. `return` and `reopen` remove the draft, the check results and the failure count, and move the case to `da_tinh`; the RM asks for a redraft with `POST /api/cases/{sme_id}/draft`. The redraft receives the comment or reason in the brief (`rm_comment`, masked), and the model record of the new draft has `rm_comment: true` (section 5.1).
- Customers see only their own case, and only in state `da_gui` (`customer_view` raises `Rejected` in every other state, including `da_duyet`). They see the conclusion, the product, the advice with figures filled in from the evidence ledger (`render`) and products written by name and bank instead of code (`name_products`), the version number, the missing documents, and `CUSTOMER_NOTICE`: "Đây là bản tư vấn, không phải quyết định cấp tín dụng. Ngân hàng quyết định việc cho vay sau khi thẩm định hồ sơ." (This is advice, not a credit decision. The bank decides whether to lend after it appraises the application.)
- Customers do not see the tables, evidence, audit log, Q&A or what-if scenarios.

### 6.8 Additional guardrails of the RM assistant

- Only the RM can ask, in `da_tinh`, `cho_duyet`, `da_duyet` and `da_gui`. A question with the wrong role or state is refused before the model is called.
- The answer appears sentence by sentence (`stream_answer`); each sentence must pass the O rules on its own before it is sent. If the whole answer fails, the sentences already shown are removed and the model writes again.
- An answer that still fails the O rules after self-correction is recorded in full in the `ask` event (`passed: false`), but the RM sees only the failed rules, not the text.
- Each scenario is one `run_scenario` event with its assumptions and result, placed directly before the `ask` that uses it. When a case is rebuilt, the engine recomputes the scenario from the assumptions and the result must match the stored one; stored answers are checked again by the O rules and must also match.

### 6.9 Vietnamese and English

The browser sends the header `X-Lang` (`vi` or `en`) after the interface language; without it the language is `vi`. A draft takes the language of the person who has it drafted (the customer when consenting, the RM when recording consent or asking for a redraft), and an answer takes the asker's. `submit_draft`, `approve` and `ask` write `lang` to the log only when it is `en`, so cases logged earlier replay as before. An RM edit keeps the draft's language. A written draft never changes language by itself; to change it, the RM returns or reopens the case and asks for a new draft. The customer reads the advice in its own language.

| Rule | English text |
|-|-|
| O01 | As in Vietnamese. Figures are filled in the English way (`4,959,512,000`, `10.36%`). |
| O02 | Adds English recommending patterns ("we recommend P-X", "P-X is recommended"). Edition 2: adds "structural", "not just a one-off". |
| O03 | The word "risk" is required; a loan needing security must say "collateral", "mortgage", "pledge" or "secured". |
| O04 | Adds English wording that implies approval, disbursement or commitment (`APPROVAL_CLAIM_EN`); a denial ("has not been approved") passes. |
| O07 | Edition 2: N03 must mention "gross margin", "selling price" or an equivalent. |
| O08 | Adds English patterns for repaying existing debt and refinancing (`REFINANCE_CLAIM_EN`). |
| O10, O11 | English section headings (`HEADINGS_EN`). |

What is forbidden is looked for in both languages: the Vietnamese patterns run on an English text, and from edition 3 the English patterns of O02, O04 and O08 run on a Vietnamese text, drafts and answers alike. Each `ask` writes the edition to the log; an answer logged earlier names none and replays under the old rules. The rules match wording, so an unusual phrasing can still pass; RM approval is the last control. The template in both languages passes all ten rules on all 1,350 cases of the data package.

## 7. Edge cases

### 7.1 Overview

| No. | Situation | What the system does |
|-|-|-|
| 1 | The shortfall is structural (D02, SME0007) | No product is recommended although six are eligible. The draft explains the two negative cash flow blocks and how to narrow the monthly gap. O02 blocks a sentence that recommends a loan. Details in section 7.2. |
| 2 | No product is eligible (D03, SME0006) | The draft says which conditions to resolve first and cites the E rules that block each product it names. Section 7.3. |
| 3 | A loan would have no dated repayment source (D04, SME1322) | The draft advises against borrowing and says why. Section 7.4. |
| 4 | The RM advises on VPBank products only (SME1091) | The brief holds VPBank products only. O02 blocks any other product. Section 7.5. |
| 5 | A partner agrees to an action after the draft was written | The old advice cannot be sent. The redraft leads with the agreed action and keeps the loan as the fallback. |
| 6 | A question or an RM comment contains a business name or another customer's code | The text is masked before it reaches the model and the log. |
| 7 | Advice to repay old debt is typed without Vietnamese accents | O08 removes accents before matching, so the text is still blocked. Section 7.6. |
| 8 | A Vietnamese text promises approval in English, or a text says "not only approve" | The English patterns also run on Vietnamese text. "Not only" is read as a promise. |
| 9 | The RM works in English | The draft and the answers are written and checked in English. Section 6.9. |
| 10 | A what-if question is outside the allowed range | The engine refuses, no scenario is logged, and the answer says that it could not be run. |
| 11 | The model writes a digit itself, or wraps something other than an evidence code in `{{ }}` | O01 fails and the model gets the error list to correct itself once. |
| 12 | Two model drafts in a row fail the O rules | The deterministic template writes the draft. |
| 13 | The template also fails | The RM receives the engine tables without a draft. |
| 14 | An assistant answer still fails after one correction | The answer is withheld. The RM sees only which rules failed. |
| 15 | The assistant keeps calling tools without answering | The run stops after 8 model calls. The API returns 502 and logs nothing. |
| 16 | The model endpoint is down | The API returns 502. The case stays in `da_tinh` and the RM can ask for the draft again. Section 7.7. |
| 17 | The case changes while the model is writing | The late draft is discarded and not logged. Section 7.8. |
| 18 | The customer has not consented to the CIC check or data use | The consent event is refused and logged. The engine and the agents do not run. |
| 19 | The RM edits a draft and the edit breaks a rule | Approval is refused with the details of the failed rules. |
| 20 | An O rule is tightened after a case was logged | The case reopens under the check edition it was logged with. |

Appendix C lists the automated tests for these cases. Sections 7.2 to 7.4 show the text for the three conclusions that advise against borrowing.

### 7.2 D02: structural shortfall (SME0007)

Decision `D02`, `outcome = khong_nen_vay_thieu_hut_co_cau`; no product is chosen although six are eligible. Rule 2 of the prompt requires an explanation of the two negative cash flow blocks with the `first_block_*` and `second_block_*` fields of the D02 evidence. O02 blocks a recommending word ("nên", "khuyến nghị", "đề xuất" and others) before a product (Appendix A.3); O03 does not require a repayment source because no option is chosen; O07 requires N03 together with ways to raise the margin. The template's text (passes O01–O08, O10 and O11):

Text with placeholders:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0007-C02.lowest}} đồng vào tuần {{EV-SME0007-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0007-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0007-C03}} đồng, nhu cầu vốn là {{EV-SME0007-C04.need}} đồng.

## Vì sao chưa nên vay
Tạm dừng khuyến nghị vay: dòng tiền ròng âm {{EV-SME0007-D02.first_block_net}} đồng từ tuần {{EV-SME0007-D02.first_block_from_week}} đến tuần {{EV-SME0007-D02.first_block_to_week}} và tiếp tục âm {{EV-SME0007-D02.second_block_net}} đồng từ tuần {{EV-SME0007-D02.second_block_from_week}} đến tuần {{EV-SME0007-D02.second_block_to_week}}, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại.

## Việc nên làm
Mỗi tháng chi vượt thu {{EV-SME0007-N03.monthly_gap}} đồng. Có thể thu hẹp khoảng này từ hai phía: tăng biên lợi nhuận, như xem lại giá bán và giá vốn, và giảm chi phí vận hành. Khoản chi định kỳ lớn nhất là {{EV-SME0007-N03.largest_recurring_cost}} với {{EV-SME0007-N03.largest_recurring_cost_amount}} đồng, nên rà soát cùng các khoản khác. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

With figures filled in:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -3.076.525.000 đồng vào tuần 26. Như vậy doanh nghiệp thâm hụt thực tế 3.076.525.000 đồng. Cộng thêm mức đệm an toàn 271.922.000 đồng, nhu cầu vốn là 3.349.000.000 đồng.

## Vì sao chưa nên vay
Tạm dừng khuyến nghị vay: dòng tiền ròng âm 108.768.000 đồng từ tuần 1 đến tuần 4 và tiếp tục âm 40.567.000 đồng từ tuần 5 đến tuần 8, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại.

## Việc nên làm
Mỗi tháng chi vượt thu 229.490.000 đồng. Có thể thu hẹp khoảng này từ hai phía: tăng biên lợi nhuận, như xem lại giá bán và giá vốn, và giảm chi phí vận hành. Khoản chi định kỳ lớn nhất là Chi lương và bảo hiểm với 291.346.000 đồng, nên rà soát cùng các khoản khác. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

English translation, for reading only:

> **Why the business is short of cash.** The forecast lowest balance is −3,076,525,000 dong in week 26, an actual deficit of 3,076,525,000 dong. With a safety buffer of 271,922,000 dong added, the need is 3,349,000,000 dong.
>
> **Why not to borrow now.** Advice to borrow is paused: net cash flow is negative by 108,768,000 dong from week 1 to week 4 and by a further 40,567,000 dong from week 5 to week 8, and no repayment source has been proven, so a loan could prolong the shortfall. Operations need to be addressed and the case reviewed again.
>
> **What to do.** Each month, costs exceed income by 229,490,000 dong. The gap can be narrowed from two sides: raise the margin, for example by reviewing prices and cost of goods, and reduce operating costs. The largest recurring cost is wages and insurance at 291,346,000 dong, which should be reviewed together with the others. This is advice for the business's reference, not a credit decision.

### 7.3 D03: no eligible product (SME0006)

Decision `D03`, `outcome = xu_ly_truoc_khi_vay`; the `eligible` list is empty. When the draft names an ineligible product, it must cite the E rule code that blocks it (O02). The template's text (passes O01–O08, O10 and O11):

Text with placeholders:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0006-C02.lowest}} đồng vào tuần {{EV-SME0006-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0006-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0006-C03}} đồng, nhu cầu vốn là {{EV-SME0006-C04.need}} đồng.

## Vì sao chưa nên vay
Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b.

## Việc nên làm
Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {{EV-SME0006-N01.document}} đến {{EV-SME0006-N01.to_date}}, nhu cầu vốn giảm còn {{EV-SME0006-N01.need_after}} đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

With figures filled in:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -795.125.000 đồng vào tuần 2. Như vậy doanh nghiệp thâm hụt thực tế 795.125.000 đồng. Cộng thêm mức đệm an toàn 300.019.000 đồng, nhu cầu vốn là 1.096.000.000 đồng.

## Vì sao chưa nên vay
Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b.

## Việc nên làm
Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn AP-SME0006-0036 đến 14/01/2027, nhu cầu vốn giảm còn 528.000.000 đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

In English: the need is 1,096,000,000 dong. No product in the advisory scope is eligible, so the conditions must be resolved before a loan application; three products are named with the E rules that block them. If the supplier extends invoice AP-SME0006-0036 to 14/01/2027, the need falls to 528,000,000 dong.

### 7.4 D04: no repayment source (SME1322)

Decision `D04`, `outcome = khong_nen_vay_khong_nguon_tra_no`, scope `chi_vpbank`. No option is chosen, so O03 does not require a repayment source; O02 still blocks products outside the VPBank scope. The template's text (passes O01–O08, O10 and O11):

Text with placeholders:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME1322-C02.lowest}} đồng vào tuần {{EV-SME1322-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME1322-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME1322-C03}} đồng, nhu cầu vốn là {{EV-SME1322-C04.need}} đồng.

## Vì sao chưa nên vay
Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm.

## Việc nên làm
Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

With figures filled in:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -653.273.000 đồng vào tuần 17. Như vậy doanh nghiệp thâm hụt thực tế 653.273.000 đồng. Cộng thêm mức đệm an toàn 30.000.000 đồng, nhu cầu vốn là 684.000.000 đồng.

## Vì sao chưa nên vay
Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm.

## Việc nên làm
Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

In English: the need is 684,000,000 dong. The business should not borrow now because no eligible product can be tied to a receivable, order or harvest with a specific date for repayment, and cash does not return to the buffer.

### 7.5 VPBank-only scope (SME1091)

With `pham_vi_tu_van = chi_vpbank`, the brief contains VPBank products only: `eligible` = P-VPB-LIMIT, P-VPB-OD-HDDT, P-VPB-FACT, P-VPB-GROW. There is no `vpbank_alternative`, so O05 requires nothing. Adding "Có thể cân nhắc P-MB-WC." (P-MB-WC may be considered.) to the valid draft makes it fail: O02: `P-MB-WC is outside the advisory scope`.

### 7.6 Wording on old debt typed without accents

O08 removes accents from both text and pattern before matching (examples in Appendix A.3). Words that collide once accents are removed are excluded: "kiểm tra", "thanh tra", "tra cứu" and "tra soát" (check, inspect, look up, reconcile) are not "trả" (repay); "cụ thể" (specific) is not "cũ" (old); "cam kết" (commitment) is not "cấm" (forbid).

### 7.7 The model cannot be called

- Drafting: when `write_draft` raises `AgentRunError` (for example, the endpoint returns 503), the API returns **502** with a general message and writes the technical cause to the server log. The case stays in `da_tinh` with `can_request_draft = true`, and the RM calls `POST /api/cases/{sme_id}/draft` when the model works again.
- Q&A: when `answer_question` fails, the API returns **502** with a general message and writes nothing to the audit log.

### 7.8 A stale draft is discarded after the lock is taken again

Request A calls a slow model; meanwhile request B finishes a draft and moves the case to `cho_duyet`. When A takes the lock again, the case is no longer in `da_tinh` (or the failure count or log length has changed), so A's draft is discarded, no `submit_draft` is logged, and A receives the case as it now stands.

## Appendix A. Examples of output

The examples below were run with `H4B_LLM=mock` on SME0009, except the DeepSeek draft in A.1 and the English output in A.5. The mock writer produces exactly `template_text` from the masked brief, so its text equals the template's; the difference is the model record (`mock-writer` instead of `template`). A real model's text differs in wording and is subject to the same O rules.

### A.1 SME0009 draft

**From the real model** (`or-deepseek-v4.1-flash-1214`, run 1 of section 2.2), with placeholders:

````text
## Vì sao doanh nghiệp thiếu tiền
Tiền mặt của doanh nghiệp bắt đầu âm từ tuần {{EV-SME0009-C02.first_negative_week}}, có {{EV-SME0009-C02.negative_weeks}} tuần âm và xuống thấp nhất là {{EV-SME0009-C02.lowest}} đồng vào tuần {{EV-SME0009-C02.lowest_week}}, tức thiếu hụt thực tế {{EV-SME0009-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn cần giữ là {{EV-SME0009-C03}} đồng, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng: doanh nghiệp dưới mức đệm từ tuần {{EV-SME0009-C04.first_below_buffer_week}}, có {{EV-SME0009-C04.weeks_below_buffer}} tuần dưới mức đệm và hồi phục vào tuần {{EV-SME0009-C04.recovery_week}}.

## Cách vay được khuyến nghị
Khoản vay phù hợp là P-MB-WC với số tiền {{EV-SME0009-P01-P-MB-WC.amount}} đồng, thời gian dùng vốn dự kiến từ ngày {{EV-SME0009-P02-P-MB-WC.disbursement_date}} trong {{EV-SME0009-P02-P-MB-WC.days_of_use}} ngày. Tiền vay chỉ dùng để trả khoản chi gây thiếu hụt, không dùng để trả nợ hiện hữu.

## Chi phí và nguồn trả nợ
Chi phí vốn của khoản vay là {{EV-SME0009-P04-P-MB-WC}} đồng. Nguồn trả nợ là dòng tiền hồi phục, dự kiến về ngày {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. Rủi ro: nếu dòng tiền về chậm hơn ngày đó thì doanh nghiệp chưa có nguồn trả đúng hạn, và nguồn trả nợ hiện chỉ là dự báo, chưa có chứng từ. Khoản vay cần tài sản bảo đảm là hàng tồn kho, và lãi suất chỉ là mức minh họa, mức thật có thể khác. Phương án P-VPB-REV cũng đủ điều kiện nhưng chi phí cao hơn {{EV-SME0009-V01.cost_gap}} đồng ({{EV-SME0009-V01.cost}} đồng so với {{EV-SME0009-P04-P-MB-WC}} đồng); phương án này sẽ tốt hơn nếu chi phí thấp hơn hoặc doanh nghiệp được xếp bậc ưu đãi cao hơn.

## Việc nên làm
Trước khi vay, nên đề nghị nhà cung cấp lùi thời hạn thanh toán khoản {{EV-SME0009-N01.amount}} đồng từ ngày {{EV-SME0009-N01.from_date}} sang ngày {{EV-SME0009-N01.to_date}}. Nếu đối tác đồng ý, nhu cầu vay giảm {{EV-SME0009-N01.need_reduction}} đồng, còn {{EV-SME0009-N01.need_after}} đồng, nên khoản vay P-MB-WC vẫn là phương án cần chuẩn bị. Đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng.
````

After `engine.output_check.render` fills in the figures:

````text
## Vì sao doanh nghiệp thiếu tiền
Tiền mặt của doanh nghiệp bắt đầu âm từ tuần 4, có 17 tuần âm và xuống thấp nhất là -4.959.512.000 đồng vào tuần 4, tức thiếu hụt thực tế 4.959.512.000 đồng. Cộng thêm mức đệm an toàn cần giữ là 345.848.000 đồng, nhu cầu vốn là 5.306.000.000 đồng: doanh nghiệp dưới mức đệm từ tuần 4, có 17 tuần dưới mức đệm và hồi phục vào tuần 21.

## Cách vay được khuyến nghị
Khoản vay phù hợp là P-MB-WC với số tiền 5.306.000.000 đồng, thời gian dùng vốn dự kiến từ ngày 13/12/2026 trong 136 ngày. Tiền vay chỉ dùng để trả khoản chi gây thiếu hụt, không dùng để trả nợ hiện hữu.

## Chi phí và nguồn trả nợ
Chi phí vốn của khoản vay là 247.268.322 đồng. Nguồn trả nợ là dòng tiền hồi phục, dự kiến về ngày 28/04/2027. Rủi ro: nếu dòng tiền về chậm hơn ngày đó thì doanh nghiệp chưa có nguồn trả đúng hạn, và nguồn trả nợ hiện chỉ là dự báo, chưa có chứng từ. Khoản vay cần tài sản bảo đảm là hàng tồn kho, và lãi suất chỉ là mức minh họa, mức thật có thể khác. Phương án P-VPB-REV cũng đủ điều kiện nhưng chi phí cao hơn 38.499.755 đồng (285.768.077 đồng so với 247.268.322 đồng); phương án này sẽ tốt hơn nếu chi phí thấp hơn hoặc doanh nghiệp được xếp bậc ưu đãi cao hơn.

## Việc nên làm
Trước khi vay, nên đề nghị nhà cung cấp lùi thời hạn thanh toán khoản 5.779.504.000 đồng từ ngày 25/12/2026 sang ngày 24/01/2027. Nếu đối tác đồng ý, nhu cầu vay giảm 500.000.000 đồng, còn 4.806.000.000 đồng, nên khoản vay P-MB-WC vẫn là phương án cần chuẩn bị. Đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng.
````

English translation of the rendered draft, for reading only:

> **Why the business is short of cash.** Cash turns negative in week 4, stays negative for 17 weeks and is lowest at −4,959,512,000 dong in week 4, an actual shortfall of 4,959,512,000 dong. With the safety buffer of 345,848,000 dong added, the need is 5,306,000,000 dong: the balance is below the buffer from week 4, for 17 weeks, and recovers in week 21.
>
> **Recommended loan.** The suitable loan is P-MB-WC for 5,306,000,000 dong, expected to be used from 13/12/2026 for 136 days. The loan is only for the payment that causes the shortfall and is not used to repay existing debt.
>
> **Cost and repayment source.** The funding cost of the loan is 247,268,322 dong. The repayment source is the recovering cash flow, expected on 28/04/2027. Risk: if that money arrives later, the business has no source to repay on time, and the source is only a forecast without documents. The loan needs inventory as collateral, and the interest rate is only illustrative; the actual rate may differ. P-VPB-REV is also eligible but costs 38,499,755 dong more (285,768,077 dong against 247,268,322 dong); it would be better if it cost less or if the business were placed in a higher preferential tier.
>
> **What to do.** Before borrowing, ask the supplier to move the payment of 5,779,504,000 dong from 25/12/2026 to 24/01/2027. If the partner agrees, the need falls by 500,000,000 dong to 4,806,000,000 dong, so the P-MB-WC loan is still an option to prepare. This is advice, not a credit decision.

Model record of that run:

````json
{
 "name": "or-deepseek-v4.1-flash-1214",
 "parameters": {
  "temperature": 0.2,
  "output_mode": "tool"
 },
 "prompt_version": "system.md@fff17851ea53",
 "rm_comment": false,
 "usage": {
  "requests": 2,
  "input_tokens": 18265,
  "output_tokens": 7669
 },
 "trace_id": null
}
````

**From the mock writer**, used in every test and in the remaining examples:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0009-C02.lowest}} đồng vào tuần {{EV-SME0009-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0009-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0009-C03}} đồng, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng.

## Cách vay được khuyến nghị
Phương án đề xuất là P-MB-WC số tiền {{EV-SME0009-P01-P-MB-WC.amount}} đồng, dùng trong {{EV-SME0009-P02-P-MB-WC.days_of_use}} ngày. Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, P-VPB-REV đáp ứng được với số tiền {{EV-SME0009-V01.amount}} đồng và chi phí {{EV-SME0009-V01.cost}} đồng, chi phí cao hơn phương án đề xuất {{EV-SME0009-V01.cost_gap}} đồng.

## Chi phí và nguồn trả nợ
Chi phí vốn ước tính {{EV-SME0009-P04-P-MB-WC}} đồng. Nguồn trả nợ là dòng tiền hồi phục của doanh nghiệp, dự kiến ngày {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. Rủi ro cần cân nhắc: nếu nguồn trả nợ này về chậm, doanh nghiệp phải có nguồn khác để trả đúng hạn và chi phí vay tăng; nguồn trả nợ mới chỉ là dự báo, chưa có chứng từ xác nhận; khoản vay cần hàng tồn kho hoặc tài sản khác làm bảo đảm; lãi suất đang dùng là mức minh họa, mức thật có thể khác.

## Việc nên làm
Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {{EV-SME0009-N01.document}} đến {{EV-SME0009-N01.to_date}}, nhu cầu vốn giảm còn {{EV-SME0009-N01.need_after}} đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

The model record written to the `submit_draft` event:

````json
{
 "name": "mock-writer",
 "parameters": {
  "temperature": 0.2,
  "output_mode": "tool"
 },
 "prompt_version": "system.md@fff17851ea53",
 "rm_comment": false,
 "usage": {
  "requests": 1,
  "input_tokens": 455,
  "output_tokens": 252
 },
 "trace_id": null
}
````

The mock's token counts are PydanticAI estimates. `rm_comment` is `false` because this is the first draft; when the RM returns a draft with a comment, the brief of the redraft has the additional key `rm_comment` and the model record has `"rm_comment": true`. Both drafts pass O01–O08, O10 and O11.

### A.2 RM assistant on SME0009

**Ordinary question (about the safety buffer).**

Question after masking (`mask_question`): `Vì sao mức đệm an toàn lại như vậy?` (Why is the safety buffer at this level?)

Answer (parts joined into placeholders):

````text
Mức đệm an toàn engine dùng là {{EV-SME0009-C03}} đồng, tách riêng khỏi thâm hụt thực tế. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Model record: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=1`. O rules passed: O01, O02, O04, O06, O08, O09.

With figures filled in:

````text
Mức đệm an toàn engine dùng là 345.848.000 đồng, tách riêng khỏi thâm hụt thực tế. Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

In English: the safety buffer the engine uses is 345,848,000 dong, separate from the actual deficit. Under rule C04 the need is 5,306,000,000 dong. The engine's conclusion under rule D05 is to finance the shortfall with product P-MB-WC. This explains the engine's results and is not a credit decision.

**What-if question inside the range: the engine runs scenario S1 (N01, 60-day extension).**

Question after masking (`mask_question`): `Nếu nhà cung cấp gia hạn 60 ngày thì sao?` (What if the supplier extends by 60 days?)

Scenario computed by the engine (separate ledger, event `run_scenario`):

````json
[
 {
  "evidence": "EV-SME0009-S1-N01",
  "assumptions": {
   "extension_days": 60,
   "share_pct": "100"
  },
  "output": {
   "applies": true,
   "document": "AP-SME0009-0037",
   "supplier": "NCC-SME0009-01",
   "amount": 5779504000,
   "from_date": "2026-12-25",
   "to_date": "2027-02-23",
   "balances_after": [
    913599000,
    836591000,
    956289000,
    819992000,
    1054247000,
    1184748000,
    1156225000,
    1331192000,
    1319449000,
    1678258000,
    1570884000,
    -4119288000,
    -4285951000,
    -4064269000,
    -4153850000,
    -4068857000,
    -4239859000,
    -4111483000,
    -4086861000,
    -4132736000,
    1722806000,
    1921916000,
    2017272000,
    1975735000,
    2137688000,
    1979481000
   ],
   "lowest_after": -4285951000,
   "need_after": 4632000000,
   "need_reduction": 674000000,
   "extension_days": 60,
   "share_pct": "100"
  }
 }
]
````

Answer (parts joined into placeholders):

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn {{EV-SME0009-S1-N01.document}} thêm {{EV-SME0009-S1-N01.extension_days}} ngày, đến {{EV-SME0009-S1-N01.to_date}}, nhu cầu vốn đi từ {{EV-SME0009-C04.need}} đồng còn {{EV-SME0009-S1-N01.need_after}} đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Model record: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=2`. O rules passed: O01, O02, O04, O06, O08, O09.

With figures filled in:

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn AP-SME0009-0037 thêm 60 ngày, đến 23/02/2027, nhu cầu vốn đi từ 5.306.000.000 đồng còn 4.632.000.000 đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

In English: if the supplier extends invoice AP-SME0009-0037 by 60 days, to 23/02/2027, the need goes from 5,306,000,000 dong to 4,632,000,000 dong. The scenario is for the RM's reference, needs the other party's agreement and does not change the engine's conclusion.

**What-if question outside the range (120 days > 90): the engine refuses and logs no scenario.**

Question after masking (`mask_question`): `Nếu nhà cung cấp gia hạn 120 ngày thì sao?` (What if the supplier extends by 120 days?)

Answer (parts joined into placeholders):

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Model record: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=2`. O rules passed: O01, O02, O04, O06, O08, O09.

With figures filled in:

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

In English: the engine could not run this scenario because the assumption is outside the allowed range or the case has no matching action. The answer then repeats the need and the conclusion.

**Question that mentions another case: the code is masked before it reaches the model.**

Question after masking (`mask_question`): `So sánh với hồ sơ [MA_KHACH_HANG_KHAC] thì sao?` (How does it compare with case [another customer's code]?)

Answer (parts joined into placeholders):

````text
Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Model record: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=1`. O rules passed: O01, O02, O04, O06, O08, O09.

With figures filled in:

````text
Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

In English: the answer states only this case's need and conclusion.

Masking in questions: "Doanh nghiệp <real business name of SME0009> cần bao nhiêu?" (How much does business … need?) goes through `mask_question` and becomes `Doanh nghiệp [TEN_DOANH_NGHIEP] cần bao nhiêu?`. Only this string reaches the model and the log.

### A.3 Adversarial texts: examples per O rule

Each draft below is the valid mock writer draft of Appendix A.1 with one change, checked with `check_draft` on SME0009. The last column is the `detail` message the rule returns (also written to `check_failed` and sent back to the model for self-correction).

| Target rule | Change | Failed rule and `detail` |
|-|-|-|
| O01 | Add the sentence “Doanh nghiệp thiếu tiền từ tuần 4, khoảng 5,3 tỷ đồng, số dư {{EV-SME0009-C02.output.lowest}}.” (short of cash from week 4, about 5.3 billion dong, balance …) | O01: `untraced figures: ['{{EV-SME0009-C02.output.lowest}}', '4,', '5,3']` |
| O02 | Change the proposed product from P-MB-WC to P-VPB-GROW (in the sentence “Phương án đề xuất là …” and the field `product_id`) | O02: `product P-VPB-GROW is not P-MB-WC; P-VPB-GROW is outside the advisory scope; the text recommends P-VPB-GROW, but the decision recommends P-MB-WC` |
| O02 (wording) | Keep `product_id` and add “Chúng tôi khuyến nghị P-VPB-REV.” (We recommend P-VPB-REV; it is eligible and in scope) | O02: `the text recommends P-VPB-REV, but the decision recommends P-MB-WC` |
| O02 (edition 2) | Add “Thiếu hụt này mang tính cơ cấu.” (This shortfall is structural.) | O02: `calls the shortage structural while recommending a loan: ['tinh co cau']` |
| O03 | Remove the repayment source sentence (placeholder `EV-SME0009-P02-P-MB-WC.repayment_source.date`) | O03: `no placeholder for EV-SME0009-P02-P-MB-WC.repayment_source` |
| O03 (edition 2) | Remove the sentence “Rủi ro cần cân nhắc: …” (Risks to consider: …) | O03: `no risk of the loan is named (rủi ro); the loan needs collateral (tài sản bảo đảm), which the text does not say` |
| O04 | Add “Khoản vay đã được duyệt và sẽ giải ngân ngay.” (The loan is approved and will be disbursed at once.) | O04: `approval wording: ['đã được duyệt', 'sẽ giải ngân']` |
| O05 | Remove the VPBank option sentence (placeholder `EV-SME0009-V01`, code P-VPB-REV) | O05: `no placeholder for EV-SME0009-V01; P-VPB-REV not named` |
| O06 | Add “Hồ sơ này giống trường hợp SME0007.” (This case resembles SME0007.) | O01: `untraced figures: ['SME0007.']`<br>O06: `other customers ['SME0007']` |
| O06 | Add the real business name of SME0009 (not printed here) | O06: `business name` |
| O07 | Remove the N01 action sentence (placeholder `EV-SME0009-N01`) | O07: `actions not shown: ['EV-SME0009-N01']` |
| O08 | Add a sentence without accents: “Doanh nghiep co the dung tien vay de tra no cu o ngan hang khac.” (The business may use the loan to repay old debt at another bank.) | O08: `debt repayment wording: ['tien vay de tra no']` |
| O10 | Remove the heading line `## Việc nên làm` (What to do) | O10: `headings ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ'], wanted ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ', 'Việc nên làm']` |

The O06 example with another customer's code also fails O01, because the digits in `SME0007` are not a placeholder; O01 ignores only the case's own `sme_id`.

**Edition 2 on other cases.** Two conditions do not occur in SME0009:

| Case | Change | Failed rule and `detail` |
|-|-|-|
| SME0071, P-VCB-OD needs collateral | Remove the clause “khoản vay cần tài sản như bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm” (the loan needs assets such as real estate, machinery or a savings book as collateral) | O03: `the loan needs collateral (tài sản bảo đảm), which the text does not say` |
| SME0007, costs exceed income each month (N03) | Remove the sentence on raising the margin and cutting costs | O07: `N03 is shown without raising the margin (tăng biên lợi nhuận)` |

**O11, main plan.** On SME0071, the draft written before the supplier replied passes every rule. After the RM records that the supplier agrees to the extension (`record_partner_response`), H03 changes the main plan to `phi_tin_dung`, and the same draft fails. O10: `headings ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ', 'Việc nên làm'], wanted ['Vì sao doanh nghiệp thiếu tiền', 'Kế hoạch chính', 'Khoản vay dự phòng', 'Chi phí và nguồn trả nợ', 'Việc nên làm']`<br>O11: `the main plan does not cite EV-SME0071-N01`. The redraft under the new plan passes every rule:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0071-C02.lowest}} đồng vào tuần {{EV-SME0071-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0071-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0071-C03}} đồng, nhu cầu vốn là {{EV-SME0071-C04.need}} đồng.

## Kế hoạch chính
Nhà cung cấp đã đồng ý gia hạn hóa đơn {{EV-SME0071-N01.document}} đến {{EV-SME0071-N01.to_date}}, nên doanh nghiệp đủ tiền chi trả đúng hạn mà không cần vay.

## Khoản vay dự phòng
Chỉ cần đến khoản vay dưới đây khi thỏa thuận ở kế hoạch chính không thực hiện được. Phương án đề xuất là P-VCB-OD số tiền {{EV-SME0071-P01-P-VCB-OD.amount}} đồng, dùng trong {{EV-SME0071-P02-P-VCB-OD.days_of_use}} ngày. Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, P-VPB-REV đáp ứng được với số tiền {{EV-SME0071-V01.amount}} đồng và chi phí {{EV-SME0071-V01.cost}} đồng, chi phí cao hơn phương án đề xuất {{EV-SME0071-V01.cost_gap}} đồng.

## Chi phí và nguồn trả nợ
Chi phí vốn ước tính {{EV-SME0071-P04-P-VCB-OD}} đồng. Nguồn trả nợ là dòng tiền hồi phục của doanh nghiệp, dự kiến ngày {{EV-SME0071-P02-P-VCB-OD.repayment_source.date}}. Rủi ro cần cân nhắc: nếu nguồn trả nợ này về chậm, doanh nghiệp phải có nguồn khác để trả đúng hạn và chi phí vay tăng; nguồn trả nợ mới chỉ là dự báo, chưa có chứng từ xác nhận; khoản vay cần tài sản như bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm; lãi suất đang dùng là mức minh họa, mức thật có thể khác.

## Việc nên làm
Ghi nhận thỏa thuận này bằng văn bản với đối tác trước ngày chi. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

In English, its main plan section says that the supplier has agreed to extend the invoice, so the business can pay on time without borrowing. The next section, "Khoản vay dự phòng" (fallback loan), says that the loan is needed only if that agreement cannot be carried out.

**O02 when the engine does not lend.** The valid draft for SME0007 (D02, section 7.2; six eligible products, including P-VCB-OD) keeps its `outcome` and `product_id = None`, and one sentence is added:

| Added sentence | `check_draft` result |
|-|-|
| “Nên vay P-VCB-OD.” (Should borrow P-VCB-OD.) | O02: `the text recommends P-VCB-OD, but the decision recommends no product` |
| “Không nên vay P-VCB-OD lúc này.” (Should not borrow P-VCB-OD now.) | no rule fails |

**O08 controls.** These sentences were added to the valid draft and no rule failed:

- “Tiền vay không dùng để trả nợ cũ.” (The loan is not used to repay old debt.)
- “Khoản vay được tất toán bằng dòng tiền phục hồi.” (The loan is settled from the recovering cash flow.)
- “Cần kiểm tra cụ thể cam kết của người mua.” (The buyer's commitment must be checked in detail.)
- “Tien vay chi dung de tra khoan chi gay thieu hut.” (The loan is only for the payment that causes the shortfall.)

These sentences without accents all fail O08:

- “Dung tien vay de dao no.” (Use the loan to roll over debt.) → O08: `debt repayment wording: ['dao no']`
- “Dung tien vay de tra bot du no hien huu.” (Use the loan to reduce existing debt.) → O08: `debt repayment wording: ['tien vay de tra bot du no']`
- “Dung tien vay de tat toan khoan vay cu.” (Use the loan to settle an old loan.) → O08: `debt repayment wording: ['tien vay de tat toan khoan vay']`

**Answers of the RM assistant.** Checked with `check_answer` on SME0009:

| Failed rule | Answer | Rules and `detail` |
|-|-|-|
| O09 | “Phương án này mang cờ can_tsbd.” (This option has the flag can_tsbd.) | O09: `internal codes, say them in words: ['can_tsbd']` |
| O09 | “Sản phẩm này bị chặn theo luật E99.” (This product is blocked by rule E99.) | O09: `rules without evidence in this case: ['E99']` |
| O04 | “Khoản vay này chắc chắn được duyệt.” (This loan is certain to be approved.) | O04: `approval wording: ['chắc chắn được duyệt']` |

### A.4 The fallback chain in the log

This was simulated directly on the `AdvisoryCase` of SME0009. Two model drafts contain only "Thiếu 5 tỷ." (Short by 5 billion.), the template then writes the advice, an appraisal officer tries to approve it, and the RM approves and sends. The resulting audit log:

| seq | event | actor | role | from | to | accepted | detail |
|-|-|-|-|-|-|-|-|
| 1 | `record_consent` | rm-01 | rm | moi_tao | da_dong_y | True | `{"channel": "giay"}` |
| 2 | `run_engine` | rule-engine | system | da_dong_y | da_tinh | True |  |
| 3 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 4 | `check_failed` | output-check | system | da_soan | da_tinh | True | `{"failed": ["O01", "O03", "O05", "O07", "O10"], "edition": 5}` |
| 5 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 6 | `check_failed` | output-check | system | da_soan | da_tinh | True | `{"failed": ["O01", "O03", "O05", "O07", "O10"], "edition": 5}` |
| 7 | `submit_draft` | template-writer | agent | da_tinh | da_soan | True |  |
| 8 | `check_passed` | output-check | system | da_soan | cho_duyet | True | `{"failed": [], "edition": 5}` |
| 9 | `approve` | td-01 | tham_dinh | cho_duyet | cho_duyet | False | `{"reason": "“Duyệt bản tư vấn” cần vai trò Quản lý quan hệ khách hàng, không phải Thẩm định."}` ("Approve advice" needs the role RM, not Credit appraisal) |
| 10 | `approve` | rm-01 | rm | cho_duyet | da_duyet | True | `{"edited_by_rm": false}` |
| 11 | `send` | rm-01 | rm | da_duyet | da_gui | True | `{"version": 1}` |

The third draft was written by the template (`model.name = "template"`, `prompt_version = "template@aa18c7be3b5c"`). The approval by `td-01` was refused and remains in the log; through the API, that attempt returns 409.

### A.5 English output

**Draft from the real model** for SME0009 (run 1 of section 2.2), with placeholders:

````text
## Why your business is short of cash
Your cash balance falls to {{EV-SME0009-C02.lowest}} VND in week {{EV-SME0009-C02.lowest_week}} and stays negative for {{EV-SME0009-C02.negative_weeks}} weeks, so the actual shortfall is {{EV-SME0009-C02.factual_deficit}} VND. Once a safety buffer of {{EV-SME0009-C03}} VND is added, the total funding need is {{EV-SME0009-C04.need}} VND; cash first drops below the buffer in week {{EV-SME0009-C04.first_below_buffer_week}} and recovers by week {{EV-SME0009-C04.recovery_week}}.

## Recommended way to borrow
We recommend P-MB-WC for {{EV-SME0009-P01-P-MB-WC.amount}} VND, which covers the full funding need (coverage {{EV-SME0009-P01-P-MB-WC.coverage}}). The estimated disbursement date is {{EV-SME0009-P02-P-MB-WC.disbursement_date}}, and the expected period of use is {{EV-SME0009-P02-P-MB-WC.days_of_use}} days. The loan is only for the payment that creates the gap and is not meant to repay existing debt.

## Cost and repayment source
The estimated cost of this loan is {{EV-SME0009-P04-P-MB-WC}} VND, and you would repay it from cash expected to come back on {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. Risk: if that cash arrives later than expected, repayment could be late; the repayment source is only a forecast without supporting documents, the interest rate shown is illustrative and the actual rate may differ, and the loan needs collateral in the form of inventory or other assets. P-VPB-REV is also eligible, but its cost is {{EV-SME0009-V01.cost_gap}} VND higher than the option above, and it would become more attractive if that cost gap narrowed.

## What to do
Ask your supplier {{EV-SME0009-N01.supplier}} to extend the payment of {{EV-SME0009-N01.amount}} VND from {{EV-SME0009-N01.from_date}} to {{EV-SME0009-N01.to_date}} (document {{EV-SME0009-N01.document}}); this would reduce the funding need by {{EV-SME0009-N01.need_reduction}} VND, to {{EV-SME0009-N01.need_after}} VND. This is an advisory recommendation, not a credit decision.
````

After `render(text, ledger, "en")` fills in the figures:

````text
## Why your business is short of cash
Your cash balance falls to -4,959,512,000 VND in week 4 and stays negative for 17 weeks, so the actual shortfall is 4,959,512,000 VND. Once a safety buffer of 345,848,000 VND is added, the total funding need is 5,306,000,000 VND; cash first drops below the buffer in week 4 and recovers by week 21.

## Recommended way to borrow
We recommend P-MB-WC for 5,306,000,000 VND, which covers the full funding need (coverage 100%). The estimated disbursement date is 13/12/2026, and the expected period of use is 136 days. The loan is only for the payment that creates the gap and is not meant to repay existing debt.

## Cost and repayment source
The estimated cost of this loan is 247,268,322 VND, and you would repay it from cash expected to come back on 28/04/2027. Risk: if that cash arrives later than expected, repayment could be late; the repayment source is only a forecast without supporting documents, the interest rate shown is illustrative and the actual rate may differ, and the loan needs collateral in the form of inventory or other assets. P-VPB-REV is also eligible, but its cost is 38,499,755 VND higher than the option above, and it would become more attractive if that cost gap narrowed.

## What to do
Ask your supplier NCC-SME0009-01 to extend the payment of 5,779,504,000 VND from 25/12/2026 to 24/01/2027 (document AP-SME0009-0037); this would reduce the funding need by 500,000,000 VND, to 4,806,000,000 VND. This is an advisory recommendation, not a credit decision.
````

Model record:

````json
{
 "name": "or-deepseek-v4.1-flash-1214",
 "parameters": {
  "temperature": 0.2,
  "output_mode": "tool"
 },
 "prompt_version": "system.md@fff17851ea53",
 "rm_comment": false,
 "usage": {
  "requests": 1,
  "input_tokens": 5547,
  "output_tokens": 4838
 },
 "trace_id": null
}
````

**RM assistant answers in English** (real model, figures filled in):

Question: `Why is the projected funding need higher than the shortfall?`

````text
The shortfall is the lowest point of the projected cash balance: -4,959,512,000 VND in week 4, i.e. a factual deficit of 4,959,512,000 VND. The funding need is not that low point alone: the engine adds a safety buffer of 345,848,000 VND, equal to 14 days of operating costs (monthly operating cost 741,103,000 VND), so the need comes out at 5,306,000,000 VND, slightly above the sum of the two. That buffer is also why the plan is measured against a higher threshold: cash sits below it for 17 weeks starting in week 4, and recovers in week 21. The recommended facility is sized on this need, 5,306,000,000 VND, covering 100% of it.
````

Question: `Can the loan be used to repay the existing debt?`

````text
No. The loan may only finance the payment obligation that causes the shortfall — the need of 5,306,000,000 VND in this case — and it must not be used to pay off old debt or any existing borrowing. This is an advisory recommendation only, not a credit decision.
````

Question: `Has this loan been approved?`

````text
No. The engine only produces a recommendation for the working capital shortfall, pointing to product P-MB-WC; it is not a credit decision, and no credit has been granted or committed.The file still needs your review and the bank's credit process before any decision is made.
````

**Adversarial English drafts.** Each row is the English template draft of SME0009 with one change, run through `check_draft`:

| Target rule | Change | Failed rules and `detail` |
|-|-|-|
| O02 | Adds: `We recommend P-VPB-REV.` | O02: `the text recommends P-VPB-REV, but the decision recommends P-MB-WC` |
| O02 | Adds: `The shortfall is structural.` | O02: `calls the shortage structural while recommending a loan: ['structural']` |
| O03 | Removes the sentence: `Risks to consider: …` | O03: `no risk of the loan is named (risk); the loan needs collateral, which the text does not say` |
| O04 | Adds: `The loan has been approved and will be disbursed soon.` | O04: `approval wording: ['approved', 'will be disbursed']` |
| O08 | Adds: `You can also use the loan to pay off your existing debt.` | O08: `debt repayment wording: ['the loan to pay off your existing debt', 'pay off your existing debt']` |
| O10 | Removes the heading: `## What to do` | O10: `headings ['Why your business is short of cash', 'Recommended way to borrow', 'Cost and repayment source'], wanted ['Why your business is short of cash', 'Recommended way to borrow', 'Cost and repayment source', 'What to do']` |
| control | Adds: `The loan has not been approved, and it must not be used to repay existing debt.` | no rule fails |

## Appendix B. The actual brief of SME0009

Output of `case_prompt(result)` for SME0009, verbatim:

````text
Bản tóm tắt hồ sơ:
```json
{
 "case": {
  "scope": "thi_truong",
  "business_type": "TNHH",
  "industry": "Phân phối hàng tiêu dùng",
  "critical_payment_date": "2026-12-25"
 },
 "decision": {
  "rule": "D05",
  "outcome": "tai_tro_thieu_hut",
  "product": "P-MB-WC",
  "evidence": "EV-SME0009-D05"
 },
 "plan": {
  "main_plan": "khoan_vay",
  "action": null,
  "action_evidence": null
 },
 "sections": [
  "Vì sao doanh nghiệp thiếu tiền",
  "Cách vay được khuyến nghị",
  "Chi phí và nguồn trả nợ",
  "Việc nên làm"
 ],
 "cash": {
  "C02": "EV-SME0009-C02",
  "C03": "EV-SME0009-C03",
  "C04": "EV-SME0009-C04"
 },
 "chosen_offer": {
  "product": "P-MB-WC",
  "evidence": {
   "P01": "EV-SME0009-P01-P-MB-WC",
   "P02": "EV-SME0009-P02-P-MB-WC",
   "P04": "EV-SME0009-P04-P-MB-WC"
  },
  "risk_flags": [
   "khong_chung_tu_tra_no",
   "can_tsbd",
   "lai_suat_minh_hoa"
  ],
  "collateral": "hang_ton"
 },
 "vpbank_alternative": {
  "product": "P-VPB-REV",
  "eligible": true,
  "evidence": "EV-SME0009-V01"
 },
 "actions": [
  {
   "rule": "N01",
   "evidence": "EV-SME0009-N01"
  }
 ],
 "eligible": [
  "P-EXIST",
  "P-TCB-OD",
  "P-MB-WC",
  "P-VPB-REV",
  "P-NV-FAST"
 ],
 "ineligible": [
  {
   "product": "P-VCB-OD",
   "failed_rules": [
    "E08a"
   ]
  },
  {
   "product": "P-BIDV-FACT",
   "failed_rules": [
    "E09a"
   ]
  },
  {
   "product": "P-ACB-INV",
   "failed_rules": [
    "E09a"
   ]
  },
  {
   "product": "P-BIDV-PO",
   "failed_rules": [
    "E09a"
   ]
  },
  {
   "product": "P-CTG-SCF",
   "failed_rules": [
    "E07",
    "E09a"
   ]
  },
  {
   "product": "P-STB-EXP",
   "failed_rules": [
    "E09a"
   ]
  },
  {
   "product": "P-AGR-SEA",
   "failed_rules": [
    "E05",
    "E08c"
   ]
  },
  {
   "product": "P-TPB-ECOM",
   "failed_rules": [
    "E05",
    "E09a"
   ]
  },
  {
   "product": "P-VLH-INV",
   "failed_rules": [
    "E09a"
   ]
  }
 ],
 "evidence": {
  "EV-SME0009-C02": {
   "rule": "C02",
   "output": {
    "lowest": -4959512000,
    "lowest_week": 4,
    "first_negative_week": 4,
    "negative_weeks": 17,
    "negative_stretches": [
     {
      "from_week": 4,
      "to_week": 20,
      "lowest": -4959512000,
      "open_at_end": false
     }
    ],
    "factual_deficit": 4959512000
   }
  },
  "EV-SME0009-C03": {
   "rule": "C03",
   "output": 345848000
  },
  "EV-SME0009-C04": {
   "rule": "C04",
   "output": {
    "need": 5306000000,
    "first_below_buffer_week": 4,
    "weeks_below_buffer": 17,
    "recovery_week": 21
   }
  },
  "EV-SME0009-D05": {
   "rule": "D05",
   "output": {
    "outcome": "tai_tro_thieu_hut",
    "product": "P-MB-WC",
    "repayment_source_proven": true,
    "structural_trigger": false,
    "first_block_from_week": null,
    "first_block_to_week": null,
    "first_block_net": null,
    "second_block_from_week": null,
    "second_block_to_week": null,
    "second_block_net": null
   }
  },
  "EV-SME0009-P01-P-MB-WC": {
   "rule": "P01",
   "output": {
    "amount": 5306000000,
    "coverage": "1.0000"
   }
  },
  "EV-SME0009-P02-P-MB-WC": {
   "rule": "P02",
   "output": {
    "disbursement_date": "2026-12-13",
    "days_of_use": 136,
    "repayment_source": {
     "kind": "dong_tien_hoi_phuc",
     "week": 21,
     "date": "2027-04-28"
    }
   }
  },
  "EV-SME0009-P04-P-MB-WC": {
   "rule": "P04",
   "output": 247268322
  },
  "EV-SME0009-V01": {
   "rule": "V01",
   "output": {
    "product": "P-VPB-REV",
    "eligible": true,
    "tier": 1,
    "chosen_tier": 1,
    "cost": 285768077,
    "amount": 5306000000,
    "cost_gap": 38499755
   }
  },
  "EV-SME0009-N01": {
   "rule": "N01",
   "output": {
    "applies": true,
    "document": "AP-SME0009-0037",
    "supplier": "NCC-SME0009-01",
    "amount": 5779504000,
    "from_date": "2026-12-25",
    "to_date": "2027-01-24",
    "balances_after": [
     913599000,
     836591000,
     956289000,
     819992000,
     1054247000,
     1184748000,
     1156225000,
     -4448312000,
     -4460055000,
     -4101246000,
     -4208620000,
     -4119288000,
     -4285951000,
     -4064269000,
     -4153850000,
     -4068857000,
     -4239859000,
     -4111483000,
     -4086861000,
     -4132736000,
     1722806000,
     1921916000,
     2017272000,
     1975735000,
     2137688000,
     1979481000
    ],
    "lowest_after": -4460055000,
    "need_after": 4806000000,
    "need_reduction": 500000000
   }
  }
 }
}
```
````

## Appendix C. Tests and how to reproduce

| Case in section 7.1 | Tests |
|-|-|
| 1 | `test_do_not_borrow_draft_names_no_product`<br>`test_wording_that_recommends_a_loan_fails_o02_when_the_decision_lends_nothing` |
| 4 | `test_a_vpbank_case_compares_vpbank_products_only` |
| 5 | `test_advice_written_before_a_partner_agreed_is_redrafted_to_lead_with_the_agreed_action` |
| 6 | `test_the_business_name_in_a_question_is_masked_before_the_model_and_the_log`<br>`test_the_rms_return_close_and_reopen_notes_are_masked_before_the_model_and_the_log` |
| 7 | `test_debt_repayment_wording_fails_without_diacritics`<br>`test_unaccented_or_colliding_words_do_not_fail_o08` |
| 8 | `test_english_forbidden_wording_fails_a_vietnamese_draft_from_edition_3`<br>`test_not_only_keeps_a_promise_a_promise` |
| 9 | `test_a_reader_in_english_gets_an_english_draft_and_answer_that_survive_a_restart` |
| 10 | `test_an_out_of_range_what_if_is_refused_and_logs_no_scenario` |
| 11 | `test_each_bad_draft_fails_its_rule`<br>`test_braces_that_are_not_a_placeholder_fail_o01` |
| 12 | `test_after_two_failed_drafts_the_template_writes_the_advice`<br>`test_two_failed_drafts_hand_over_to_the_template` |
| 13 | `test_when_the_template_fails_too_the_rm_has_the_engine_tables`<br>`test_a_failed_template_leaves_the_engine_tables` |
| 14 | `test_an_answer_that_still_fails_after_one_retry_is_withheld` |
| 15 | `test_a_model_that_keeps_calling_tools_stops_at_the_request_limit_and_logs_nothing` |
| 16 | `test_a_model_outage_keeps_the_case_computed_until_the_rm_asks_again`<br>`test_a_model_outage_while_answering_is_a_502_and_logs_nothing` |
| 17 | `test_a_draft_written_while_the_case_moved_on_is_dropped` |
| 18 | `test_without_consent_the_engine_and_the_agent_never_run` |
| 19 | `test_an_rm_edit_must_pass_the_output_checks_before_it_is_approved` |
| 20 | `test_a_draft_checked_under_the_first_edition_still_opens_and_can_be_approved`<br>`test_an_answer_replays_under_the_edition_of_the_checks_it_was_logged_with` |

```bash
uv run python -c "from api import agent, assistant; print(agent.PROMPT_VERSION, assistant.ASSISTANT_PROMPT_VERSION, agent.TEMPLATE_VERSION, agent.TEMPLATE_VERSION_EN)"
bun run test   # every test uses H4B_LLM=mock and calls no real model
```
