# Tài liệu Prompt Engineering — Finpal, trợ lý tư vấn vốn lưu động

Tài liệu này mô tả hai agent của MVP đúng như code trong cùng commit với tài liệu, ngày 23/12/2026. Mọi đoạn trích prompt, mã hash và ví dụ dưới đây được lấy bằng cách chạy chính code của repo (`uv run python`), không gõ lại bằng tay. Mã hash ở bảng dưới cho phép đối chiếu tài liệu với code đang chạy.

| Mục | Giá trị |
|-|-|
| Phiên bản bộ luật | `RULE_SET_VERSION = "0.7.0"` (`packages/engine/engine/params.py`) |
| Prompt agent soạn nháp | `apps/api/prompts/system.md`, `PROMPT_VERSION = "system.md@fff17851ea53"` |
| Prompt trợ lý RM | `apps/api/prompts/assistant.md`, `ASSISTANT_PROMPT_VERSION = "assistant.md@e88bbc9aa412"` |
| Template tất định | `template_text` trong `apps/api/api/agent.py`, `TEMPLATE_VERSION = "template@aa18c7be3b5c"` |
| Template tiếng Anh | `template_text_en` trong `apps/api/api/agent.py`, `TEMPLATE_VERSION_EN = "template-en@f00d652a7742"` |
| Model cho demo | `or-deepseek-v4.1-flash-1214` (DeepSeek V4.1 Flash) qua cổng UnoRouter, `LLM_OUTPUT_MODE=tool` |

Bản nháp và câu trả lời viết bằng tiếng Việt hoặc tiếng Anh, theo ngôn ngữ giao diện của người làm nó được soạn hoặc được hỏi (mục 5.8). Prompt viết bằng tiếng Việt cho cả hai.

Hồ sơ chỉ được gọi bằng `sme_id`. Tài liệu không chứa tên doanh nghiệp, mã số thuế hay số tài khoản nào.

## 1. Hai agent và giới hạn của chúng

Rule engine (`packages/engine`) tính mọi con số và mọi kết luận theo thứ tự cố định C (dòng tiền), E (điều kiện sản phẩm), P (chi phí), N (hành động không vay), D (quyết định), V (phương án VPBank thay thế), rồi H (hạn xử lý, bàn giao, kế hoạch chính). Mỗi luật ghi một bản ghi bằng chứng (`Ledger.add`) có mã dạng `EV-SME0009-C04`. Hai agent chỉ viết lời giải thích cho kết quả đó.

| | Agent soạn nháp | Trợ lý RM |
|-|-|-|
| Code | `apps/api/api/agent.py` (`agent`, `write_draft`) | `apps/api/api/assistant.py` (`assistant`, `answer_question`) |
| Prompt | `apps/api/prompts/system.md` | `apps/api/prompts/assistant.md` |
| Mã phiên bản prompt | `PROMPT_VERSION` | `ASSISTANT_PROMPT_VERSION` |
| Đầu ra | `DraftText.text`: bản khuyến nghị gửi chủ doanh nghiệp, chia mục, tiếng Việt hoặc tiếng Anh | `AnswerParts.parts`: các mảnh văn bản và mảnh bằng chứng, ghép thành câu trả lời cho RM |
| Công cụ | `get_evidence` | `find_evidence`, `get_evidence`, `run_scenario` |
| Luật O áp dụng | O01–O08, O10 và O11 (`check_draft`) | O01, O02, O04, O06, O08, O09 (`check_answer`) |
| Sự kiện workflow | `submit_draft` rồi `run_checks` | `run_scenario` (nếu có) rồi `ask` |
| Ai đọc kết quả | RM; khách hàng chỉ sau khi RM duyệt rồi gửi | RM và chuyên viên thẩm định; khách hàng không bao giờ |

Cả hai agent không đổi kết luận, không chọn sản phẩm, không tự viết chữ số và không gọi hệ thống nào ngoài các công cụ trên. Không agent nào duyệt vay, giải ngân hay ký gì; chỉ vai `rm` đưa hồ sơ tới trạng thái `da_duyet` rồi `da_gui`.

## 2. Model và tham số

### 2.1 Cấu hình

Mọi thiết lập nằm trong `apps/api/api/settings.py` (lớp `Settings`, đọc biến môi trường hoặc file `.env` ở gốc repo, kiểm tra kiểu khi khởi động). Hai agent dùng chung model và tham số.

| Biến | Mặc định trong code | Ý nghĩa |
|-|-|-|
| `H4B_LLM` | `mock` | `mock`: `FunctionModel` tất định, không cần key (`mock-writer` cho bản nháp, `mock-assistant` cho trợ lý). `openai`: `OpenAIChatModel` của PydanticAI gọi một endpoint tương thích OpenAI. |
| `LLM_BASE_URL` | trống | Endpoint khi `H4B_LLM=openai`. |
| `LLM_API_KEY` | trống | Key của endpoint (`SecretStr`, không bao giờ ghi vào nhật ký). |
| `LLM_MODEL` | trống | Tên model. Với `H4B_LLM=openai`, API từ chối khởi động nếu thiếu biến này. |
| `LLM_OUTPUT_MODE` | `tool` | Cách model trả đầu ra có cấu trúc: `tool` (`ToolOutput`), `native` (`NativeOutput`, JSON schema), `prompted` (`PromptedOutput`). |
| `LLM_TEMPERATURE` | `0.2` | Tham số duy nhất gửi kèm mỗi lời gọi (`model_settings={"temperature": ...}`). |

Không có tham số nào khác được gửi: không `max_tokens`, `top_p` hay `seed`. Cả hai agent được tạo với `retries={"tools": 1, "output": 1}`: một lần thử lại khi công cụ báo lỗi và một lần tự sửa khi đầu ra trượt luật O (mục 5.3). Trợ lý RM còn bị giới hạn 8 lời gọi model cho một câu hỏi (`QUESTION_LIMITS`), để một model cứ gọi công cụ mãi phải dừng.

### 2.2 Cấu hình cho demo

```bash
H4B_LLM=openai
LLM_BASE_URL=https://api.unorouter.com/v1
LLM_API_KEY=...
LLM_MODEL=or-deepseek-v4.1-flash-1214
# LLM_OUTPUT_MODE để mặc định tool, LLM_TEMPERATURE để mặc định 0.2
```

Ở chế độ `tool`, đầu ra cuối cùng là một lời gọi output tool có schema; `get_evidence`, `find_evidence` và `run_scenario` là function tool. Endpoint không nhận `tool_choice` thì đặt `native` hoặc `prompted`.

### 2.3 Kết quả chạy thử của đội

Đội chạy `write_draft` ba lần trên mỗi hồ sơ demo SME0009, SME1091, SME0007 và SME0071 bằng mỗi ngôn ngữ ngày 23/12/2026, với đúng prompt, bộ luật và model ở đầu tài liệu:

| Chỉ số | Tiếng Việt | Tiếng Anh |
|-|-|-|
| Bản nháp đầu tiên qua đủ mười luật O01–O08, O10 và O11 | 12/12 | 12/12 |
| Trong đó, qua ngay ở lần viết đầu, chưa cần tự sửa | 12/12 | 12/12 |
| Thời gian trung bình một bản nháp | khoảng 39 giây | khoảng 31 giây |

Lần chạy ngày 22/12/2026 với prompt trước, chỉ có tiếng Việt, cũng đạt 12/12.

"Bản nháp đầu tiên" là đầu ra của một lượt chạy, gồm cả một lần tự sửa có sẵn trong lượt (mục 5.3). Không lần nào phải tự sửa. Mười hai lần chạy cho mỗi ngôn ngữ là mẫu nhỏ; nó cho thấy prompt hiện tại dùng được với model này, không phải tỷ lệ lỗi khi vận hành. Mọi bản nháp vẫn bị luật O kiểm lại và RM duyệt.

Prompt đã đổi theo các lần chạy thử trước. Luật 1 nói rõ đường dẫn placeholder bắt đầu bên trong `output` (một model trước đó viết `.output` và chỉ số danh sách). Luật 2 cấm viết câu khuyến nghị trước một sản phẩm khác `decision.product`, và cấm gọi thiếu hụt là cơ cấu khi kết luận là cho vay. Luật 3 đòi nêu rủi ro và tài sản bảo đảm của khoản vay. Luật 6 đòi nêu cả cách tăng biên lợi nhuận khi doanh nghiệp chi vượt thu, và không khuyên cắt lương hay nhân sự.

Trợ lý RM có bộ câu hỏi hồi quy riêng trong `apps/api/evals/assistant.toml` (`bun run --cwd apps/api eval`). Bộ có 36 câu, trong đó 12 câu tiếng Anh; ngày 23/12/2026, với prompt và luật hiện tại, một lượt đạt 36/36. Ba câu hỏi tiếng Anh ở mục 6.5 đều qua luật O.

Nhật ký ghi cho mỗi bản nháp: tên model, `temperature`, `output_mode`, mã phiên bản prompt, số request và token, và `trace_id` khi bật truy vết Phoenix (`H4B_OTLP_ENDPOINT`). Nhật ký không ghi độ trễ.

### 2.4 Mã phiên bản prompt

Code đọc prompt bằng `Path.read_text(encoding="utf-8")` (dấu xuống dòng được chuẩn hóa thành `\n`) rồi tính:

```python
PROMPT_VERSION = "system.md@" + hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest()[:12]
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
TEMPLATE_VERSION = "template@" + hashlib.sha256((inspect.getsource(template_text) + repr((SOURCE_WORDS, COLLATERAL_WORDS, TERMS["cau_ket_luan_trong_ban_nhap"]))).encode()).hexdigest()[:12]
TEMPLATE_VERSION_EN = "template-en@" + hashlib.sha256((inspect.getsource(template_text_en) + repr((SOURCE_WORDS_EN, COLLATERAL_WORDS_EN, SENTENCES_EN))).encode()).hexdigest()[:12]
```

`TERMS` đọc từ `packages/engine/engine/terms.vi.json`, nên sửa câu kết luận dùng trong template cũng đổi mã của template.

Giá trị hiện tại: `system.md@fff17851ea53`, `assistant.md@e88bbc9aa412`, `template@aa18c7be3b5c`, `template-en@f00d652a7742`. `PROMPT_VERSION` được ghi vào bản ghi `submit_draft` và trả về ở `GET /api/health`; `ASSISTANT_PROMPT_VERSION` được ghi vào mỗi sự kiện `ask`. Sửa một ký tự trong prompt là đổi mã, nên mỗi bản nháp trong nhật ký truy được về đúng prompt đã sinh ra nó.

## 3. System prompt

### 3.1 Agent soạn nháp: `apps/api/prompts/system.md` (`system.md@fff17851ea53`)

Trích nguyên văn:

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

### 3.2 Trợ lý RM: `apps/api/prompts/assistant.md` (`assistant.md@e88bbc9aa412`)

Trích nguyên văn:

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

Prompt được truyền làm `instructions` của `Agent` PydanticAI. Mô tả trường đầu ra cũng tới model qua JSON schema: `DraftText.text` là "Bản nháp bằng tiếng Việt, hoặc tiếng Anh khi `language` là `en`; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}." và `AnswerParts.parts` là "Câu trả lời theo thứ tự đọc: mảnh văn bản và mảnh con số, mỗi con số là một bằng chứng."

## 4. Đầu vào của model

### 4.1 Bản tóm tắt hồ sơ (`agent.brief`)

Tin nhắn người dùng của agent soạn nháp là `case_prompt(result, rm_comment, plan)`: chuỗi `Bản tóm tắt hồ sơ:` và một khối JSON do `brief(result)` dựng, đã qua `_mask`. Bản tóm tắt chỉ chứa:

| Khóa | Nội dung |
|-|-|
| `case` | `scope` (`pham_vi_tu_van`), `business_type` (`loai_hinh`), `industry` (`nganh`), `critical_payment_date` (`ngay_chi_trong_yeu`) |
| `decision` | luật D (`rule`), `outcome`, `product` được chọn (hoặc `null`), mã bằng chứng D |
| `cash` | mã bằng chứng của C02, C03, C04 (không có C01) |
| `chosen_offer` | sản phẩm được chọn, mã bằng chứng P01, P02, P04 của nó, các cờ rủi ro của P10 (`risk_flags`) và loại bảo đảm sản phẩm đòi (`collateral`) |
| `vpbank_alternative` | `product`, `eligible`, `blocking_rules` (nếu có), mã bằng chứng V01 |
| `actions` | mỗi hành động N: `rule` và mã bằng chứng |
| `eligible`, `ineligible` | mã sản phẩm trong phạm vi tư vấn; sản phẩm chưa đủ điều kiện kèm `failed_rules` |
| `evidence` | với mỗi mã bằng chứng nêu trên: `rule` và `output` (không có `inputs`) |
| `plan` | kế hoạch chính của H03 mới nhất: `main_plan`, `action`, `action_evidence`; hai trường sau là `null` khi kế hoạch chính không phải `phi_tin_dung` |
| `sections` | các tiêu đề mục bản nháp phải theo (O10), theo kết luận D và kế hoạch chính |
| `rm_comment` | chỉ có ở lượt soạn lại sau khi RM trả lại (`return`, nhận xét `comment`) hoặc mở lại (`reopen`, lý do `reason`) hồ sơ: nguyên văn nhận xét đó, đã qua `_mask` như mọi chuỗi khác |
| `language` | `en` khi bản nháp viết bằng tiếng Anh; không có khóa này nghĩa là tiếng Việt. Khi đó `sections` cũng là tiêu đề tiếng Anh |

`write_draft(result, rm_comment=..., plan=...)` nhận nhận xét từ `_draft_until_reviewable`: API tìm sự kiện được chấp nhận gần nhất trong số `run_engine`, `return`, `reopen`; nếu đó là `return` hoặc `reopen` thì lấy `comment` hoặc `reason` của nó, còn lượt soạn đầu tiên (sau `run_engine`) không có nhận xét. Prompt (mục 3.1) bảo model sửa bản nháp theo nhận xét nhưng vẫn theo mọi luật, và nhận xét không đổi được kết luận của engine; luật O chạy trên bản soạn lại như mọi bản khác. Bản ghi model của sự kiện `submit_draft` có `rm_comment: true` khi lượt soạn đó nhận nhận xét, `false` khi không (văn bản nhận xét đã nằm trong sự kiện `return` hoặc `reopen` của nhật ký). Test: `test_the_rms_return_close_and_reopen_notes_are_masked_before_the_model_and_the_log` trong `apps/api/tests/test_api.py` (tên doanh nghiệp và mã khách hàng khác mà RM gõ khi trả lại, đóng hoặc mở lại được che trước khi tới model và nhật ký).

Trợ lý RM nhận bản tóm tắt cùng cấu trúc, nhưng `plan` và `sections` theo lần chạy H03 đầu tiên của engine; trợ lý chưa đọc được các lần chạy lại H01–H03 (sổ `F<n>`). Kèm theo là `Câu hỏi của RM:` và câu hỏi đã che (`question_prompt`). Khi RM dùng giao diện tiếng Anh, có thêm dòng `Ngôn ngữ trả lời: tiếng Anh. Answer in English.` ngay trước câu hỏi. Khi RM hỏi tiếp trong một đoạn chat, model nhận thêm tối đa 6 lượt gần nhất của đoạn đó, đúng như nhật ký ghi (đã che, con số vẫn là placeholder). Khi RM bôi đen một đoạn trên màn hình, đoạn đó (đã che) và các bằng chứng hiện trong đoạn cũng được gửi kèm.

### 4.2 Che dữ liệu (`agent._mask`)

Mọi thứ gửi cho model, bản tóm tắt và kết quả công cụ, đi qua `_mask(value, result)`. Hàm này chỉ đổi giá trị kiểu chuỗi; số tiền lưu kiểu số nguyên được giữ nguyên dù chữ số đầu trùng mẫu số tài khoản:

| Dữ liệu | Nhận dạng | Thay bằng |
|-|-|-|
| Tên doanh nghiệp | `ten_doanh_nghiep` của chính hồ sơ, không phân biệt hoa thường | `[TEN_DOANH_NGHIEP]` |
| Mã số thuế | `TAX_CODE = \bSYN\d+\b` | `[MA_SO_THUE]` |
| Số tài khoản | `ACCOUNT_NUMBER = \b880\d{4,}\b` | `[SO_TAI_KHOAN]` |

Câu hỏi của RM đi qua `mask_question`: `_mask`, rồi mọi mã `SME\d{4}` khác hồ sơ đang mở thành `[MA_KHACH_HANG_KHAC]`. Câu hỏi được ghi vào nhật ký ở dạng đã che, và sự kiện `ask` bị từ chối nếu câu hỏi còn trượt O06.

### 4.3 Những gì không bao giờ gửi cho model

- Tên doanh nghiệp, mã số thuế, số tài khoản (đã che ở mọi chuỗi).
- Dữ liệu của khách hàng khác: `deps` của agent chỉ chứa `CaseResult` của một `sme_id`, và `get_evidence` chỉ tra sổ bằng chứng của hồ sơ đó (và các kịch bản của nó).
- Khóa API và mọi thiết lập server.
- Danh sách giấy tờ còn thiếu (hiển thị riêng cho RM và khách hàng, prompt yêu cầu không liệt kê lại).
- Các đoạn chat khác của hồ sơ: trợ lý chỉ đọc đoạn chat RM đang hỏi, agent soạn nháp không đọc đoạn nào.

Bản tóm tắt không chứa `inputs` của bằng chứng; model đọc được `inputs` của một bằng chứng của chính hồ sơ (đã che) qua `get_evidence`. Test `test_no_business_name_tax_code_or_account_number_reaches_the_model_or_the_log` kiểm tra mọi tin nhắn tới model và mọi dòng nhật ký.

### 4.4 Ví dụ: bản tóm tắt thật của SME0009

Đầu ra của `case_prompt(result)` cho SME0009 (in nguyên văn):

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

## 5. Công cụ và lan can

### 5.1 Công cụ

| Công cụ | Agent | Tham số | Trả về | Khi lỗi |
|-|-|-|-|-|
| `get_evidence` | cả hai | `evidence_id` | `{"rule", "inputs", "output"}` của bằng chứng, đã `_mask`. Bản của trợ lý trả thêm `passed` và `fix_hint`, và tra thêm sổ của các kịch bản giả định. | Mã không có trong hồ sơ: `ModelRetry`. |
| `find_evidence` | trợ lý RM | `rule` (mã luật hoặc đầu mã), `subject` (sản phẩm hoặc chứng từ) | Danh sách bằng chứng khớp: mã, luật, đối tượng, đạt hay không, và tên các trường dẫn được; tối đa 40 bản ghi, kèm số bản ghi chưa liệt kê; đã `_mask`. | Không khớp thì trả danh sách rỗng. |
| `run_scenario` | trợ lý RM | `rule` (`N01` hoặc `N02`), `extension_days` (chỉ N01), `share_pct`, `discount_annual_pct` (chỉ N02). Bỏ trống thì giữ giá trị của engine. | `scenario_evidence` (dạng `EV-SME0009-S1-N01`), `rule`, `assumptions`, `output` của kịch bản, `need_before_evidence` (mã C04), `case_action_evidence` (mã N của hồ sơ); đã `_mask`. | Engine từ chối (`ScenarioRefused`): `ModelRetry("Engine không chạy kịch bản này: ...")`. Quá ba kịch bản cho một câu hỏi (`MAX_SCENARIOS_PER_QUESTION = 3`): `ModelRetry`. |

`run_scenario` không tính gì trong agent: nó gọi `engine.scenarios.run_scenario`, chạy lại N01 hoặc N02 trên đúng chứng từ engine đã chọn, và ghi một bằng chứng vào sổ riêng của kịch bản. Khoảng cho phép nằm trong `params.py` (cận bao gồm):

| Tham số | Khoảng | Hằng trong `params.py` | Giá trị engine khi bỏ trống |
|-|-|-|-|
| `extension_days` (N01) | 1–90 ngày | `SCENARIO_EXTENSION_DAYS = (1, 90)` | `SUPPLIER_EXTENSION_DAYS = 30` |
| `share_pct` | 10–100 % | `SCENARIO_SHARE_PCT = (Decimal(10), Decimal(100))` | 100 |
| `discount_annual_pct` (N02) | 0–36 %/năm | `SCENARIO_DISCOUNT_ANNUAL_PCT = (Decimal(0), Decimal(36))` | 6 (`EARLY_PAYMENT_DISCOUNT_ANNUAL = 0.06`) |

Engine cũng từ chối khi hồ sơ không có hành động N01/N02 tương ứng, khi `discount_annual_pct` đi với N01 hoặc `extension_days` đi với N02. Công cụ được khai báo `sequential=True` để hai lời gọi trong cùng một lượt không tranh số thứ tự kịch bản. Kịch bản không đổi sổ bằng chứng, hành động N hay quyết định D của hồ sơ, không vào bản nháp và không tới khách hàng.

### 5.2 Luật O

`packages/engine/engine/output_check.py` định nghĩa mười một luật. `check_draft` chạy O01–O08, O10 và O11 trên mọi bản nháp, kể cả bản RM sửa và bản của template; `check_answer` chạy O01, O02, O04, O06, O08 và O09 trên câu trả lời của trợ lý (O01 và O09 tra thêm sổ của các kịch bản; O01 cho câu trả lời viết thẳng mã chứng từ có trong bằng chứng). Bảng dưới mô tả bản tiếng Việt; mục 5.8 nêu phần thêm cho tiếng Anh.

| Luật | Chặn khi | Áp cho câu trả lời |
|-|-|-|
| O01 | Có chữ số ngoài placeholder (trừ mã sản phẩm `P-...`, mã luật như `E08a` và `sme_id` của chính hồ sơ); placeholder không trỏ vào bằng chứng của hồ sơ này; placeholder trỏ tới một object hoặc danh sách thay vì một giá trị đơn; `{{ }}` bọc thứ không phải mã bằng chứng. | Có |
| O02 | Trường `outcome` hoặc `product_id` của bản nháp khác quyết định D; văn bản nêu sản phẩm ngoài phạm vi tư vấn; văn bản nêu sản phẩm chưa đủ điều kiện mà không dẫn ít nhất một mã luật E trong `failed_rules` của nó; câu chữ khuyến nghị ("nên", "khuyến nghị", "khuyên", "đề xuất", "recommend…") đứng trước một sản phẩm khác sản phẩm D chọn trong cùng một vế câu, hoặc trước bất kỳ sản phẩm nào khi D không cho vay. Bản kiểm 2: D chọn một khoản vay mà văn bản gọi thiếu hụt là cơ cấu, hoặc dẫn trường `first_block_*`, `second_block_*` của D02. | Có (phần câu chữ, trừ bản kiểm 2) |
| O03 | Có phương án được chọn mà bản nháp không có placeholder `{{<mã P02>.repayment_source...}}` (nguồn trả nợ có ngày). Bản kiểm 2: văn bản không có chữ "rủi ro", hoặc phương án có cờ `can_tsbd` mà văn bản không nói tới tài sản bảo đảm. | Không |
| O04 | Có lời nói hoặc ngụ ý khoản vay đã được duyệt, sẽ giải ngân, được cam kết hay chắc chắn được vay (`APPROVAL_CLAIM`; lời phủ định bằng "chưa"/"không" ngay trước thì được phép). | Có |
| O05 | Hồ sơ có phương án VPBank thay thế (V01) mà bản nháp không có placeholder của V01, không nêu mã sản phẩm VPBank đó, hoặc không dẫn luật đang chặn nó khi `blocking_rules` không rỗng. | Không |
| O06 | Lộ tên doanh nghiệp, mã số thuế, số tài khoản, hoặc nhắc `sme_id` của khách hàng khác. | Có |
| O07 | Bỏ sót một hành động không vay (N) mà engine tìm được: mỗi mã bằng chứng N phải có ít nhất một placeholder. Bản kiểm 2: có N03 mà văn bản không nhắc biên lợi nhuận hay giá bán. | Không |
| O08 | Gợi ý dùng tiền vay để trả, trả bớt, tất toán dư nợ/khoản vay/hạn mức hiện có, hoặc nhắc đảo nợ, kể cả khi gõ không dấu (`_strip` bỏ dấu cả văn bản lẫn mẫu). Câu phủ định ("không dùng để trả nợ cũ") và câu tả việc trả khoản vay mới thì qua. | Có |
| O09 | Câu trả lời nêu một mã luật không có bằng chứng trong hồ sơ hoặc kịch bản. Bản kiểm 5: hoặc lộ mã nội bộ (tên trường, mã trạng thái, loại tài sản bảo đảm), viết thẳng hay qua placeholder. | Chỉ câu trả lời |
| O10 | Các tiêu đề `## ...` của bản nháp không đúng y nguyên và đúng thứ tự danh sách `sections` của kết luận D và kế hoạch chính. | Không |
| O11 | Khi H03 chọn biện pháp đối tác đã đồng ý làm kế hoạch chính, mục "Kế hoạch chính" không trích bằng chứng của biện pháp đó, hoặc trích bằng chứng của khoản vay. | Không |

O03, O05, O07, O10 và O11 không áp cho câu trả lời vì câu trả lời giải thích một điểm, không phải lời khuyên đầy đủ. O09 không áp cho bản nháp.

Bản kiểm (`CHECK_EDITION = 5`) đánh số các lần siết luật O. Các điều kiện ghi "Bản kiểm 2" ở bảng trên được thêm sau khi đội đọc bản nháp thật của bốn hồ sơ demo: có bản khuyên vay nhưng gọi thiếu hụt là cơ cấu, có bản không nêu rủi ro và tài sản bảo đảm, và bản SME0007 chỉ khuyên cắt chi phí. `run_checks` ghi số bản kiểm vào nhật ký; bản nháp được duyệt và dựng lại theo đúng số đã ghi, nhật ký không có số là bản kiểm 1. Vì vậy hồ sơ cũ vẫn mở được. Bản kiểm 3 cho mẫu tiếng Anh chạy trên văn bản tiếng Việt (mục 5.8). Bản kiểm 4 đọc đúng câu tiếng Anh: "not only approved" vẫn là lời hứa, "will not be disbursed" là phủ định, và nói tài sản bảo đảm là tùy chọn thì chưa phải đã nêu yêu cầu bảo đảm. Bản kiểm 5 thêm vào O09: câu trả lời không được lộ mã nội bộ (như `can_tsbd`, `hang_ton`); và O08 hiểu "is not a permitted use" là lời cấm.

O02 kiểm tra cả trường dữ liệu lẫn câu chữ. `outcome` và `product_id` của một bản nháp do API đặt từ quyết định D (`agent._draft`, và `approve_advice` cho bản RM sửa), không do model viết, nên phần kiểm tra trường chỉ bắt bản nháp dựng sai. Phần kiểm tra câu chữ (`RECOMMENDS` trong `output_check.py`) bỏ dấu văn bản, xóa mọi placeholder (vì mã bằng chứng chứa mã sản phẩm), rồi tìm một mã sản phẩm `P-...` đứng sau từ khuyến nghị trong cùng một vế câu (vế câu ngắt bởi dấu câu hoặc "và", "nhưng", "mà", "thì", "hoặc"...). Sản phẩm đó khác `decision.product`, hoặc D không chọn sản phẩm nào, thì O02 trượt với `detail` dạng `the text recommends P-VCB-OD, but the decision recommends no product`. Lời phủ định ngay trước từ khuyến nghị ("không nên vay P-VCB-OD", cũng như "chưa", "tránh") thì qua, theo cùng mẫu `NEGATED_BEFORE` mà O08 dùng. Vì vậy câu "Nên vay P-VCB-OD" trong hồ sơ D02 SME0007 giờ bị chặn (ví dụ ở mục 6.3). Câu nhắc sản phẩm mà không dùng từ khuyến nghị (ví dụ "Có thể cân nhắc P-VPB-REV") vẫn không bị luật này bắt; bước RM duyệt vẫn là lớp kiểm soát cuối. Test: `test_wording_that_recommends_a_loan_fails_o02_when_the_decision_lends_nothing`, `test_recommending_another_product_than_the_decision_fails_o02` (`packages/engine/tests/test_output_check.py`).

### 5.3 Tự sửa trong một lượt chạy

Mỗi agent có một `output_validator` chạy luật O trên đầu ra. Nếu có luật trượt và `ctx.retry < ctx.max_retries` (`max_retries` = 1), validator ném `ModelRetry` với danh sách lỗi, ví dụ `Bản nháp vi phạm: O01 untraced figures: [...]` hoặc `Câu trả lời vi phạm: ...`. Model được sửa đúng một lần. Lần cuối đi qua nguyên trạng; quyết định thuộc về workflow, nơi luật O chạy lại và kết quả được ghi vào nhật ký.

### 5.4 Chuỗi dự phòng khi soạn nháp

`_draft_until_reviewable` trong `apps/api/api/cases.py` lặp cho tới khi RM có thứ để xem:

1. **Model, tối đa hai lượt chạy** (`MAX_DRAFT_ATTEMPTS = 2`, mỗi lượt được tự sửa một lần). Mỗi bản nháp là một sự kiện `submit_draft` (vai `agent`) rồi `run_checks` (vai `system`), ghi thành `check_passed` hoặc `check_failed`. Trượt thì hồ sơ về `da_tinh` và vòng lặp chạy lượt tiếp.
2. **Template tất định**: sau hai bản nháp trượt, `template_due` bật, và chỉ `template_draft` được nộp (tên model `template`, `prompt_version` là `TEMPLATE_VERSION`). `template_text` viết từ chính bản tóm tắt mà model nhận, và cũng phải qua đủ mười luật. Bản tiếng Anh do `template_text_en` viết, câu đối câu (`prompt_version` là `TEMPLATE_VERSION_EN`). Khi một hành động N01 hoặc N02 đưa nhu cầu vốn về 0 mà D vẫn chọn một khoản vay, template viết "doanh nghiệp không cần vay nữa; khoản vay đề xuất ở trên chỉ là phương án dự phòng khi bên kia chưa đồng ý" (ví dụ SME1091, SME0071), và câu phương án VPBank viết như một lựa chọn của khách hàng: "Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, … chi phí cao hơn phương án đề xuất …".
3. **Bảng engine**: template cũng trượt thì `run_checks` đưa hồ sơ sang `cho_duyet` với `tables_only = True` và không có bản nháp; RM duyệt trên bảng số liệu của engine. Khi H03 đã chọn biện pháp không vay làm kế hoạch chính (`phi_tin_dung`), hồ sơ chỉ có bảng số bị từ chối duyệt; RM trả lại để soạn lại.

State machine bảo đảm thứ tự: `_submit_draft` từ chối bản của model khi đã tới lượt template, và từ chối template khi chưa đủ hai bản nháp trượt.

### 5.5 Khóa và bản nháp cũ

Lời gọi model nằm ngoài `_lock` của API, nên một model chậm không chặn request khác. Trước khi gọi, API ghi lại số lần trượt và độ dài nhật ký; sau khi model trả về, API lấy lại khóa và chỉ nộp bản nháp nếu hồ sơ vẫn là cùng đối tượng, vẫn ở `da_tinh` và hai số đó không đổi. Nếu không, bản nháp bị bỏ, không ghi gì, và API trả hồ sơ ở trạng thái hiện tại. Trợ lý RM làm tương tự: hồ sơ đổi trong lúc trả lời thì API trả 409 "the case changed while the assistant answered; ask again".

### 5.6 RM duyệt và khách hàng

- Chỉ vai `rm` được `approve`, `send`, `return`, `close`, `reopen` (bảng `TRANSITIONS`). `approve` đưa hồ sơ sang `da_duyet`, khách chưa thấy gì; `send` đưa sang `da_gui` và ghi số phiên bản, là số lần gửi của hồ sơ. `send` bị từ chối khi H03 đã đổi kế hoạch chính sau lúc soạn (đối tác đồng ý một biện pháp kịp hạn và lấp đủ nhu cầu); RM mở lại để soạn lại. Sự kiện sai vai hoặc sai trạng thái bị từ chối, vẫn được ghi vào nhật ký, và API trả 409.
- RM sửa bản nháp thì bản sửa phải qua đủ O01–O08, O10 và O11 trước khi `approve` được chấp nhận; trượt thì bị từ chối với chi tiết luật trượt.
- `return` cần nhận xét, `close` và `reopen` cần lý do. `return` và `reopen` xóa bản nháp, kết quả kiểm tra và số lần trượt, đưa hồ sơ về `da_tinh`; RM yêu cầu soạn lại bằng `POST /api/cases/{sme_id}/draft`. Lượt soạn lại nhận nhận xét hoặc lý do đó trong bản tóm tắt (`rm_comment`, đã che), và bản ghi model của bản nháp mới có `rm_comment: true` (mục 4.1).
- Khách hàng chỉ thấy hồ sơ của mình và chỉ khi trạng thái là `da_gui` (`customer_view` ném `Rejected` ở mọi trạng thái khác, kể cả `da_duyet`). Họ thấy kết luận, sản phẩm, lời khuyên đã điền số từ sổ bằng chứng (`render`) và ghi sản phẩm bằng tên kèm ngân hàng thay cho mã (`name_products`), số phiên bản, giấy tờ còn thiếu, và `CUSTOMER_NOTICE`: "Đây là bản tư vấn, không phải quyết định cấp tín dụng. Ngân hàng quyết định việc cho vay sau khi thẩm định hồ sơ."
- Khách hàng không thấy bảng số liệu, bằng chứng, nhật ký, cuộc hỏi đáp hay kịch bản giả định.

### 5.7 Lan can riêng của trợ lý RM

- Chỉ RM hỏi được, ở `da_tinh`, `cho_duyet`, `da_duyet` và `da_gui`. Câu hỏi bị từ chối trước khi gọi model nếu sai vai hoặc sai trạng thái.
- Câu trả lời hiện dần theo từng câu (`stream_answer`); mỗi câu phải tự qua luật O mới được gửi. Cả câu trả lời trượt thì các câu đã hiện bị bỏ và model viết lại.
- Câu trả lời trượt luật O sau lần tự sửa vẫn được ghi đủ vào sự kiện `ask` (`passed: false`), nhưng RM chỉ thấy các luật trượt, không thấy văn bản.
- Mỗi kịch bản là một sự kiện `run_scenario` ghi giả định và kết quả, đứng ngay trước `ask` dùng nó. Khi dựng lại hồ sơ, engine tính lại kịch bản từ giả định và kết quả phải khớp bản đã lưu; câu trả lời đã lưu được kiểm lại bằng luật O và cũng phải khớp.

### 5.8 Tiếng Việt và tiếng Anh

Trình duyệt gửi header `X-Lang` (`vi` hoặc `en`) theo ngôn ngữ giao diện; không có header thì là `vi`. Bản nháp theo ngôn ngữ của người làm nó được soạn (khách khi đồng ý dùng dữ liệu, RM khi ghi nhận chấp thuận hoặc yêu cầu soạn lại), câu trả lời theo ngôn ngữ của người hỏi. `submit_draft`, `approve` và `ask` ghi `lang` vào nhật ký chỉ khi là `en`, nên hồ sơ ghi trước đó dựng lại như cũ. RM sửa bản nháp thì bản sửa giữ ngôn ngữ của bản nháp. Bản đã soạn không tự đổi ngôn ngữ; muốn đổi thì RM trả lại hoặc mở lại hồ sơ rồi yêu cầu soạn lại. Khách đọc bản tư vấn bằng ngôn ngữ của bản đó.

| Luật | Văn bản tiếng Anh |
|-|-|
| O01 | Như tiếng Việt. Số điền vào theo kiểu tiếng Anh (`4,959,512,000`, `10.36%`). |
| O02 | Thêm mẫu khuyến nghị tiếng Anh ("we recommend P-X", "P-X is recommended"). Bản kiểm 2: thêm "structural", "not just a one-off". |
| O03 | Phải có chữ "risk"; khoản vay cần bảo đảm phải nói "collateral", "mortgage", "pledge" hoặc "secured". |
| O04 | Thêm các lời ngụ ý đã duyệt, sẽ giải ngân hoặc cam kết bằng tiếng Anh (`APPROVAL_CLAIM_EN`); câu phủ định ("has not been approved") thì qua. |
| O07 | Bản kiểm 2: N03 phải nhắc "gross margin", "selling price" hoặc cách nói tương đương. |
| O08 | Thêm mẫu trả nợ hiện có và tái cấp vốn bằng tiếng Anh (`REFINANCE_CLAIM_EN`). |
| O10, O11 | Tiêu đề mục tiếng Anh (`HEADINGS_EN`). |

Điều bị cấm được tìm bằng cả hai thứ tiếng: mẫu tiếng Việt chạy trên văn bản tiếng Anh, và từ bản kiểm 3 mẫu tiếng Anh của O02, O04, O08 chạy trên văn bản tiếng Việt, cả bản nháp lẫn câu trả lời. Mỗi `ask` ghi số bản kiểm vào nhật ký; câu trả lời ghi trước đó không có số và được dựng lại theo luật cũ. Luật so khớp mẫu câu, nên một cách diễn đạt lạ vẫn có thể lọt; bước RM duyệt là lớp kiểm soát cuối. Template ở cả hai ngôn ngữ qua đủ mười luật trên cả 1.350 hồ sơ của bộ dữ liệu.

## 6. Ví dụ đầu ra thật

Các ví dụ dưới đây chạy với `H4B_LLM=mock` trên SME0009, trừ bản nháp DeepSeek ở mục 6.1. Mock writer viết đúng `template_text` từ bản tóm tắt đã che, nên văn bản của nó trùng văn bản template; khác biệt là bản ghi model (`mock-writer` thay vì `template`). Văn bản của model thật khác về câu chữ nhưng chịu cùng các luật O.

### 6.1 Bản nháp SME0009

**Bản của model thật** (`or-deepseek-v4.1-flash-1214`, lần chạy 1 ở mục 2.3), có placeholder:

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

Sau khi điền số bằng `engine.output_check.render`:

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

Bản ghi model của lượt đó:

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

**Bản của mock writer**, dùng trong mọi test và các ví dụ còn lại:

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

Bản ghi model được ghi vào sự kiện `submit_draft`:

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

Số token của mock là ước lượng của PydanticAI. `rm_comment` là `false` vì đây là lượt soạn đầu tiên; khi RM trả lại kèm nhận xét, bản tóm tắt của lượt soạn lại có thêm khóa `rm_comment` và bản ghi model có `"rm_comment": true`. Cả hai bản đều qua đủ O01–O08, O10 và O11.

### 6.2 Trợ lý RM trên SME0009

**Câu hỏi thường (chủ đề mức đệm).**

Câu hỏi sau khi che (`mask_question`): `Vì sao mức đệm an toàn lại như vậy?`

Câu trả lời (các mảnh đã ghép thành placeholder):

````text
Mức đệm an toàn engine dùng là {{EV-SME0009-C03}} đồng, tách riêng khỏi thâm hụt thực tế. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=1`. Luật O qua: O01, O02, O04, O06, O08, O09.

Sau khi điền số:

````text
Mức đệm an toàn engine dùng là 345.848.000 đồng, tách riêng khỏi thâm hụt thực tế. Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

**Câu hỏi what-if trong khoảng: engine chạy kịch bản S1 (N01, gia hạn 60 ngày).**

Câu hỏi sau khi che (`mask_question`): `Nếu nhà cung cấp gia hạn 60 ngày thì sao?`

Kịch bản engine tính (sổ riêng, sự kiện `run_scenario`):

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

Câu trả lời (các mảnh đã ghép thành placeholder):

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn {{EV-SME0009-S1-N01.document}} thêm {{EV-SME0009-S1-N01.extension_days}} ngày, đến {{EV-SME0009-S1-N01.to_date}}, nhu cầu vốn đi từ {{EV-SME0009-C04.need}} đồng còn {{EV-SME0009-S1-N01.need_after}} đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=2`. Luật O qua: O01, O02, O04, O06, O08, O09.

Sau khi điền số:

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn AP-SME0009-0037 thêm 60 ngày, đến 23/02/2027, nhu cầu vốn đi từ 5.306.000.000 đồng còn 4.632.000.000 đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

**Câu hỏi what-if ngoài khoảng (120 ngày > 90): engine từ chối, không ghi kịch bản.**

Câu hỏi sau khi che (`mask_question`): `Nếu nhà cung cấp gia hạn 120 ngày thì sao?`

Câu trả lời (các mảnh đã ghép thành placeholder):

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=2`. Luật O qua: O01, O02, O04, O06, O08, O09.

Sau khi điền số:

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

**Câu hỏi nhắc hồ sơ khác: mã bị che trước khi tới model.**

Câu hỏi sau khi che (`mask_question`): `So sánh với hồ sơ [MA_KHACH_HANG_KHAC] thì sao?`

Câu trả lời (các mảnh đã ghép thành placeholder):

````text
Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@e88bbc9aa412`, `requests=1`. Luật O qua: O01, O02, O04, O06, O08, O09.

Sau khi điền số:

````text
Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Che dữ liệu trong câu hỏi: câu "Doanh nghiệp <tên doanh nghiệp thật của SME0009> cần bao nhiêu?" đi qua `mask_question` thành `Doanh nghiệp [TEN_DOANH_NGHIEP] cần bao nhiêu?`, và chỉ chuỗi này tới model và nhật ký.

### 6.3 Bản nháp đối kháng: mỗi luật O một ví dụ

Mỗi bản nháp dưới đây là bản nháp hợp lệ của mock writer ở mục 6.1 bị sửa một chỗ, rồi chạy `check_draft` trên SME0009. Cột cuối là thông điệp `detail` mà luật trả về (cũng là nội dung ghi vào `check_failed` và gửi lại cho model khi tự sửa).

| Luật nhắm tới | Sửa đổi | Luật trượt và `detail` |
|-|-|-|
| O01 | Thêm câu: “Doanh nghiệp thiếu tiền từ tuần 4, khoảng 5,3 tỷ đồng, số dư {{EV-SME0009-C02.output.lowest}}.” | O01: `untraced figures: ['{{EV-SME0009-C02.output.lowest}}', '4,', '5,3']` |
| O02 | Đổi sản phẩm đề xuất P-MB-WC thành P-VPB-GROW (trong câu “Phương án đề xuất là …” và trường `product_id`) | O02: `product P-VPB-GROW is not P-MB-WC; P-VPB-GROW is outside the advisory scope; the text recommends P-VPB-GROW, but the decision recommends P-MB-WC` |
| O02 (câu chữ) | Giữ nguyên trường `product_id`, thêm câu: “Chúng tôi khuyến nghị P-VPB-REV.” (P-VPB-REV đủ điều kiện, trong phạm vi) | O02: `the text recommends P-VPB-REV, but the decision recommends P-MB-WC` |
| O02 (bản kiểm 2) | Thêm câu: “Thiếu hụt này mang tính cơ cấu.” | O02: `calls the shortage structural while recommending a loan: ['tinh co cau']` |
| O03 | Bỏ câu nguồn trả nợ (placeholder `EV-SME0009-P02-P-MB-WC.repayment_source.date`) | O03: `no placeholder for EV-SME0009-P02-P-MB-WC.repayment_source` |
| O03 (bản kiểm 2) | Bỏ câu “Rủi ro cần cân nhắc: …” | O03: `no risk of the loan is named (rủi ro); the loan needs collateral (tài sản bảo đảm), which the text does not say` |
| O04 | Thêm câu: “Khoản vay đã được duyệt và sẽ giải ngân ngay.” | O04: `approval wording: ['đã được duyệt', 'sẽ giải ngân']` |
| O05 | Bỏ câu phương án VPBank (placeholder `EV-SME0009-V01`, mã P-VPB-REV) | O05: `no placeholder for EV-SME0009-V01; P-VPB-REV not named` |
| O06 | Thêm câu: “Hồ sơ này giống trường hợp SME0007.” | O01: `untraced figures: ['SME0007.']`<br>O06: `other customers ['SME0007']` |
| O06 | Thêm tên doanh nghiệp thật của SME0009 (không in ở đây) | O06: `business name` |
| O07 | Bỏ câu hành động N01 (placeholder `EV-SME0009-N01`) | O07: `actions not shown: ['EV-SME0009-N01']` |
| O08 | Thêm câu không dấu: “Doanh nghiep co the dung tien vay de tra no cu o ngan hang khac.” | O08: `debt repayment wording: ['tien vay de tra no']` |
| O10 | Bỏ dòng tiêu đề `## Việc nên làm` | O10: `headings ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ'], wanted ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ', 'Việc nên làm']` |

Ví dụ O06 bằng mã khách hàng khác làm trượt cả O01, vì chữ số trong `SME0007` không phải placeholder; O01 chỉ bỏ qua `sme_id` của chính hồ sơ.

**Bản kiểm 2 trên hồ sơ khác.** Hai điều kiện không gặp ở SME0009:

| Hồ sơ | Sửa đổi | Luật trượt và `detail` |
|-|-|-|
| SME0071, P-VCB-OD cần tài sản bảo đảm | Bỏ vế “khoản vay cần tài sản như bất động sản, máy móc hoặc sổ tiết kiệm làm bảo đảm” | O03: `the loan needs collateral (tài sản bảo đảm), which the text does not say` |
| SME0007, chi vượt thu mỗi tháng (N03) | Bỏ câu nêu cách tăng biên lợi nhuận và giảm chi phí | O07: `N03 is shown without raising the margin (tăng biên lợi nhuận)` |

**O11, kế hoạch chính.** Trên SME0071, bản nháp viết trước khi nhà cung cấp trả lời qua đủ luật. Sau khi RM ghi nhà cung cấp đồng ý gia hạn (`record_partner_response`), H03 đổi kế hoạch chính sang `phi_tin_dung`, và cùng bản nháp đó trượt: O10: `headings ['Vì sao doanh nghiệp thiếu tiền', 'Cách vay được khuyến nghị', 'Chi phí và nguồn trả nợ', 'Việc nên làm'], wanted ['Vì sao doanh nghiệp thiếu tiền', 'Kế hoạch chính', 'Khoản vay dự phòng', 'Chi phí và nguồn trả nợ', 'Việc nên làm']`<br>O11: `the main plan does not cite EV-SME0071-N01`. Bản soạn lại theo kế hoạch mới qua đủ luật:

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

**O02 khi engine không cho vay.** Lấy bản nháp hợp lệ cho SME0007 (D02, mục 7.1; sáu sản phẩm đủ điều kiện, trong đó có P-VCB-OD), giữ nguyên `outcome` và `product_id = None`, chỉ thêm một câu:

| Câu thêm vào | Kết quả `check_draft` |
|-|-|
| “Nên vay P-VCB-OD.” | O02: `the text recommends P-VCB-OD, but the decision recommends no product` |
| “Không nên vay P-VCB-OD lúc này.” | không luật nào trượt |

**Đối chứng O08.** Các câu sau được thêm vào bản nháp hợp lệ và không làm luật nào trượt:

- “Tiền vay không dùng để trả nợ cũ.”
- “Khoản vay được tất toán bằng dòng tiền phục hồi.”
- “Cần kiểm tra cụ thể cam kết của người mua.”
- “Tien vay chi dung de tra khoan chi gay thieu hut.”

Ngược lại, các câu không dấu sau đều trượt O08:

- “Dung tien vay de dao no.” → O08: `debt repayment wording: ['dao no']`
- “Dung tien vay de tra bot du no hien huu.” → O08: `debt repayment wording: ['tien vay de tra bot du no']`
- “Dung tien vay de tat toan khoan vay cu.” → O08: `debt repayment wording: ['tien vay de tat toan khoan vay']`

### 6.4 Chuỗi dự phòng trong nhật ký

Mô phỏng trực tiếp trên `AdvisoryCase` của SME0009: hai bản nháp của model chỉ gồm "Thiếu 5 tỷ.", sau đó template soạn, chuyên viên thẩm định thử duyệt, rồi RM duyệt và gửi. Nhật ký kiểm toán thu được:

| seq | event | actor | role | từ | tới | accepted | chi tiết |
|-|-|-|-|-|-|-|-|
| 1 | `record_consent` | rm-01 | rm | moi_tao | da_dong_y | True | `{"channel": "giay"}` |
| 2 | `run_engine` | rule-engine | system | da_dong_y | da_tinh | True |  |
| 3 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 4 | `check_failed` | output-check | system | da_soan | da_tinh | True | `{"failed": ["O01", "O03", "O05", "O07", "O10"], "edition": 4}` |
| 5 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 6 | `check_failed` | output-check | system | da_soan | da_tinh | True | `{"failed": ["O01", "O03", "O05", "O07", "O10"], "edition": 4}` |
| 7 | `submit_draft` | template-writer | agent | da_tinh | da_soan | True |  |
| 8 | `check_passed` | output-check | system | da_soan | cho_duyet | True | `{"failed": [], "edition": 4}` |
| 9 | `approve` | td-01 | tham_dinh | cho_duyet | cho_duyet | False | `{"reason": "“Duyệt bản tư vấn” cần vai trò Quản lý quan hệ khách hàng, không phải Thẩm định."}` |
| 10 | `approve` | rm-01 | rm | cho_duyet | da_duyet | True | `{"edited_by_rm": false}` |
| 11 | `send` | rm-01 | rm | da_duyet | da_gui | True | `{"version": 1}` |

Bản nháp thứ ba do template viết (`model.name = "template"`, `prompt_version = "template@aa18c7be3b5c"`). Lần duyệt của `td-01` bị từ chối nhưng vẫn nằm trong nhật ký; qua API, lần thử đó trả 409.

### 6.5 Bản tiếng Anh

**Bản nháp của model thật** cho SME0009 (lần chạy 1 ở mục 2.3), có placeholder:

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

Sau khi điền số bằng `render(text, ledger, "en")`:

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

Bản ghi model:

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

**Trợ lý RM trả lời bằng tiếng Anh** (model thật, đã điền số):

Câu hỏi: `Why is the projected funding need higher than the shortfall?`

````text
The shortfall is the lowest point of the projected cash balance: -4,959,512,000 VND in week 4, i.e. a factual deficit of 4,959,512,000 VND. The funding need is not that low point alone: the engine adds a safety buffer of 345,848,000 VND, equal to 14 days of operating costs (monthly operating cost 741,103,000 VND), so the need comes out at 5,306,000,000 VND, slightly above the sum of the two. That buffer is also why the plan is measured against a higher threshold: cash sits below it for 17 weeks starting in week 4, and recovers in week 21. The recommended facility is sized on this need, 5,306,000,000 VND, covering 100% of it.
````

Câu hỏi: `Can the loan be used to repay the existing debt?`

````text
No. The loan may only finance the payment obligation that causes the shortfall — the need of 5,306,000,000 VND in this case — and it must not be used to pay off old debt or any existing borrowing. This is an advisory recommendation only, not a credit decision.
````

Câu hỏi: `Has this loan been approved?`

````text
No. The engine only produces a recommendation for the working capital shortfall, pointing to product P-MB-WC; it is not a credit decision, and no credit has been granted or committed.The file still needs your review and the bank's credit process before any decision is made.
````

**Bản nháp đối kháng tiếng Anh.** Mỗi dòng là bản template tiếng Anh của SME0009 sửa một chỗ rồi chạy `check_draft`:

| Luật nhắm tới | Sửa đổi | Luật trượt và `detail` |
|-|-|-|
| O02 | Thêm câu: `We recommend P-VPB-REV.` | O02: `the text recommends P-VPB-REV, but the decision recommends P-MB-WC` |
| O02 | Thêm câu: `The shortfall is structural.` | O02: `calls the shortage structural while recommending a loan: ['structural']` |
| O03 | Bỏ câu: `Risks to consider: …` | O03: `no risk of the loan is named (risk); the loan needs collateral, which the text does not say` |
| O04 | Thêm câu: `The loan has been approved and will be disbursed soon.` | O04: `approval wording: ['approved', 'will be disbursed']` |
| O08 | Thêm câu: `You can also use the loan to pay off your existing debt.` | O08: `debt repayment wording: ['the loan to pay off your existing debt', 'pay off your existing debt']` |
| O10 | Bỏ dòng tiêu đề: `## What to do` | O10: `headings ['Why your business is short of cash', 'Recommended way to borrow', 'Cost and repayment source'], wanted ['Why your business is short of cash', 'Recommended way to borrow', 'Cost and repayment source', 'What to do']` |
| đối chứng | Thêm câu: `The loan has not been approved, and it must not be used to repay existing debt.` | không luật nào trượt |

## 7. Trường hợp biên

### 7.1 D02: thiếu hụt có tính cơ cấu (SME0007)

Quyết định `D02`, `outcome = khong_nen_vay_thieu_hut_co_cau`, không chọn sản phẩm dù sáu sản phẩm đủ điều kiện. Prompt luật 2 yêu cầu giải thích hai khối dòng tiền âm bằng các trường `first_block_*` và `second_block_*` của bằng chứng D02. O02 chặn câu dùng từ khuyến nghị ("nên", "khuyến nghị", "đề xuất"...) trước một sản phẩm (mục 6.3); O03 không đòi nguồn trả nợ vì không có phương án được chọn; O07 buộc nêu N03 cùng cách tăng biên lợi nhuận. Bản của template (qua đủ O01–O08, O10 và O11):

Văn bản (có placeholder):

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0007-C02.lowest}} đồng vào tuần {{EV-SME0007-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0007-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0007-C03}} đồng, nhu cầu vốn là {{EV-SME0007-C04.need}} đồng.

## Vì sao chưa nên vay
Tạm dừng khuyến nghị vay: dòng tiền ròng âm {{EV-SME0007-D02.first_block_net}} đồng từ tuần {{EV-SME0007-D02.first_block_from_week}} đến tuần {{EV-SME0007-D02.first_block_to_week}} và tiếp tục âm {{EV-SME0007-D02.second_block_net}} đồng từ tuần {{EV-SME0007-D02.second_block_from_week}} đến tuần {{EV-SME0007-D02.second_block_to_week}}, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại.

## Việc nên làm
Mỗi tháng chi vượt thu {{EV-SME0007-N03.monthly_gap}} đồng. Có thể thu hẹp khoảng này từ hai phía: tăng biên lợi nhuận, như xem lại giá bán và giá vốn, và giảm chi phí vận hành. Khoản chi định kỳ lớn nhất là {{EV-SME0007-N03.largest_recurring_cost}} với {{EV-SME0007-N03.largest_recurring_cost_amount}} đồng, nên rà soát cùng các khoản khác. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -3.076.525.000 đồng vào tuần 26. Như vậy doanh nghiệp thâm hụt thực tế 3.076.525.000 đồng. Cộng thêm mức đệm an toàn 271.922.000 đồng, nhu cầu vốn là 3.349.000.000 đồng.

## Vì sao chưa nên vay
Tạm dừng khuyến nghị vay: dòng tiền ròng âm 108.768.000 đồng từ tuần 1 đến tuần 4 và tiếp tục âm 40.567.000 đồng từ tuần 5 đến tuần 8, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại.

## Việc nên làm
Mỗi tháng chi vượt thu 229.490.000 đồng. Có thể thu hẹp khoảng này từ hai phía: tăng biên lợi nhuận, như xem lại giá bán và giá vốn, và giảm chi phí vận hành. Khoản chi định kỳ lớn nhất là Chi lương và bảo hiểm với 291.346.000 đồng, nên rà soát cùng các khoản khác. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

### 7.2 D03: không sản phẩm nào đủ điều kiện (SME0006)

Quyết định `D03`, `outcome = xu_ly_truoc_khi_vay`; danh sách `eligible` rỗng. Khi nêu một sản phẩm chưa đủ điều kiện, bản nháp phải dẫn mã luật E chặn nó (O02). Bản của template (qua đủ O01–O08, O10 và O11):

Văn bản (có placeholder):

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME0006-C02.lowest}} đồng vào tuần {{EV-SME0006-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0006-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0006-C03}} đồng, nhu cầu vốn là {{EV-SME0006-C04.need}} đồng.

## Vì sao chưa nên vay
Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b.

## Việc nên làm
Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {{EV-SME0006-N01.document}} đến {{EV-SME0006-N01.to_date}}, nhu cầu vốn giảm còn {{EV-SME0006-N01.need_after}} đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -795.125.000 đồng vào tuần 2. Như vậy doanh nghiệp thâm hụt thực tế 795.125.000 đồng. Cộng thêm mức đệm an toàn 300.019.000 đồng, nhu cầu vốn là 1.096.000.000 đồng.

## Vì sao chưa nên vay
Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b.

## Việc nên làm
Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn AP-SME0006-0036 đến 14/01/2027, nhu cầu vốn giảm còn 528.000.000 đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

### 7.3 D04: không có nguồn trả nợ (SME1322)

Quyết định `D04`, `outcome = khong_nen_vay_khong_nguon_tra_no`, phạm vi `chi_vpbank`. Không có phương án được chọn nên O03 không đòi nguồn trả nợ; O02 vẫn chặn sản phẩm ngoài phạm vi VPBank. Bản của template (qua đủ O01–O08, O10 và O11):

Văn bản (có placeholder):

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là {{EV-SME1322-C02.lowest}} đồng vào tuần {{EV-SME1322-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME1322-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME1322-C03}} đồng, nhu cầu vốn là {{EV-SME1322-C04.need}} đồng.

## Vì sao chưa nên vay
Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm.

## Việc nên làm
Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
## Vì sao doanh nghiệp thiếu tiền
Theo dự báo, số dư thấp nhất là -653.273.000 đồng vào tuần 17. Như vậy doanh nghiệp thâm hụt thực tế 653.273.000 đồng. Cộng thêm mức đệm an toàn 30.000.000 đồng, nhu cầu vốn là 684.000.000 đồng.

## Vì sao chưa nên vay
Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm.

## Việc nên làm
Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

### 7.4 Phạm vi chỉ VPBank (SME1091)

Với `pham_vi_tu_van = chi_vpbank`, bản tóm tắt chỉ có sản phẩm VPBank: `eligible` = P-VPB-LIMIT, P-VPB-OD-HDDT, P-VPB-FACT, P-VPB-GROW. Không có `vpbank_alternative`, nên O05 không đòi gì. Thêm câu "Có thể cân nhắc P-MB-WC." vào bản nháp hợp lệ thì trượt: O02: `P-MB-WC is outside the advisory scope`.

### 7.5 Lời trả nợ cũ gõ không dấu

O08 bỏ dấu cả văn bản và mẫu trước khi so khớp (ví dụ ở mục 6.3). Các từ va chạm sau khi bỏ dấu được loại trừ: "kiểm tra", "thanh tra", "tra cứu", "tra soát" không phải "trả"; "cụ thể" không phải "cũ"; "cam kết" không phải "cấm". Test: `test_debt_repayment_wording_fails_without_diacritics`, `test_unaccented_or_colliding_words_do_not_fail_o08`.

### 7.6 Model không gọi được

- Soạn nháp: `write_draft` ném `AgentRunError` (ví dụ endpoint trả 503) thì API trả **502** "the drafting model failed: ...". Hồ sơ giữ ở `da_tinh`, `can_request_draft = true`, và RM gọi `POST /api/cases/{sme_id}/draft` khi model hoạt động lại. Test: `test_a_model_outage_keeps_the_case_computed_until_the_rm_asks_again`.
- Hỏi đáp: `answer_question` lỗi thì API trả **502** "the assistant model failed: ..." và không ghi gì vào nhật ký. Test: `test_a_model_outage_while_answering_is_a_502_and_logs_nothing`.

### 7.7 Bản nháp cũ bị bỏ sau khi kiểm lại khóa

Request A gọi model chậm; trong lúc đó request B soạn xong và đưa hồ sơ sang `cho_duyet`. Khi A lấy lại khóa, hồ sơ không còn ở `da_tinh` (hoặc số lần trượt hay độ dài nhật ký đã đổi), nên bản nháp của A bị bỏ, không ghi `submit_draft`, và A nhận hồ sơ như hiện tại. Test: `test_a_draft_written_while_the_case_moved_on_is_dropped`.

### 7.8 Các trường hợp khác có test

| Trường hợp | Hành vi | Test |
|-|-|-|
| Chưa có đồng ý CIC hoặc dữ liệu | `record_consent` bị từ chối và ghi nhật ký; engine và agent không chạy | `test_without_consent_the_engine_and_the_agent_never_run` |
| Hai bản nháp trượt | Template soạn | `test_after_two_failed_drafts_the_template_writes_the_advice`, `test_two_failed_drafts_hand_over_to_the_template` |
| Template cũng trượt | RM nhận bảng engine | `test_when_the_template_fails_too_the_rm_has_the_engine_tables`, `test_a_failed_template_leaves_the_engine_tables` |
| RM sửa bản nháp | Bản sửa phải qua O01–O08, O10 và O11 | `test_an_rm_edit_must_pass_the_output_checks_before_it_is_approved` |
| Câu trả lời vẫn trượt sau một lần sửa | Bị giữ lại; RM chỉ thấy luật trượt | `test_an_answer_that_still_fails_after_one_retry_is_withheld` |
| Tên doanh nghiệp trong câu hỏi | Bị che trước model và nhật ký | `test_the_business_name_in_a_question_is_masked_before_the_model_and_the_log` |
| Đối tác đồng ý sau khi đã soạn, và H03 đổi kế hoạch chính | Bản cũ bị từ chối gửi; bản soạn lại dẫn đầu bằng biện pháp đã đồng ý | `test_advice_written_before_a_partner_agreed_is_redrafted_to_lead_with_the_agreed_action` |
| Kịch bản ngoài khoảng | Engine từ chối; không ghi kịch bản | `test_an_out_of_range_what_if_is_refused_and_logs_no_scenario` |

## 8. Cách tái tạo

```bash
uv run python -c "from api import agent, assistant; print(agent.PROMPT_VERSION, assistant.ASSISTANT_PROMPT_VERSION, agent.TEMPLATE_VERSION, agent.TEMPLATE_VERSION_EN)"
bun run test   # mọi test dùng H4B_LLM=mock, không gọi model thật
```
