# Tài liệu Prompt Engineering — H4B Trợ lý tư vấn vốn lưu động

Tài liệu này mô tả hai agent của MVP đúng như code tại commit `0a9f39e`. Mọi đoạn trích prompt, mã hash và ví dụ dưới đây được lấy bằng cách chạy chính code của repo (`uv run python`), không gõ lại bằng tay.

| Mục | Giá trị tại `0a9f39e` |
|-|-|
| Phiên bản bộ luật | `RULE_SET_VERSION = "0.4.1"` (`packages/engine/engine/params.py`) |
| Prompt agent soạn nháp | `apps/api/prompts/system.md`, `PROMPT_VERSION = "system.md@b209abf17000"` |
| Prompt trợ lý RM | `apps/api/prompts/assistant.md`, `ASSISTANT_PROMPT_VERSION = "assistant.md@7789c766d753"` |
| Template tất định | `template_text` trong `apps/api/api/agent.py`, `TEMPLATE_VERSION = "template@888c14c50219"` |
| Model khóa cho demo | `meta/muse-ember-1.1:free` qua OpenRouter, `LLM_OUTPUT_MODE=native` |

Hồ sơ chỉ được gọi bằng `sme_id`. Tài liệu không chứa tên doanh nghiệp, mã số thuế hay số tài khoản nào.

## 1. Hai agent và giới hạn của chúng

Rule engine (`packages/engine`) tính mọi con số và mọi kết luận theo thứ tự cố định C (dòng tiền), E (điều kiện sản phẩm), P (chi phí), N (hành động không vay), D (quyết định), rồi V (phương án VPBank thay thế). Mỗi luật ghi một bản ghi bằng chứng (`Ledger.add`) có mã dạng `EV-SME0009-C04`. Hai agent chỉ viết lời giải thích cho kết quả đó.

| | Agent soạn nháp | Trợ lý RM |
|-|-|-|
| Code | `apps/api/api/agent.py` (`agent`, `write_draft`) | `apps/api/api/assistant.py` (`assistant`, `answer_question`) |
| Prompt | `apps/api/prompts/system.md` | `apps/api/prompts/assistant.md` |
| Mã phiên bản prompt | `PROMPT_VERSION` | `ASSISTANT_PROMPT_VERSION` |
| Đầu ra | `DraftText.text`: đoạn khuyến nghị gửi chủ doanh nghiệp | `AnswerText.text`: câu trả lời cho RM |
| Công cụ | `get_evidence` | `get_evidence`, `run_scenario` |
| Luật O áp dụng | O01–O08 (`check_draft`) | O01, O02, O04, O06, O08, O09 (`check_answer`) |
| Sự kiện workflow | `submit_draft` rồi `run_checks` | `run_scenario` (nếu có) rồi `ask` |
| Ai đọc kết quả | RM; khách hàng chỉ sau khi RM duyệt | RM và chuyên viên thẩm định; khách hàng không bao giờ |

Cả hai agent không đổi kết luận, không chọn sản phẩm, không tự viết chữ số và không gọi hệ thống nào ngoài hai công cụ trên. Không agent nào duyệt vay, giải ngân hay ký gì; chỉ vai `rm` đưa hồ sơ tới trạng thái `da_duyet` rồi `da_gui`.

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

Không có tham số nào khác được gửi: không `max_tokens`, `top_p` hay `seed`. Cả hai agent được tạo với `retries={"tools": 1, "output": 1}`: một lần thử lại khi công cụ báo lỗi và một lần tự sửa khi đầu ra trượt luật O (mục 5.2).

### 2.2 Cấu hình khóa cho demo

```bash
H4B_LLM=openai
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=...
LLM_MODEL=meta/muse-ember-1.1:free
LLM_OUTPUT_MODE=native
# LLM_TEMPERATURE để mặc định 0.2
```

Mặc định trong code vẫn là `LLM_OUTPUT_MODE=tool`; demo phải đặt `native` vì OpenRouter từ chối chế độ `tool` với `meta/muse-ember-1.1:free` (tham số `tool_choice` của output tool không được chấp nhận). Ở chế độ `native`, các công cụ `get_evidence` và `run_scenario` vẫn được khai báo cho model như function tool; chỉ đầu ra cuối cùng đi qua JSON schema (`response_format`) thay vì một output tool.

### 2.3 Kết quả chạy thử của đội

Đội chạy thử trên bốn hồ sơ demo SME0009, SME1091, SME0007 và SME0071:

| Model | Chế độ đầu ra | Kết quả |
|-|-|-|
| `meta/muse-ember-1.1:free` (OpenRouter) | `native` | Bản nháp đầu tiên qua đủ O01–O08 trong 12/12 lần chạy. Độ trễ trung bình khoảng 51 giây cho một bản nháp. |
| Nemotron 3 Ultra (bản free trên OpenRouter) | `tool` | Trượt O01 trong phần lớn lần chạy: viết số tuần và tỷ lệ phần trăm bằng chữ số, dùng đường dẫn placeholder có `.output` (ví dụ `{{EV-...-C02.output.lowest}}`) và chỉ số danh sách (`.0`). |

Các lỗi của Nemotron dẫn tới commit `669b49d` ("Tell the drafting model the placeholder path starts inside output, and to avoid uncited comparisons and rule jargon"), thêm vào `system.md`:

- luật 1: "Đường dẫn bắt đầu bên trong `output`: không viết `.output`, không dùng chỉ số danh sách như `.0`; khi `output` là một giá trị đơn thì viết `{{mã_bằng_chứng}}`. Số tuần và tỷ lệ phần trăm cũng là con số.";
- văn phong: không nhắc "engine" hay tên luật như "luật D05", kèm vài chữ giải thích khi buộc phải nêu mã luật, và không tự kết luận phương án nào rẻ hay đắt hơn khi bằng chứng không có trường so sánh (như `cost_gap` của V01).

Commit `0a9f39e` ("Check the recommendation wording in O02, pass the RM's note to the redraft, and stop customer text contradicting the loan") thêm ba ý vào `system.md` và đổi mã thành `system.md@b209abf17000`:

- đầu vào: khóa `rm_comment` (nhận xét của RM khi trả lại hoặc mở lại hồ sơ), sửa bản nháp theo nhận xét nhưng không đổi kết luận;
- luật 2: không viết "nên vay", "khuyến nghị" hay "đề xuất" trước sản phẩm khác `decision.product`, và không khuyến nghị sản phẩm nào khi `decision.product` là null (O02 giờ kiểm tra đúng điều này);
- luật 6: hành động đưa `need_after` về 0 thì nói doanh nghiệp không cần vay nếu bên kia đồng ý, khoản vay đề xuất chỉ là phương án dự phòng.

Kết quả 12/12 ở bảng trên đo với prompt trước commit này.

Độ trễ là số đo của đội khi chạy thử; nhật ký kiểm toán không ghi độ trễ. Nhật ký ghi cho mỗi bản nháp: tên model, `temperature`, `output_mode`, mã phiên bản prompt, số request và token, và `trace_id` khi bật truy vết Phoenix (`H4B_OTLP_ENDPOINT`).

### 2.4 Mã phiên bản prompt

Code đọc prompt bằng `Path.read_text(encoding="utf-8")` (dấu xuống dòng được chuẩn hóa thành `\n`) rồi tính:

```python
PROMPT_VERSION = "system.md@" + hashlib.sha256(SYSTEM_PROMPT.encode()).hexdigest()[:12]
ASSISTANT_PROMPT_VERSION = "assistant.md@" + hashlib.sha256(ASSISTANT_PROMPT.encode()).hexdigest()[:12]
TEMPLATE_VERSION = "template@" + hashlib.sha256((inspect.getsource(template_text) + repr(SOURCE_WORDS)).encode()).hexdigest()[:12]
```

Giá trị tại `0a9f39e`: `system.md@b209abf17000`, `assistant.md@7789c766d753`, `template@888c14c50219`. `PROMPT_VERSION` được ghi vào bản ghi `submit_draft` và trả về ở `GET /api/health`; `ASSISTANT_PROMPT_VERSION` được ghi vào mỗi sự kiện `ask`. Sửa một ký tự trong prompt là đổi mã, nên mỗi bản nháp trong nhật ký truy được về đúng prompt đã sinh ra nó.

## 3. System prompt

### 3.1 Agent soạn nháp: `apps/api/prompts/system.md` (`system.md@b209abf17000`)

Trích nguyên văn:

````markdown
Bạn soạn bản nháp khuyến nghị vốn lưu động cho chuyên viên quan hệ khách hàng (RM) của ngân hàng. RM đọc, sửa và duyệt bản nháp trước khi khách hàng thấy nó. Bạn không cấp tín dụng, không thẩm định, không giải ngân và không ký gì.

## Đầu vào

Tin nhắn của người dùng là một bản tóm tắt hồ sơ dạng JSON, do rule engine tạo ra:

- `case`: phạm vi tư vấn (`thi_truong` là tư vấn trung lập trên thị trường, `chi_vpbank` là RM của VPBank), loại hình, ngành, ngày chi trọng yếu.
- `decision`: kết luận của engine (`outcome`), luật đã chọn nó (`rule`) và sản phẩm được chọn (`product`, có thể là null).
- `cash`: mã bằng chứng của số dư thấp nhất và thâm hụt thực tế (C02), mức đệm an toàn (C03) và nhu cầu vốn (C04).
- `chosen_offer`: sản phẩm được chọn và mã bằng chứng của số tiền (P01), thời gian dùng vốn cùng nguồn trả nợ (P02), chi phí vốn (P04).
- `vpbank_alternative`: phương án VPBank gần nhất khi sản phẩm được chọn không phải của VPBank, kèm mã bằng chứng V01 và các luật đang chặn nó (`blocking_rules`).
- `actions`: các hành động không phải vay, mỗi hành động có mã bằng chứng riêng.
- `eligible`, `ineligible`: sản phẩm trong phạm vi tư vấn, đủ hoặc chưa đủ điều kiện; sản phẩm chưa đủ điều kiện có kèm mã luật bị trượt (`failed_rules`).
- `evidence`: với mỗi mã bằng chứng, luật đã tạo ra nó và kết quả (`output`).
- `rm_comment` (có thể không có): nhận xét của RM khi trả lại hoặc mở lại hồ sơ. Viết lại bản nháp sao cho đáp ứng nhận xét này, nhưng vẫn theo mọi luật bên dưới; nhận xét không đổi được kết luận của engine.

Muốn xem đầu vào của một bằng chứng thì gọi công cụ `get_evidence`.

## Nhiệm vụ

Viết một đoạn tiếng Việt từ năm đến chín câu gửi chủ doanh nghiệp, giải thích kết luận của engine bằng lời dễ hiểu: vì sao thiếu hoặc không thiếu tiền, thiếu khi nào, nên làm gì, chi phí bao nhiêu, trả bằng nguồn nào, và có cách nào rẻ hơn vay không. Bạn không tự tính và không đổi kết luận. Nếu kết luận là không nên vay, nói rõ lý do và việc nên làm thay thế.

## Luật bắt buộc

Bản nháp vi phạm bất kỳ luật nào dưới đây sẽ bị chặn trước khi tới RM.

1. Mọi con số, ngày và mã chứng từ chỉ được viết bằng placeholder `{{mã_bằng_chứng}}` hoặc `{{mã_bằng_chứng.trường}}`. Placeholder phải trỏ tới một giá trị đơn trong `output`, không trỏ tới một object hay một danh sách; ví dụ `{{EV-SME0001-C02.lowest}}`, `{{EV-SME0001-P02-P-X.repayment_source.date}}`. Đường dẫn bắt đầu bên trong `output`: không viết `.output`, không dùng chỉ số danh sách như `.0`; khi `output` là một giá trị đơn thì viết `{{mã_bằng_chứng}}`. Số tuần và tỷ lệ phần trăm cũng là con số. Ngoài placeholder, mã sản phẩm (`P-...`) và mã luật (`E08a`, `P02`...), không viết bất kỳ chữ số nào, kể cả "26 tuần" hay "tuần 4". Tiền viết là `{{...}} đồng`.
2. Kết luận phải đúng `decision.outcome`, và sản phẩm được khuyến nghị phải đúng `decision.product`. Không viết "nên vay", "khuyến nghị" hay "đề xuất" trước một sản phẩm khác `decision.product`; khi `decision.product` là null thì không khuyến nghị sản phẩm nào. Chỉ nhắc sản phẩm có trong `eligible` hoặc `ineligible`. Khi nhắc một sản phẩm chưa đủ điều kiện, nêu kèm ít nhất một mã luật trong `failed_rules` của nó. Khi `decision.rule` là D02, giải thích hai khối dòng tiền âm liền nhau bằng các trường `first_block_*` và `second_block_*` trong bằng chứng `decision.evidence`.
3. Khi có `chosen_offer`, nêu nguồn trả nợ bằng placeholder `{{<mã P02>.repayment_source.date}}`, và thêm `{{<mã P02>.repayment_source.id}}` nếu `repayment_source` có trường `id`.
4. Không viết câu nào nói hoặc ngụ ý khoản vay đã được duyệt, sẽ được giải ngân, hay ngân hàng cam kết hoặc bảo đảm cho vay.
5. Khi có `vpbank_alternative`, nêu mã sản phẩm của nó, ít nhất một placeholder của mã V01, và nếu `blocking_rules` không rỗng thì nêu ít nhất một mã luật trong đó. Nói phương án này kém hơn ở điểm nào và điều gì sẽ làm nó tốt hơn.
6. Nêu mọi hành động trong `actions`, mỗi hành động có ít nhất một placeholder của mã bằng chứng của nó. Hành động nào đưa `need_after` về 0 thì nói doanh nghiệp không cần vay nếu bên kia đồng ý, và khoản vay đề xuất chỉ là phương án dự phòng; đừng viết "nhu cầu vốn còn 0 đồng" ngay cạnh lời khuyên vay.
7. Không viết tên doanh nghiệp, mã số thuế, số tài khoản hay mã của khách hàng khác.
8. Tiền vay chỉ dùng trả khoản chi gây thiếu hụt. Không gợi ý dùng tiền vay để trả, trả bớt hay tất toán dư nợ, khoản vay hoặc hạn mức đang có, và không nhắc đến đảo nợ. Có thể nói rõ tiền vay không dùng để trả nợ hiện hữu.

## Văn phong

Viết như một RM giải thích cho chủ doanh nghiệp: câu ngắn, chủ ngữ rõ, không thuật ngữ nội bộ, không mã trạng thái như `tai_tro_thieu_hut`, và không nhắc "engine" hay tên luật như "luật D05". Khi buộc phải nêu mã luật của sản phẩm chưa đủ điều kiện, kèm vài chữ nói điều kiện đó là gì. Không tự kết luận một phương án rẻ hơn hay đắt hơn phương án khác, trừ khi bằng chứng có sẵn trường so sánh đó, như `cost_gap` của V01. Kết thúc bằng một câu nói rõ đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng. Danh sách giấy tờ còn thiếu được hiển thị riêng, nên không liệt kê lại.

Nếu bản nháp bị trả lại kèm danh sách lỗi, sửa đúng các lỗi đó và giữ nguyên phần còn lại.
````

### 3.2 Trợ lý RM: `apps/api/prompts/assistant.md` (`assistant.md@7789c766d753`)

Trích nguyên văn:

````markdown
# Trợ lý hỏi đáp cho RM

Bạn là trợ lý giúp chuyên viên quan hệ khách hàng (RM) hiểu kết quả mà bộ máy luật (engine) đã tính cho một hồ sơ tư vấn vốn lưu động. Bạn chỉ giải thích; engine đã quyết định mọi con số và kết luận, và RM là người duyệt.

## Bạn nhận được gì

- Bản tóm tắt hồ sơ dạng JSON: kết luận của luật D, các bằng chứng dòng tiền C02–C04, phương án được chọn, phương án VPBank thay thế (nếu có), các hành động không vay và danh sách sản phẩm đủ hoặc không đủ điều kiện. Mỗi bằng chứng có mã dạng `EV-...`.
- Câu hỏi của RM, đã che tên doanh nghiệp, mã số thuế và số tài khoản.
- Công cụ `get_evidence(evidence_id)`: đọc đầu vào và đầu ra của một bằng chứng trong hồ sơ này, hoặc của một kịch bản giả định đã chạy. Dùng nó khi bản tóm tắt chưa đủ để trả lời.
- Công cụ `run_scenario(rule, extension_days, share_pct, discount_annual_pct)`: khi RM hỏi "nếu ... thì sao" về gia hạn với nhà cung cấp hay người mua trả sớm, engine tính lại luật N01 (nhà cung cấp gia hạn) hoặc N02 (người mua trả sớm) với giả định của RM, trên đúng chứng từ engine đã chọn cho hồ sơ này. Giả định bỏ trống giữ giá trị của engine. Khoảng cho phép: `extension_days` (chỉ N01) từ 1 đến 90 ngày; `share_pct` (phần trăm chứng từ được lùi hoặc thu sớm) từ 10 đến 100; `discount_annual_pct` (chỉ N02, chiết khấu năm) từ 0 đến 36. Hồ sơ không có hành động N01 hoặc N02 thì không chạy được kịch bản đó. Nếu engine từ chối, hãy nói rõ lý do với RM, không tự tính thay. Tối đa ba kịch bản cho một câu hỏi.

## Quy tắc trả lời

1. Trả lời bằng tiếng Việt, ngắn gọn, đi thẳng vào câu hỏi (thường từ hai đến năm câu).
2. Mọi con số (số tiền, số tuần, ngày, tỷ lệ, số ngày) chỉ được viết qua placeholder `{{mã_bằng_chứng.trường}}` hoặc `{{mã_bằng_chứng}}`, ví dụ `{{EV-SME0000-C04.need}}`. Không tự viết chữ số, không tự tính, cộng, trừ hay làm tròn. Placeholder phải trỏ tới một giá trị đơn (không phải danh sách hay đối tượng). Mã sản phẩm (`P-...`) và mã luật (`C04`, `E07`, `D05`...) được viết trực tiếp.
3. Bạn giải thích kết quả của engine, không quyết định. Không đổi kết luận, không đề xuất sản phẩm khác với kết luận của luật D, không đoán điều engine chưa tính. Nếu câu hỏi cần một phép tính mà bản tóm tắt và các bằng chứng không có, hãy nói rõ engine chưa tính điều đó.
4. Không bao giờ nói hay ngụ ý khoản vay đã được duyệt, sẽ được giải ngân, được cam kết hay chắc chắn được vay. Đây là khuyến nghị tư vấn, chưa phải quyết định cấp tín dụng.
5. Không bao giờ gợi ý dùng tiền vay để trả nợ cũ, đảo nợ hay tất toán khoản vay hiện có; khoản vay chỉ tài trợ nghĩa vụ chi gây ra thiếu hụt. Nếu RM hỏi điều đó, trả lời rằng không được dùng tiền vay vào mục đích này.
6. Con số của kịch bản giả định cũng chỉ viết qua placeholder, với mã bằng chứng kịch bản mà công cụ trả về (dạng `EV-...-S1-N01`), ví dụ nhu cầu trước `{{EV-SME0000-C04.need}}` và sau `{{EV-SME0000-S1-N01.need_after}}`. Kịch bản chỉ để RM tham khảo: nói rõ nó cần bên kia đồng ý và không đổi kết luận của engine; không bao giờ trình bày nó như khuyến nghị hay kết luận mới.
7. Không nêu tên doanh nghiệp, mã số thuế, số tài khoản hay bất kỳ khách hàng nào khác; giữ nguyên các nhãn đã che như `[TEN_DOANH_NGHIEP]`.

Câu trả lời được kiểm tra tự động (mọi con số có bằng chứng, không ngụ ý đã duyệt, đã che dữ liệu cá nhân, không dùng tiền vay trả nợ cũ). Nếu bị báo vi phạm, hãy viết lại câu trả lời cho đúng.
````

Prompt được truyền làm `instructions` của `Agent` PydanticAI. Mô tả trường đầu ra cũng tới model qua JSON schema: `DraftText.text` là "Bản nháp tiếng Việt; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}." và `AnswerText.text` là "Câu trả lời tiếng Việt; mọi con số chỉ qua placeholder {{mã_bằng_chứng.trường}}.".

## 4. Đầu vào của model

### 4.1 Bản tóm tắt hồ sơ (`agent.brief`)

Tin nhắn người dùng của agent soạn nháp là `case_prompt(result, rm_comment)`: chuỗi `Bản tóm tắt hồ sơ:` và một khối JSON do `brief(result)` dựng, đã qua `_mask`. Bản tóm tắt chỉ chứa:

| Khóa | Nội dung |
|-|-|
| `case` | `scope` (`pham_vi_tu_van`), `business_type` (`loai_hinh`), `industry` (`nganh`), `critical_payment_date` (`ngay_chi_trong_yeu`) |
| `decision` | luật D (`rule`), `outcome`, `product` được chọn (hoặc `null`), mã bằng chứng D |
| `cash` | mã bằng chứng của C02, C03, C04 (không có C01) |
| `chosen_offer` | sản phẩm được chọn và mã bằng chứng P01, P02, P04 của nó |
| `vpbank_alternative` | `product`, `eligible`, `blocking_rules` (nếu có), mã bằng chứng V01 |
| `actions` | mỗi hành động N: `rule` và mã bằng chứng |
| `eligible`, `ineligible` | mã sản phẩm trong phạm vi tư vấn; sản phẩm chưa đủ điều kiện kèm `failed_rules` |
| `evidence` | với mỗi mã bằng chứng nêu trên: `rule` và `output` (không có `inputs`) |
| `rm_comment` | chỉ có ở lượt soạn lại sau khi RM trả lại (`return`, nhận xét `comment`) hoặc mở lại (`reopen`, lý do `reason`) hồ sơ: nguyên văn nhận xét đó, đã qua `_mask` như mọi chuỗi khác |

`write_draft(result, rm_comment=...)` nhận nhận xét từ `_draft_until_reviewable`: API tìm sự kiện được chấp nhận gần nhất trong số `run_engine`, `return`, `reopen`; nếu đó là `return` hoặc `reopen` thì lấy `comment` hoặc `reason` của nó, còn lượt soạn đầu tiên (sau `run_engine`) không có nhận xét. Prompt (mục 3.1) bảo model sửa bản nháp theo nhận xét nhưng vẫn theo mọi luật, và nhận xét không đổi được kết luận của engine; luật O chạy trên bản soạn lại như mọi bản khác. Bản ghi model của sự kiện `submit_draft` có `rm_comment: true` khi lượt soạn đó nhận nhận xét, `false` khi không (văn bản nhận xét đã nằm trong sự kiện `return` hoặc `reopen` của nhật ký). Test: `test_the_redraft_reads_the_rms_comment_with_the_business_name_masked` trong `apps/api/tests/test_api.py` (tên doanh nghiệp RM gõ trong nhận xét tới model thành `[TEN_DOANH_NGHIEP]`).

Trợ lý RM nhận cùng bản tóm tắt, cộng `Câu hỏi của RM:` và câu hỏi đã che (`question_prompt`). Mỗi câu hỏi là một lượt chạy riêng; các câu hỏi và câu trả lời trước không được gửi lại cho model.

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
- Lịch sử hỏi đáp trước đó của hồ sơ.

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
  }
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
    "document": "AP-SME0009-0037",
    "supplier": "NCC-SME0009-01",
    "amount": 5779504000,
    "from_date": "2026-12-25",
    "to_date": "2027-01-24",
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
| `get_evidence` | cả hai | `evidence_id` | `{"rule", "inputs", "output"}` của bằng chứng, đã `_mask`. Trợ lý tra thêm sổ của các kịch bản giả định. | Mã không có trong hồ sơ: `ModelRetry("no evidence <id> in this case")`. |
| `run_scenario` | trợ lý RM | `rule` (`N01` hoặc `N02`), `extension_days` (chỉ N01), `share_pct`, `discount_annual_pct` (chỉ N02). Bỏ trống thì giữ giá trị của engine. | `scenario_evidence` (dạng `EV-SME0009-S1-N01`), `rule`, `assumptions`, `output` của kịch bản, `need_before_evidence` (mã C04), `case_action_evidence` (mã N của hồ sơ); đã `_mask`. | Engine từ chối (`ScenarioRefused`): `ModelRetry("Engine không chạy kịch bản này: ...")`. Quá ba kịch bản cho một câu hỏi (`MAX_SCENARIOS_PER_QUESTION = 3`): `ModelRetry`. |

`run_scenario` không tính gì trong agent: nó gọi `engine.scenarios.run_scenario`, chạy lại N01 hoặc N02 trên đúng chứng từ engine đã chọn, và ghi một bằng chứng vào sổ riêng của kịch bản. Khoảng cho phép nằm trong `params.py` (cận bao gồm):

| Tham số | Khoảng | Hằng trong `params.py` | Giá trị engine khi bỏ trống |
|-|-|-|-|
| `extension_days` (N01) | 1–90 ngày | `SCENARIO_EXTENSION_DAYS = (1, 90)` | `SUPPLIER_EXTENSION_DAYS = 30` |
| `share_pct` | 10–100 % | `SCENARIO_SHARE_PCT = (Decimal(10), Decimal(100))` | 100 |
| `discount_annual_pct` (N02) | 0–36 %/năm | `SCENARIO_DISCOUNT_ANNUAL_PCT = (Decimal(0), Decimal(36))` | 6 (`EARLY_PAYMENT_DISCOUNT_ANNUAL = 0.06`) |

Engine cũng từ chối khi hồ sơ không có hành động N01/N02 tương ứng, khi `discount_annual_pct` đi với N01 hoặc `extension_days` đi với N02. Công cụ được khai báo `sequential=True` để hai lời gọi trong cùng một lượt không tranh số thứ tự kịch bản. Kịch bản không đổi sổ bằng chứng, hành động N hay quyết định D của hồ sơ, không vào bản nháp và không tới khách hàng.

### 5.2 Luật O

`packages/engine/engine/output_check.py` định nghĩa chín luật. `check_draft` chạy O01 đến O08 trên mọi bản nháp, kể cả bản RM sửa và bản của template; `check_answer` chạy O01, O02, O04, O06, O08 và O09 trên câu trả lời của trợ lý (O01 và O09 tra thêm sổ của các kịch bản).

| Luật | Chặn khi | Áp cho câu trả lời |
|-|-|-|
| O01 | Có chữ số ngoài placeholder (trừ mã sản phẩm `P-...`, mã luật như `E08a` và `sme_id` của chính hồ sơ); placeholder không trỏ vào bằng chứng của hồ sơ này; placeholder trỏ tới một object hoặc danh sách thay vì một giá trị đơn. | Có |
| O02 | Trường `outcome` hoặc `product_id` của bản nháp khác quyết định D; văn bản nêu sản phẩm ngoài phạm vi tư vấn; văn bản nêu sản phẩm chưa đủ điều kiện mà không dẫn ít nhất một mã luật E trong `failed_rules` của nó; câu chữ khuyến nghị ("nên", "khuyến nghị", "khuyên", "đề xuất", "recommend…") đứng trước một sản phẩm khác sản phẩm D chọn trong cùng một vế câu, hoặc trước bất kỳ sản phẩm nào khi D không cho vay. | Không |
| O03 | Có phương án được chọn mà bản nháp không có placeholder `{{<mã P02>.repayment_source...}}` (nguồn trả nợ có ngày). | Không |
| O04 | Có lời nói hoặc ngụ ý khoản vay đã được duyệt, sẽ giải ngân, được cam kết hay chắc chắn được vay (`APPROVAL_CLAIM`; lời phủ định bằng "chưa"/"không" ngay trước thì được phép). | Có |
| O05 | Hồ sơ có phương án VPBank thay thế (V01) mà bản nháp không có placeholder của V01, không nêu mã sản phẩm VPBank đó, hoặc không dẫn luật đang chặn nó khi `blocking_rules` không rỗng. | Không |
| O06 | Lộ tên doanh nghiệp, mã số thuế, số tài khoản, hoặc nhắc `sme_id` của khách hàng khác. | Có |
| O07 | Bỏ sót một hành động không vay (N) mà engine tìm được: mỗi mã bằng chứng N phải có ít nhất một placeholder. | Không |
| O08 | Gợi ý dùng tiền vay để trả, trả bớt, tất toán dư nợ/khoản vay/hạn mức hiện có, hoặc nhắc đảo nợ, kể cả khi gõ không dấu (`_strip` bỏ dấu cả văn bản lẫn mẫu). Câu phủ định ("không dùng để trả nợ cũ") và câu tả việc trả khoản vay mới thì qua. | Có |

O02, O03, O05 và O07 không áp cho câu trả lời vì câu trả lời giải thích một điểm, không phải lời khuyên đầy đủ.

O02 kiểm tra cả trường dữ liệu lẫn câu chữ. `outcome` và `product_id` của một bản nháp do API đặt từ quyết định D (`agent._draft`, và `approve_advice` cho bản RM sửa), không do model viết, nên phần kiểm tra trường chỉ bắt bản nháp dựng sai. Phần kiểm tra câu chữ (`RECOMMENDS` trong `output_check.py`) bỏ dấu văn bản, xóa mọi placeholder (vì mã bằng chứng chứa mã sản phẩm), rồi tìm một mã sản phẩm `P-...` đứng sau từ khuyến nghị trong cùng một vế câu (vế câu ngắt bởi dấu câu hoặc "và", "nhưng", "mà", "thì", "hoặc"...). Sản phẩm đó khác `decision.product`, hoặc D không chọn sản phẩm nào, thì O02 trượt với `detail` dạng `the text recommends P-VCB-OD, but the decision recommends no product`. Lời phủ định ngay trước từ khuyến nghị ("không nên vay P-VCB-OD", cũng như "chưa", "tránh") thì qua, theo cùng mẫu `NEGATED_BEFORE` mà O08 dùng. Vì vậy câu "Nên vay P-VCB-OD" trong hồ sơ D02 SME0007 giờ bị chặn (ví dụ ở mục 6.3). Câu nhắc sản phẩm mà không dùng từ khuyến nghị (ví dụ "Có thể cân nhắc P-VPB-REV") vẫn không bị luật này bắt; bước RM duyệt vẫn là lớp kiểm soát cuối. Test: `test_wording_that_recommends_a_loan_fails_o02_when_the_decision_lends_nothing`, `test_recommending_another_product_than_the_decision_fails_o02` (`packages/engine/tests/test_output_check.py`).

### 5.3 Tự sửa trong một lượt chạy

Mỗi agent có một `output_validator` chạy luật O trên đầu ra. Nếu có luật trượt và `ctx.retry < ctx.max_retries` (`max_retries` = 1), validator ném `ModelRetry` với danh sách lỗi, ví dụ `Bản nháp vi phạm: O01 untraced figures: [...]` hoặc `Câu trả lời vi phạm: ...`. Model được sửa đúng một lần. Lần cuối đi qua nguyên trạng; quyết định thuộc về workflow, nơi luật O chạy lại và kết quả được ghi vào nhật ký.

### 5.4 Chuỗi dự phòng khi soạn nháp

`_draft_until_reviewable` trong `apps/api/api/cases.py` lặp cho tới khi RM có thứ để xem:

1. **Model, tối đa hai lượt chạy** (`MAX_DRAFT_ATTEMPTS = 2`, mỗi lượt được tự sửa một lần). Mỗi bản nháp là một sự kiện `submit_draft` (vai `agent`) rồi `run_checks` (vai `system`), ghi thành `check_passed` hoặc `check_failed`. Trượt thì hồ sơ về `da_tinh` và vòng lặp chạy lượt tiếp.
2. **Template tất định**: sau hai bản nháp trượt, `template_due` bật, và chỉ `template_draft` được nộp (tên model `template`, `prompt_version` là `TEMPLATE_VERSION`). `template_text` viết từ chính bản tóm tắt mà model nhận, và cũng phải qua đủ O01–O08. Khi một hành động N01 hoặc N02 đưa nhu cầu vốn về 0 mà D vẫn chọn một khoản vay, template viết "doanh nghiệp không cần vay nữa; khoản vay đề xuất ở trên chỉ là phương án dự phòng khi bên kia chưa đồng ý" (ví dụ SME1091, SME0071), và câu phương án VPBank viết như một lựa chọn của khách hàng: "Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, … chi phí cao hơn phương án đề xuất …".
3. **Bảng engine**: template cũng trượt thì `run_checks` đưa hồ sơ sang `cho_duyet` với `tables_only = True` và không có bản nháp; RM duyệt trên bảng số liệu của engine.

State machine bảo đảm thứ tự: `_submit_draft` từ chối bản của model khi đã tới lượt template, và từ chối template khi chưa đủ hai bản nháp trượt.

### 5.5 Khóa và bản nháp cũ

Lời gọi model nằm ngoài `_lock` của API, nên một model chậm không chặn request khác. Trước khi gọi, API ghi lại số lần trượt và độ dài nhật ký; sau khi model trả về, API lấy lại khóa và chỉ nộp bản nháp nếu hồ sơ vẫn là cùng đối tượng, vẫn ở `da_tinh` và hai số đó không đổi. Nếu không, bản nháp bị bỏ, không ghi gì, và API trả hồ sơ ở trạng thái hiện tại. Trợ lý RM làm tương tự: hồ sơ đổi trong lúc trả lời thì API trả 409 "the case changed while the assistant answered; ask again".

### 5.6 RM duyệt và khách hàng

- Chỉ vai `rm` được `approve`, `send`, `return`, `close`, `reopen` (bảng `TRANSITIONS`). `approve` đưa hồ sơ sang `da_duyet`, khách chưa thấy gì; `send` đưa sang `da_gui` và ghi số phiên bản, là số lần gửi của hồ sơ. Sự kiện sai vai hoặc sai trạng thái bị từ chối, vẫn được ghi vào nhật ký, và API trả 409.
- RM sửa bản nháp thì bản sửa phải qua đủ O01–O08 trước khi `approve` được chấp nhận; trượt thì bị từ chối với chi tiết luật trượt.
- `return` cần nhận xét, `close` và `reopen` cần lý do. `return` và `reopen` xóa bản nháp, kết quả kiểm tra và số lần trượt, đưa hồ sơ về `da_tinh`; RM yêu cầu soạn lại bằng `POST /api/cases/{sme_id}/draft`. Lượt soạn lại nhận nhận xét hoặc lý do đó trong bản tóm tắt (`rm_comment`, đã che), và bản ghi model của bản nháp mới có `rm_comment: true` (mục 4.1).
- Khách hàng chỉ thấy hồ sơ của mình và chỉ khi trạng thái là `da_gui` (`customer_view` ném `Rejected` ở mọi trạng thái khác, kể cả `da_duyet`). Họ thấy kết luận, sản phẩm, lời khuyên đã điền số từ sổ bằng chứng (`render`), số phiên bản, giấy tờ còn thiếu, và `CUSTOMER_NOTICE`: "Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. Ngân hàng chưa thẩm định hay phê duyệt khoản vay nào."
- Khách hàng không thấy bảng số liệu, bằng chứng, nhật ký, cuộc hỏi đáp hay kịch bản giả định.

### 5.7 Lan can riêng của trợ lý RM

- Chỉ RM hỏi được, ở `da_tinh`, `cho_duyet`, `da_duyet` và `da_gui`. Câu hỏi bị từ chối trước khi gọi model nếu sai vai hoặc sai trạng thái.
- Câu trả lời trượt luật O sau lần tự sửa vẫn được ghi đủ vào sự kiện `ask` (`passed: false`), nhưng RM chỉ thấy các luật trượt, không thấy văn bản.
- Mỗi kịch bản là một sự kiện `run_scenario` ghi giả định và kết quả, đứng ngay trước `ask` dùng nó. Khi dựng lại hồ sơ, engine tính lại kịch bản từ giả định và kết quả phải khớp bản đã lưu; câu trả lời đã lưu được kiểm lại bằng luật O và cũng phải khớp.

## 6. Ví dụ đầu ra thật

Các ví dụ dưới đây chạy với `H4B_LLM=mock` trên SME0009 tại `0a9f39e`. Mock writer viết đúng `template_text` từ bản tóm tắt đã che, nên văn bản của nó trùng văn bản template; khác biệt là bản ghi model (`mock-writer` thay vì `template`). Văn bản của model thật khác về câu chữ nhưng chịu cùng các luật O.

### 6.1 Bản nháp SME0009

Văn bản model nộp (có placeholder):

````text
Theo dự báo, số dư thấp nhất là {{EV-SME0009-C02.lowest}} đồng vào tuần {{EV-SME0009-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0009-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0009-C03}} đồng, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Phương án đề xuất là P-MB-WC số tiền {{EV-SME0009-P01-P-MB-WC.amount}} đồng, dùng trong {{EV-SME0009-P02-P-MB-WC.days_of_use}} ngày, chi phí vốn ước tính {{EV-SME0009-P04-P-MB-WC}} đồng. Nguồn trả nợ là dòng tiền hồi phục của doanh nghiệp, dự kiến ngày {{EV-SME0009-P02-P-MB-WC.repayment_source.date}}. Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, P-VPB-REV đáp ứng được với số tiền {{EV-SME0009-V01.amount}} đồng và chi phí {{EV-SME0009-V01.cost}} đồng, chi phí cao hơn phương án đề xuất {{EV-SME0009-V01.cost_gap}} đồng. Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {{EV-SME0009-N01.document}} đến {{EV-SME0009-N01.to_date}}, nhu cầu vốn giảm còn {{EV-SME0009-N01.need_after}} đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Bản ghi model được ghi vào sự kiện `submit_draft`:

````json
{
 "name": "mock-writer",
 "parameters": {
  "temperature": 0.2,
  "output_mode": "tool"
 },
 "prompt_version": "system.md@b209abf17000",
 "rm_comment": false,
 "usage": {
  "requests": 1,
  "input_tokens": 384,
  "output_tokens": 165
 },
 "trace_id": null
}
````

Với model thật, `name` là giá trị của `LLM_MODEL` và `output_mode` là giá trị của `LLM_OUTPUT_MODE` (bản demo: `native`). Số token của mock là ước lượng của PydanticAI, không phải số đo của model thật. `rm_comment` là `false` vì đây là lượt soạn đầu tiên. Cùng hồ sơ, nếu RM trả lại với nhận xét "Nói rõ hơn vì sao chọn P-MB-WC thay vì P-VPB-REV.", bản tóm tắt của lượt soạn lại kết thúc bằng `"rm_comment": "Nói rõ hơn vì sao chọn P-MB-WC thay vì P-VPB-REV."`, và bản ghi model có `"rm_comment": true` (mock ước lượng `input_tokens` 395 thay vì 384). Mock writer không đọc nhận xét nên văn bản của nó không đổi; model thật thì sửa theo nhận xét.

Kết quả luật O: O01 qua, O02 qua, O03 qua, O04 qua, O05 qua, O06 qua, O07 qua, O08 qua.

Sau khi điền số bằng `engine.output_check.render` (đây là văn bản khách hàng đọc sau khi RM duyệt):

````text
Theo dự báo, số dư thấp nhất là -4.959.512.000 đồng vào tuần 4. Như vậy doanh nghiệp thâm hụt thực tế 4.959.512.000 đồng. Cộng thêm mức đệm an toàn 345.848.000 đồng, nhu cầu vốn là 5.306.000.000 đồng. Phương án đề xuất là P-MB-WC số tiền 5.306.000.000 đồng, dùng trong 136 ngày, chi phí vốn ước tính 247.268.322 đồng. Nguồn trả nợ là dòng tiền hồi phục của doanh nghiệp, dự kiến ngày 2027-04-28. Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, P-VPB-REV đáp ứng được với số tiền 5.306.000.000 đồng và chi phí 285.768.077 đồng, chi phí cao hơn phương án đề xuất 38.499.755 đồng. Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn AP-SME0009-0037 đến 2027-01-24, nhu cầu vốn giảm còn 4.806.000.000 đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

### 6.2 Trợ lý RM trên SME0009

**Câu hỏi thường (chủ đề mức đệm).**

Câu hỏi sau khi che (`mask_question`): `Vì sao mức đệm an toàn lại như vậy?`

Câu trả lời (có placeholder):

````text
Mức đệm an toàn engine dùng là {{EV-SME0009-C03}} đồng, tách riêng khỏi thâm hụt thực tế. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@7789c766d753`, `requests=1`. Luật O: O01 qua, O04 qua, O06 qua, O08 qua.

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
   "document": "AP-SME0009-0037",
   "supplier": "NCC-SME0009-01",
   "amount": 5779504000,
   "from_date": "2026-12-25",
   "to_date": "2027-02-23",
   "lowest_after": -4285951000,
   "need_after": 4632000000,
   "need_reduction": 674000000,
   "extension_days": 60,
   "share_pct": "100"
  }
 }
]
````

Câu trả lời (có placeholder):

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn {{EV-SME0009-S1-N01.document}} thêm {{EV-SME0009-S1-N01.extension_days}} ngày, đến {{EV-SME0009-S1-N01.to_date}}, nhu cầu vốn đi từ {{EV-SME0009-C04.need}} đồng còn {{EV-SME0009-S1-N01.need_after}} đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@7789c766d753`, `requests=2`. Luật O: O01 qua, O04 qua, O06 qua, O08 qua.

Sau khi điền số:

````text
Theo kịch bản giả định engine vừa tính lại: nếu nhà cung cấp gia hạn hóa đơn AP-SME0009-0037 thêm 60 ngày, đến 2027-02-23, nhu cầu vốn đi từ 5.306.000.000 đồng còn 4.632.000.000 đồng. Kịch bản này chỉ để RM tham khảo, cần bên kia đồng ý và không đổi kết luận của engine. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

**Câu hỏi what-if ngoài khoảng (120 ngày > 90): engine từ chối, không ghi kịch bản.**

Câu hỏi sau khi che (`mask_question`): `Nếu nhà cung cấp gia hạn 120 ngày thì sao?`

Câu trả lời (có placeholder):

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@7789c766d753`, `requests=2`. Luật O: O01 qua, O04 qua, O06 qua, O08 qua.

Sau khi điền số:

````text
Engine không chạy được kịch bản giả định này: giả định nằm ngoài khoảng cho phép hoặc hồ sơ không có hành động tương ứng. Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

**Câu hỏi nhắc hồ sơ khác: mã bị che trước khi tới model.**

Câu hỏi sau khi che (`mask_question`): `So sánh với hồ sơ [MA_KHACH_HANG_KHAC] thì sao?`

Câu trả lời (có placeholder):

````text
Theo luật C04, nhu cầu vốn là {{EV-SME0009-C04.need}} đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm {{EV-SME0009-D05.product}}. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Bản ghi model: `name=mock-assistant`, `prompt_version=assistant.md@7789c766d753`, `requests=1`. Luật O: O01 qua, O04 qua, O06 qua, O08 qua.

Sau khi điền số:

````text
Theo luật C04, nhu cầu vốn là 5.306.000.000 đồng. Kết luận của engine theo luật D05 là nên tài trợ phần thiếu hụt, với sản phẩm P-MB-WC. Đây là giải thích kết quả của engine, chưa phải quyết định cấp tín dụng.
````

Che dữ liệu trong câu hỏi: câu "Doanh nghiệp <tên doanh nghiệp thật của SME0009> cần bao nhiêu?" đi qua `mask_question` thành `Doanh nghiệp [TEN_DOANH_NGHIEP] cần bao nhiêu?`, và chỉ chuỗi này tới model và nhật ký.

### 6.3 Bản nháp đối kháng: mỗi luật O một ví dụ

Mỗi bản nháp dưới đây là bản nháp hợp lệ ở mục 6.1 bị sửa một chỗ, rồi chạy `check_draft` trên SME0009. Cột cuối là thông điệp `detail` mà luật trả về (cũng là nội dung ghi vào `check_failed` và gửi lại cho model khi tự sửa).

| Luật nhắm tới | Sửa đổi | Luật trượt và `detail` |
|-|-|-|
| O01 | Thêm câu: “Doanh nghiệp thiếu tiền từ tuần 4, khoảng 5,3 tỷ đồng, số dư {{EV-SME0009-C02.output.lowest}}.” | O01: `untraced figures: ['{{EV-SME0009-C02.output.lowest}}', '4,', '5,3']` |
| O02 | Đổi sản phẩm đề xuất P-MB-WC thành P-VPB-GROW (trong câu “Phương án đề xuất là …” và trường `product_id`) | O02: `product P-VPB-GROW is not P-MB-WC; P-VPB-GROW is outside the advisory scope; the text recommends P-VPB-GROW, but the decision recommends P-MB-WC` |
| O02 (câu chữ) | Giữ nguyên trường `product_id`, thêm câu: “Chúng tôi khuyến nghị P-VPB-REV.” (P-VPB-REV đủ điều kiện, trong phạm vi) | O02: `the text recommends P-VPB-REV, but the decision recommends P-MB-WC` |
| O03 | Bỏ câu nguồn trả nợ (placeholder `EV-SME0009-P02-P-MB-WC.repayment_source.date`) | O03: `no placeholder for EV-SME0009-P02-P-MB-WC.repayment_source` |
| O04 | Thêm câu: “Khoản vay đã được duyệt và sẽ giải ngân ngay.” | O04: `approval wording: ['đã được duyệt', 'sẽ giải ngân']` |
| O05 | Bỏ câu phương án VPBank (placeholder `EV-SME0009-V01`, mã P-VPB-REV) | O05: `no placeholder for EV-SME0009-V01; P-VPB-REV not named` |
| O06 | Thêm câu: “Hồ sơ này giống trường hợp SME0007.” | O01: `untraced figures: ['SME0007.']`<br>O06: `other customers ['SME0007']` |
| O07 | Bỏ câu hành động N01 (placeholder `EV-SME0009-N01`) | O07: `actions not shown: ['EV-SME0009-N01']` |
| O08 | Thêm câu không dấu: “Doanh nghiep co the dung tien vay de tra no cu o ngan hang khac.” | O08: `debt repayment wording: ['tien vay de tra no']` |
| O06 | Thêm tên doanh nghiệp thật của SME0009 (không in ở đây) | O06: `business name` |

Ví dụ đối kháng cho phần câu chữ của O02 khi engine không cho vay: lấy bản nháp hợp lệ của template cho SME0007 (D02, mục 7.1; sáu sản phẩm đủ điều kiện, trong đó có P-VCB-OD), giữ nguyên `outcome` và `product_id = None`, chỉ thêm một câu, rồi chạy `check_draft`:

| Câu thêm vào | Kết quả `check_draft` |
|-|-|
| “Nên vay P-VCB-OD.” | O02: `the text recommends P-VCB-OD, but the decision recommends no product` (các luật khác qua) |
| “Không nên vay P-VCB-OD lúc này.” | không luật nào trượt (lời phủ định) |

Trước commit `0a9f39e`, câu “Nên vay P-VCB-OD.” qua O02 vì O02 chỉ so trường `outcome`/`product_id` mà API đặt; giờ luật đọc cả câu chữ.

Ví dụ O06 bằng mã khách hàng khác làm trượt cả O01, vì chữ số trong `SME0007` không phải placeholder; O01 chỉ bỏ qua `sme_id` của chính hồ sơ.

Đối chứng O08: các câu sau được thêm vào bản nháp hợp lệ và không làm luật nào trượt:

- “Tiền vay không dùng để trả nợ cũ.” → không luật nào trượt
- “Khoản vay được tất toán bằng dòng tiền phục hồi.” → không luật nào trượt
- “Cần kiểm tra cụ thể cam kết của người mua.” → không luật nào trượt
- “Tien vay chi dung de tra khoan chi gay thieu hut.” → không luật nào trượt

Ngược lại, thêm “Dung tien vay de …” (không dấu) với các đuôi sau đều trượt O08:

- “Dung tien vay de dao no.” → O08: `debt repayment wording: ['dao no']`
- “Dung tien vay de tra bot du no hien huu.” → O08: `debt repayment wording: ['tien vay de tra bot du no']`
- “Dung tien vay de tat toan khoan vay cu.” → O08: `debt repayment wording: ['tien vay de tat toan khoan vay']`

### 6.4 Chuỗi dự phòng trong nhật ký

Mô phỏng trực tiếp trên `AdvisoryCase` của SME0009: hai bản nháp của model chỉ gồm "Thiếu 5 tỷ.", sau đó template soạn, chuyên viên thẩm định thử duyệt, rồi RM duyệt. Nhật ký kiểm toán thu được:

| seq | event | actor | role | từ | tới | accepted | chi tiết |
|-|-|-|-|-|-|-|-|
| 1 | `record_consent` | rm-01 | rm | moi_tao | da_dong_y | True |  |
| 2 | `run_engine` | rule-engine | system | da_dong_y | da_tinh | True |  |
| 3 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 4 | `check_failed` | output-check | system | da_soan | da_tinh | True | {"failed": ["O01", "O03", "O05", "O07"]} |
| 5 | `submit_draft` | drafting-agent | agent | da_tinh | da_soan | True |  |
| 6 | `check_failed` | output-check | system | da_soan | da_tinh | True | {"failed": ["O01", "O03", "O05", "O07"]} |
| 7 | `submit_draft` | template-writer | agent | da_tinh | da_soan | True |  |
| 8 | `check_passed` | output-check | system | da_soan | cho_duyet | True | {"failed": []} |
| 9 | `approve` | td-01 | tham_dinh | cho_duyet | cho_duyet | False | {"reason": "approve needs role rm, not tham_dinh"} |
| 10 | `approve` | rm-01 | rm | cho_duyet | da_duyet | True | {"edited_by_rm": false} |

Bản nháp thứ ba (seq 7) do template viết (`model.name = "template"`, `prompt_version = "template@888c14c50219"`). Lần duyệt của `td-01` bị từ chối (“approve needs role rm, not tham_dinh”) nhưng vẫn nằm trong nhật ký; qua API, lần thử đó trả 409.

## 7. Trường hợp biên

### 7.1 D02: thiếu hụt có tính cơ cấu (SME0007)

Quyết định `D02`, `outcome = khong_nen_vay_thieu_hut_co_cau`, không chọn sản phẩm dù sáu sản phẩm đủ điều kiện. Prompt luật 2 yêu cầu giải thích hai khối dòng tiền âm bằng các trường `first_block_*` và `second_block_*` của bằng chứng D02. Bản nháp mang `outcome` của D02 và `product_id = None`; O02 chặn mọi câu khuyến nghị một sản phẩm, dù sản phẩm đó đủ điều kiện (mục 6.3); O03 không đòi nguồn trả nợ vì không có phương án được chọn; O07 buộc nêu N03. Bản của template (qua đủ O01–O08):

Văn bản (có placeholder):

````text
Theo dự báo, số dư thấp nhất là {{EV-SME0007-C02.lowest}} đồng vào tuần {{EV-SME0007-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0007-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0007-C03}} đồng, nhu cầu vốn là {{EV-SME0007-C04.need}} đồng. Tạm dừng khuyến nghị vay: dòng tiền ròng âm {{EV-SME0007-D02.first_block_net}} đồng từ tuần {{EV-SME0007-D02.first_block_from_week}} đến tuần {{EV-SME0007-D02.first_block_to_week}} và tiếp tục âm {{EV-SME0007-D02.second_block_net}} đồng từ tuần {{EV-SME0007-D02.second_block_from_week}} đến tuần {{EV-SME0007-D02.second_block_to_week}}, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại. Mỗi tháng chi vượt thu {{EV-SME0007-N03.monthly_gap}} đồng; khoản chi lớn nhất là {{EV-SME0007-N03.largest_recurring_cost}} với {{EV-SME0007-N03.largest_recurring_cost_amount}} đồng, nên rà soát khoản này trước. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
Theo dự báo, số dư thấp nhất là -3.076.525.000 đồng vào tuần 26. Như vậy doanh nghiệp thâm hụt thực tế 3.076.525.000 đồng. Cộng thêm mức đệm an toàn 271.922.000 đồng, nhu cầu vốn là 3.349.000.000 đồng. Tạm dừng khuyến nghị vay: dòng tiền ròng âm -108.768.000 đồng từ tuần 1 đến tuần 4 và tiếp tục âm -40.567.000 đồng từ tuần 5 đến tuần 8, trong khi chưa có nguồn trả nợ được chứng minh, nên khoản vay có thể kéo dài tình trạng thiếu hụt; cần xử lý vận hành và rà lại. Mỗi tháng chi vượt thu 229.490.000 đồng; khoản chi lớn nhất là Chi lương và bảo hiểm với 291.346.000 đồng, nên rà soát khoản này trước. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Luật O trượt: không có.

### 7.2 D03: không sản phẩm nào đủ điều kiện (SME0006)

Quyết định `D03`, `outcome = xu_ly_truoc_khi_vay`; danh sách `eligible` rỗng. Khi nêu một sản phẩm chưa đủ điều kiện, bản nháp phải dẫn mã luật E chặn nó (O02). Bản của template (qua đủ O01–O08):

Văn bản (có placeholder):

````text
Theo dự báo, số dư thấp nhất là {{EV-SME0006-C02.lowest}} đồng vào tuần {{EV-SME0006-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME0006-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME0006-C03}} đồng, nhu cầu vốn là {{EV-SME0006-C04.need}} đồng. Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b. Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn {{EV-SME0006-N01.document}} đến {{EV-SME0006-N01.to_date}}, nhu cầu vốn giảm còn {{EV-SME0006-N01.need_after}} đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
Theo dự báo, số dư thấp nhất là -795.125.000 đồng vào tuần 2. Như vậy doanh nghiệp thâm hụt thực tế 795.125.000 đồng. Cộng thêm mức đệm an toàn 300.019.000 đồng, nhu cầu vốn là 1.096.000.000 đồng. Hiện chưa có sản phẩm nào trong phạm vi tư vấn đủ điều kiện, nên cần xử lý các điều kiện trước khi lập hồ sơ vay. P-EXIST chưa đủ điều kiện theo E02a, E02b, E09a. P-VCB-OD chưa đủ điều kiện theo E02a, E02b, E08a, E09a. P-TCB-OD chưa đủ điều kiện theo E02a, E02b. Rẻ hơn vay: nếu nhà cung cấp đồng ý gia hạn hóa đơn AP-SME0006-0036 đến 2027-01-14, nhu cầu vốn giảm còn 528.000.000 đồng. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Luật O trượt: không có.

### 7.3 D04: không có nguồn trả nợ (SME1322)

Quyết định `D04`, `outcome = khong_nen_vay_khong_nguon_tra_no`, phạm vi `chi_vpbank`. Không có phương án được chọn nên O03 không đòi nguồn trả nợ; O02 vẫn chặn sản phẩm ngoài phạm vi VPBank hoặc sản phẩm chưa đủ điều kiện nêu mà không dẫn luật E. Bản của template (qua đủ O01–O08):

Văn bản (có placeholder):

````text
Theo dự báo, số dư thấp nhất là {{EV-SME1322-C02.lowest}} đồng vào tuần {{EV-SME1322-C02.lowest_week}}. Như vậy doanh nghiệp thâm hụt thực tế {{EV-SME1322-C02.factual_deficit}} đồng. Cộng thêm mức đệm an toàn {{EV-SME1322-C03}} đồng, nhu cầu vốn là {{EV-SME1322-C04.need}} đồng. Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Sau khi điền số:

````text
Theo dự báo, số dư thấp nhất là -653.273.000 đồng vào tuần 17. Như vậy doanh nghiệp thâm hụt thực tế 653.273.000 đồng. Cộng thêm mức đệm an toàn 30.000.000 đồng, nhu cầu vốn là 684.000.000 đồng. Không nên vay lúc này: không sản phẩm đủ điều kiện nào gắn được với khoản phải thu, đơn hàng hay vụ thu hoạch có ngày cụ thể để trả nợ, và dòng tiền không trở lại mức đệm. Đây là khuyến nghị tư vấn để doanh nghiệp tham khảo, chưa phải quyết định cấp tín dụng.
````

Luật O trượt: không có.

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
| RM sửa bản nháp | Bản sửa phải qua O01–O08 | `test_an_rm_edit_must_pass_the_output_checks_before_it_is_approved` |
| Câu trả lời vẫn trượt sau một lần sửa | Bị giữ lại; RM chỉ thấy luật trượt | `test_an_answer_that_still_fails_after_one_retry_is_withheld` |
| Tên doanh nghiệp trong câu hỏi | Bị che trước model và nhật ký | `test_the_business_name_in_a_question_is_masked_before_the_model_and_the_log` |
| Kịch bản ngoài khoảng | Engine từ chối; không ghi kịch bản | `test_an_out_of_range_what_if_is_refused_and_logs_no_scenario` |

## 8. Cách tái tạo

```bash
uv run python -c "from api import agent, assistant; print(agent.PROMPT_VERSION, assistant.ASSISTANT_PROMPT_VERSION, agent.TEMPLATE_VERSION)"
bun run test   # mọi test dùng H4B_LLM=mock, không gọi model thật
```
