# Finpal — Trợ lý tư vấn vốn lưu động cho RM

**English:** [README](deliverables/en/README.md), with links to every English submission document.

Finpal là tên sản phẩm; H4B là tiền tố của biến môi trường. MVP cho Vòng 2, Chủ đề 1 (AI Working Capital Financing Agent). Đề bài nằm trong `Problem.md`. Bản chạy chính thức: <https://timmi.io.vn>.

Tài liệu này mô tả code sản phẩm ở commit `b30960002a52094850b24ae4037408fcd14d6e55` (23/12/2026). Bản nộp là commit mang tag `round2-submission`: `git rev-parse "round2-submission^{commit}"` in ra mã của nó.

## Sản phẩm

### Bài toán

Nhiều SME có lãi trên sổ sách nhưng vẫn thiếu tiền: khách trả chậm, phải nhập hàng trước đơn, hóa đơn nhà cung cấp đến hạn trước. Chủ doanh nghiệp khó biết mình có cần vay không, vay bao nhiêu, sản phẩm nào hợp, tốn bao nhiêu và cần giấy tờ gì. Phía ngân hàng, RM mất nhiều công sức thủ công để trả lời những câu đó cho từng khách.

MVP này giúp RM tư vấn vốn lưu động cho một SME, từ dòng tiền đến khuyến nghị, trên một hồ sơ duy nhất. Kết luận có thể là "không nên vay".

### Ý tưởng

Một rule engine tính mọi con số và mọi kết luận: tiền thiếu bao nhiêu, khi nào, sản phẩm nào đủ điều kiện, chi phí bao nhiêu, có nên vay không. Mỗi luật ghi một bản ghi bằng chứng (evidence) gồm đầu vào và kết quả. Agent soạn nháp chỉ giải thích kết quả đó bằng lời. Nó không tự viết con số mà viết placeholder `{{evidence_id.field}}` trỏ vào sổ bằng chứng. Mười luật O (O01–O08, O10, O11) kiểm tra mọi bản nháp trước khi RM thấy. RM duyệt rồi khách hàng mới thấy khuyến nghị; sản phẩm không bao giờ duyệt vay, giải ngân hay ký gì.

### Luồng sử dụng

1. **Đồng ý**: khách tự đồng ý cho tra CIC và dùng dữ liệu trên tài khoản của mình, hoặc RM ghi nhận đồng ý khách đưa trên giấy hay qua điện thoại, kèm kênh. Chưa có đồng ý thì engine và agent không chạy. Khách thu hồi đồng ý thì hồ sơ dừng, khách thôi thấy khuyến nghị, nhật ký giữ nguyên.
2. **Engine**: tính dòng tiền (C), điều kiện sản phẩm theo Phụ lục A (E), chi phí (P), hành động không cần vay (N), quyết định (D), phương án VPBank thay thế cho hồ sơ thị trường (V), rồi hạn xử lý và điều kiện bàn giao thẩm định (H).
3. **Soạn nháp**: agent viết lời khuyên từ kết quả engine, con số dạng placeholder.
4. **Kiểm tra**: luật O chạy trên bản nháp. Không qua thì agent soạn lại.
5. **RM xem xét**: RM xem bản nháp cạnh bảng số liệu và bằng chứng của engine, rồi sửa, duyệt, trả lại (kèm nhận xét; agent soạn lại và nhận nhận xét đó, đã che, trong bản tóm tắt), hoặc đóng hồ sơ. Bản RM sửa cũng phải qua đủ luật O. RM mở lại được hồ sơ đã duyệt, đã gửi hoặc đã đóng; lý do mở lại cũng đến lượt soạn lại.
6. **Khách hàng**: chỉ thấy hồ sơ của mình, chỉ sau khi RM duyệt nội dung rồi bấm gửi (hai bước riêng; mỗi lần gửi có một số phiên bản), với con số đã điền từ sổ bằng chứng và lời nhắc rằng đây là tư vấn, không phải quyết định cấp tín dụng.
7. **Giấy tờ và bàn giao**: khách đánh dấu từng giấy tờ là "đã có" hoặc "hẹn nộp" kèm ngày (không tải tệp). RM yêu cầu bổ sung, ghi kết quả xác minh và ETA phản hồi của đầu mối tín dụng; mỗi dữ kiện chạy lại đúng luật H đọc nó (H01 so ETA với hạn chi, H02 kiểm ba điều kiện bàn giao) trong sổ bằng chứng riêng. Đủ ba điều kiện thì RM xuất gói bàn giao cho thẩm định. RM cũng ghi nhà cung cấp hay người mua đồng ý hoặc từ chối; khi biện pháp được đồng ý kịp hạn chi và lấp đủ nhu cầu, H03 chọn nó làm kế hoạch chính, và bản nháp viết trước đó phải soạn lại. Hàng đợi của RM xếp các việc theo hạn xử lý của H01.

Ai được làm gì ở trạng thái nào nằm trong bảng `TRANSITIONS` của `packages/engine/engine/workflow.py`. Mọi sự kiện, kể cả sự kiện bị từ chối, được ghi vào nhật ký kiểm toán chỉ-thêm.

### Ngôn ngữ

Giao diện có bản tiếng Việt và tiếng Anh, người đọc đổi ngay trên trang. Bản nháp và câu trả lời của trợ lý được viết bằng ngôn ngữ của người yêu cầu; bản RM sửa giữ ngôn ngữ của bản nháp. Văn bản đã viết không được dịch lại. Luật O kiểm tra cả hai ngôn ngữ và tìm lời bị cấm ở cả hai. Tên sản phẩm giữ tiếng Việt vì lấy từ danh mục của ban tổ chức.

### Khi model hỏng

Có ba tầng dự phòng:

1. Model thật soạn nháp (được tự sửa một lần trong mỗi lượt).
2. Hai bản nháp liên tiếp không qua luật O thì một template tất định soạn lời từ chính kết quả engine. Template cũng phải qua luật O.
3. Template cũng không qua thì RM nhận bảng số liệu của engine, không kèm lời nào.

Model không gọi được thì hồ sơ giữ ở trạng thái đã tính cho đến khi RM yêu cầu soạn lại.

### Trợ lý hỏi đáp cho RM

Từ khi engine đã tính, kể cả sau khi đã gửi khách, RM hỏi được một agent thứ hai về kết quả của engine, ở khung trợ lý. Trợ lý chỉ giải thích: con số là placeholder như bản nháp, và câu trả lời phải qua O01, O02, O04, O06, O08 và O09 (được tự sửa một lần). RM hỏi tiếp được trong cùng một đoạn chat và bôi đen một đoạn trên màn hình hồ sơ để hỏi kèm; trợ lý tìm bằng chứng bằng công cụ `find_evidence` và `get_evidence`. Câu trả lời không qua thì RM chỉ thấy các luật bị trượt. Câu hỏi được che tên doanh nghiệp, mã số thuế và số tài khoản trước khi gửi model và ghi nhật ký. Prompt nằm ở `apps/api/prompts/assistant.md`; mã hash của nó được ghi cùng mỗi câu trả lời.

Mỗi câu hỏi là một sự kiện `ask` của RM, không đổi trạng thái hồ sơ. Chuyên viên thẩm định đọc được cuộc hỏi đáp; khách hàng không bao giờ thấy nó.

### Kịch bản giả định (what-if)

RM hỏi được "nếu nhà cung cấp gia hạn 60 ngày thì sao?" hay "nếu người mua trả sớm một nửa với chiết khấu 8%?". Trợ lý gọi công cụ `run_scenario`, và engine chạy lại N01 (nhà cung cấp gia hạn) hoặc N02 (người mua trả sớm) với giả định của RM: số ngày gia hạn, phần trăm chứng từ được lùi hoặc thu sớm, và mức chiết khấu năm.

- **Giới hạn**: chỉ trên đúng chứng từ engine đã chọn cho N01 hoặc N02 của hồ sơ; hồ sơ không có hành động đó thì không chạy được. Giả định phải nằm trong khoảng ở `params.py` (gia hạn 1–90 ngày, 10–100% chứng từ, chiết khấu 0–36%/năm); ngoài khoảng thì engine từ chối và trợ lý nói lý do. Tối đa ba kịch bản cho một câu hỏi.
- **Sổ bằng chứng riêng**: mỗi kịch bản ghi vào sổ của riêng nó, mã dạng `EV-SME0009-S1-N01`. Sổ bằng chứng của hồ sơ, hành động N và quyết định D không đổi. Câu trả lời trích được placeholder từ sổ của hồ sơ và của kịch bản; bản nháp gửi khách thì không (O01 trượt).
- **Chỉ cho RM**: thẻ kịch bản hiện dưới câu trả lời, nhãn "Kịch bản tham khảo · Kết luận hồ sơ giữ nguyên". Kịch bản không vào bản nháp, quyết định hay màn hình khách hàng.
- **Sự kiện**: mỗi kịch bản là một sự kiện `run_scenario` của RM, không đổi trạng thái, ghi giả định và kết quả, đứng ngay trước sự kiện `ask` dùng nó (`ask` ghi số thứ tự kịch bản). Khi dựng lại hồ sơ, engine tính lại kịch bản từ giả định đã ghi, và kết quả phải khớp đúng bản đã lưu.

### Đăng nhập demo

Không có mật khẩu và không có danh tính thật. Người dùng chọn một người dùng demo trong `apps/api/api/users.py`: một RM, một chuyên viên thẩm định, và bốn khách hàng ứng với bốn hồ sơ demo (SME0009, SME1091, SME0007, SME0071). Server ghi vai vào session cookie có ký; mọi route đọc vai từ session, client không tự khai vai.

Khách của hồ sơ khác tạo tài khoản ở màn đăng nhập bằng mã số thuế và mã xác minh một lần (`apps/api/api/accounts.py`). Mã số thuế chỉ dùng để tìm hồ sơ, không được lưu. Sandbox không gửi SMS hay email, nên mã xác minh hiện ngay trên màn hình.

Bản demo công khai có thể đặt `DEMO_ACCESS_CODE`: khi đó phải nhập mã truy cập chung trước khi chọn người dùng hoặc tạo tài khoản khách.

## Chạy MVP

Cần [Bun](https://bun.sh) ≥ 1.4 và [uv](https://docs.astral.sh/uv/) ≥ 0.8. uv tự cài Python 3.11+ nếu máy chưa có.

```bash
bun install          # package JS cho mọi workspace
uv sync --all-packages   # môi trường Python chung tại .venv
bun run dev          # API tại :8000, web tại http://localhost:5173 (Vite chuyển /api sang API)
```

| Lệnh | Việc |
|-|-|
| `bun run gen` | Xuất OpenAPI từ FastAPI rồi sinh client TypeScript, schema valibot và hook TanStack Query |
| `bun run typecheck` | Kiểm tra kiểu toàn bộ TypeScript, sau khi sinh lại client |
| `bun run test` | Test engine rồi test API (pytest) |
| `bun run build` | Build web vào `apps/web/dist` |
| `bun run lint`, `bun run format` | Kiểm tra và định dạng code |

Turborepo chạy các lệnh trên theo đúng thứ tự phụ thuộc và bỏ qua phần không đổi. Gọi `turbo run <task>`, không gọi `turbo <task>`.

| Thư mục | Nội dung |
|-|-|
| `packages/engine` | Rule engine: dòng tiền, điều kiện sản phẩm, chi phí, quyết định, sổ bằng chứng, luật O, state machine hồ sơ |
| `apps/api` | FastAPI bọc engine, agent soạn nháp, nhật ký kiểm toán; đăng nhập giả lập bằng session cookie có ký |
| `packages/api-client` | Code sinh từ `apps/api/openapi.json`, không sửa tay |
| `apps/web` | React + Vite + TanStack Router/Query, Zustand cho trạng thái giao diện, Tailwind, Recharts |

Cấu hình nằm trong biến môi trường hoặc file `.env` ở gốc repo; `.env.example` liệt kê mọi biến, và `apps/api/api/settings.py` kiểm tra kiểu của chúng khi khởi động. Với `H4B_ENV=prod`, API từ chối chạy nếu chưa đặt `H4B_SESSION_SECRET`, và chỉ gửi cookie qua HTTPS.

Nhật ký kiểm toán là trạng thái duy nhất được lưu, trong SQLite tại `H4B_APP_DB` (mặc định `var/app.sqlite`). Trigger chặn mọi lệnh UPDATE và DELETE. Khi API khởi động lại, mỗi hồ sơ được dựng lại bằng cách chạy lại các sự kiện trong nhật ký. Nếu nhật ký được ghi với một `RULE_SET_VERSION` khác phiên bản hiện tại, API từ chối mở hồ sơ thay vì âm thầm tính lại bằng luật mới. `uv run --package h4b-api python -m api.seed reset` cất nhật ký sang `app.<giờ UTC>.sqlite` và tạo file mới (`--if-stale`: chỉ khi có hồ sơ ghi theo bộ luật khác); `python -m api.seed samples` ghi đồng ý cho 10 hồ sơ mẫu chưa có nhật ký để agent soạn nháp. Tắt API trước khi reset. Bản production tự chạy cả hai khi deploy (`deploy/README.md`).

### Chạy như production

```bash
bun run build
H4B_ENV=prod H4B_SESSION_SECRET=... uv run --package h4b-api uvicorn api.main:app --port 8000
```

API phục vụ luôn bản build của web tại cùng cổng, kèm `/api/health`.

### Truy vết agent bằng Phoenix

```bash
uvx --from arize-phoenix phoenix serve     # giao diện tại http://localhost:6006
H4B_OTLP_ENDPOINT=http://localhost:6006/v1/traces bun run dev
```

Mỗi lần soạn nháp tạo một trace `write_draft` gồm lượt chạy agent, lời gọi model và lời gọi tool. `trace_id` được ghi vào bản ghi `submit_draft` trong nhật ký kiểm toán. Nội dung trong span chỉ là những gì model thấy: bản tóm tắt đã che dữ liệu cá nhân và văn bản dạng placeholder.

### Docker và deploy

`Dockerfile` build một image duy nhất: API phục vụ cả web trên cổng 8000, hồ sơ lưu trong volume `/data`. `deploy/compose.yaml` chạy image đó sau Caddy (HTTPS tự động khi có domain). CI build image ở mỗi lần chạy; với `main`, CI đẩy image lên GHCR và, khi đã cấu hình server, deploy qua SSH. Cách cài server lần đầu và các biến cần đặt trên GitHub nằm trong `deploy/README.md`.

```bash
docker build -t h4b . && docker run -p 8000:8000 -e H4B_SESSION_SECRET=dev -e H4B_COOKIE_SECURE=false h4b
```

### Agent soạn nháp và model

Agent dùng PydanticAI. Nó chỉ viết lời: kết luận và sản phẩm do engine quyết định, mọi con số là placeholder trỏ vào sổ bằng chứng. Mọi thứ gửi cho model, prompt hay kết quả tool, đều đã che tên doanh nghiệp, mã số thuế và số tài khoản. System prompt nằm ở `apps/api/prompts/system.md`, và mã hash của nó được ghi vào nhật ký kiểm toán ở mỗi bản nháp.

| Biến môi trường | Mặc định | Ý nghĩa |
|-|-|-|
| `H4B_LLM` | `mock` | `mock`: model giả lập tất định, không cần key; `openai`: mọi endpoint tương thích OpenAI |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | | Endpoint, key và tên model khi `H4B_LLM=openai` |
| `LLM_OUTPUT_MODE` | `tool` | `tool`, `native` (JSON schema) hoặc `prompted` cho endpoint không hỗ trợ tool calling |
| `LLM_TEMPERATURE` | `0.2` | |
| `DEMO_ACCESS_CODE` | trống | Mã truy cập chung trước khi đăng nhập demo |
| `H4B_HIDE_NAMES` | trống | `true`: mọi doanh nghiệp hiện là "Doanh nghiệp <sme_id>", dùng khi quay màn hình |

Kết quả chạy thử ngày 23/12/2026: `or-deepseek-v4.1-flash-1214` (DeepSeek V4.1 Flash) qua UnoRouter, `LLM_OUTPUT_MODE=tool`, qua đủ mười luật O01–O08, O10 và O11 ở bản nháp đầu trong 24/24 lần chạy, không lần nào phải tự sửa: bốn hồ sơ demo, mỗi hồ sơ ba lần bằng tiếng Việt và ba lần bằng tiếng Anh.

```bash
H4B_LLM=openai LLM_BASE_URL=https://api.unorouter.com/v1 LLM_API_KEY=... \
LLM_MODEL=or-deepseek-v4.1-flash-1214 bun run dev
```

## Testing

### Chạy test

```bash
bun run test
```

Lệnh này chạy pytest cho engine (`packages/engine/tests`, 239 test) rồi cho API (`apps/api/tests`, 64 test). Mọi test dùng `H4B_LLM=mock`, không cần key và không gọi model thật.

### Các bộ test

| File | Kiểm tra |
|-|-|
| `packages/engine/tests/test_engine.py` | Điều kiện sản phẩm khớp từng dòng trong `practice_set/practice_t1_eligibility.csv` (684 dòng, đúng luật E đầu tiên bị trượt theo Phụ lục A); số dư thấp nhất, tuần thấp nhất và tuần âm đầu tiên khớp `practice_t1_cashflow.csv`; mức an toàn và nhu cầu vốn khớp sáu ví dụ trong `samples/vi_du_tinh_huong.md`; bốn hồ sơ demo; chi phí factoring tính tay; thứ hạng phương án; phạm vi tư vấn; phương án VPBank thay thế; hành động N01–N03; kịch bản giả định N01/N02 tính lại trong sổ riêng (SME0009 gia hạn 60 ngày cho nhu cầu 4.632.000.000) và bị từ chối khi ngoài khoảng; giấy tờ theo từng phương án; mọi con số truy được về bằng chứng; cùng dữ liệu cho cùng bằng chứng |
| `packages/engine/tests/test_workflow.py` | State machine: khách không thấy gì trước khi duyệt, sự kiện ngoài `TRANSITIONS` bị từ chối và vẫn được ghi, không có đồng ý thì không đọc dữ liệu, chuyển sang template sau hai bản nháp hỏng, bản RM sửa phải qua luật O, trả lại phải có nhận xét, mở lại, và chạy lại nhật ký dựng lại đúng hồ sơ (hoặc từ chối nếu không tái tạo được) |
| `packages/engine/tests/test_output_check.py` | Luật O01–O08, O10 và O11: bản nháp hợp lệ qua hết; mỗi bản nháp xấu (con số không có placeholder, sai kết luận hoặc sản phẩm, sản phẩm ngoài phạm vi, thiếu nguồn trả nợ, lời ngụ ý đã duyệt vay, thiếu phương án VPBank, lộ dữ liệu cá nhân hoặc hồ sơ khác, thiếu hành động không vay, dùng tiền vay trả nợ cũ, sai hoặc thiếu tiêu đề mục, kế hoạch chính không nêu biện pháp đối tác đã đồng ý) trượt đúng luật của nó |
| `apps/api/tests/test_api.py` | Luồng qua API: cần session và mã truy cập, khách chỉ mở hồ sơ của mình, chỉ RM ghi nhận đồng ý, agent soạn rồi bản nháp đến RM, template và bảng engine khi model hỏng, model mất kết nối, duyệt, sửa, trả lại, đóng, mở lại, khởi động lại dựng hồ sơ từ nhật ký, nhật ký không sửa xóa được, không tên doanh nghiệp, mã số thuế hay số tài khoản nào đến model hoặc nhật ký |

Mười luật của bản nháp, O01–O08, O10 và O11:

| Luật | Bản nháp trượt khi |
|-|-|
| O01 | Có con số không phải placeholder, placeholder không trỏ vào bằng chứng của hồ sơ này, hoặc `{{ }}` bọc thứ không phải mã bằng chứng (như `{{P-VCB-OD}}`) |
| O02 | Kết luận hoặc sản phẩm khác quyết định D; nêu sản phẩm ngoài phạm vi; nêu sản phẩm không đủ điều kiện mà không dẫn luật E chặn nó; câu chữ khuyến nghị một sản phẩm khác sản phẩm D chọn, hoặc bất kỳ sản phẩm nào khi D không cho vay ("Nên vay P-VCB-OD" ở SME0007); hoặc khuyến nghị vay mà gọi thiếu hụt là cơ cấu hay dẫn hai khối tuần âm của D02 |
| O03 | Khuyến nghị vay mà không dẫn nguồn trả nợ có ngày của phương án được chọn; không nêu rủi ro của khoản vay; hoặc không nói khoản vay cần tài sản bảo đảm khi engine ghi cờ `can_tsbd` |
| O04 | Có lời nói hoặc ngụ ý khoản vay đã được duyệt, sẽ giải ngân hay được cam kết |
| O05 | Hồ sơ thị trường chọn sản phẩm không phải VPBank mà không nêu phương án VPBank gần nhất (và luật chặn nó, nếu có) |
| O06 | Lộ tên doanh nghiệp, mã số thuế, số tài khoản, hoặc nhắc hồ sơ khác |
| O07 | Bỏ sót một hành động không cần vay mà engine tìm được; hoặc nêu khoảng chi vượt thu (N03) mà không nhắc cách tăng biên lợi nhuận |
| O08 | Gợi ý dùng tiền vay để trả hoặc đảo nợ hiện có, kể cả khi gõ không dấu |
| O10 | Không chia đúng các mục theo kết luận: mỗi tiêu đề `## <tiêu đề>` một dòng, đúng thứ tự, không thêm bớt (`SECTIONS` trong `output_check.py`). Cho vay: Vì sao doanh nghiệp thiếu tiền, Cách vay được khuyến nghị, Chi phí và nguồn trả nợ, Việc nên làm; không cần vốn: Dòng tiền của doanh nghiệp, Việc nên làm; chưa nên vay: Vì sao doanh nghiệp thiếu tiền, Vì sao chưa nên vay, Việc nên làm. Khi đối tác đã đồng ý và H03 chọn biện pháp đó làm kế hoạch chính, mục "Kế hoạch chính" đứng sau mục đầu và "Cách vay được khuyến nghị" đổi thành "Khoản vay dự phòng" (`sections()`) |
| O11 | Khi H03 chọn biện pháp đối tác đã đồng ý làm kế hoạch chính, mục "Kế hoạch chính" không trích bằng chứng của biện pháp đó, hoặc trích bằng chứng của khoản vay (DR-08, DQ-12) |

### Bốn hồ sơ demo

`test_demo_cases_match_expected_results` ghim luật D, số dư thấp nhất, tuần thấp nhất và nhu cầu vốn của cả bốn. Số dưới đây lấy từ engine với `RULE_SET_VERSION` 0.7.0 (bản 0.5.0 thêm nhóm H, bản 0.6.0 thêm output cho H01, bản 0.7.0 thêm H03 và output cho N; không bản nào đổi số ở đây). "Nhu cầu" là số tiền cần bơm để số dư không xuống dưới mức an toàn trong 26 tuần, làm tròn lên triệu đồng; số dư âm theo định nghĩa Phụ lục A được báo riêng.

#### SME0009 — thiếu vốn, nhiều phương án (thị trường)

- **Đầu vào**: công ty phân phối hàng tiêu dùng nhập hàng trước đơn, phạm vi thị trường, CIC nhóm 1, có hàng tồn làm tài sản bảo đảm. Tiền khả dụng 679.344.000. Khoản chi trọng yếu ngày 25/12/2026.
- **Engine**: số dư âm từ tuần 4, thấp nhất −4.959.512.000 ở tuần 4. Mức an toàn 345.848.000, nhu cầu 5.306.000.000, tiền trở lại trên mức an toàn ở tuần 21. Quyết định **D05 `tai_tro_thieu_hut`**, chọn **P-MB-WC** cho 5.306.000.000, phủ 100%, kịp ngày chi, chi phí 247.268.322. Nguồn trả nợ là dòng tiền phục hồi ở tuần 21 (28/04/2027). P-VPB-REV cũng phủ đủ và kịp nhưng đắt hơn 38.499.755, nên được nêu là phương án VPBank thay thế kèm chênh lệch chi phí. Năm sản phẩm đủ điều kiện. Hành động N01 (xin nhà cung cấp lùi 30 ngày hóa đơn đến hạn 25/12) chỉ giảm nhu cầu còn 4.806.000.000, không thay được khoản vay.
- **Vì sao đúng**: mục 7 yêu cầu định lượng và định thời nhu cầu, so sánh ít nhất hai phương án và nêu phương án VPBank nếu liên quan. Các sản phẩm `tu_van_vpbank` bị loại vì đây là hồ sơ thị trường (mục 5.1, điều kiện 1). Phương án được xếp theo kịp ngày chi và phủ nhu cầu trước, rồi theo tổng chi phí; P-MB-WC rẻ nhất trong nhóm phủ đủ và kịp. Mục 6.3 được đáp ứng vì sản phẩm đứng đầu không phải VPBank.

#### SME1091 — tư vấn trong phạm vi VPBank

- **Đầu vào**: công ty cơ khí chế tạo, phạm vi `chi_vpbank`, ngân hàng chính VPBank, CIC nhóm 2, không có tài sản bảo đảm, có khoản phải thu lớn đã xác nhận. Tiền khả dụng 1.722.765.000. Khoản chi trọng yếu ngày 19/12/2026.
- **Engine**: số dư âm từ tuần 3, thấp nhất −3.157.704.000 ở tuần 4. Mức an toàn 877.044.000, nhu cầu 4.035.000.000, phục hồi ở tuần 11. Quyết định **D05 `tai_tro_thieu_hut`**, chọn **P-VPB-FACT** (bao thanh toán) cho 4.035.000.000, dưới 80% hóa đơn đã xác nhận 5.519.000.000 đến hạn 11/02/2027. Dùng 66 ngày, lãi 13,7%/năm, chi phí 116.097.452. Các sản phẩm VPBank khác chỉ phủ một phần (P-VPB-OD-HDDT và P-VPB-GROW 500.000.000 mỗi sản phẩm, P-VPB-LIMIT 134.259.000). Hai hành động không cần vay: N02 xin người mua trả sớm hóa đơn đó vào 17/12, chi phí chiết khấu 50.805.041, rẻ hơn factoring và đưa nhu cầu về 0; N01 xin lùi hóa đơn nhà cung cấp 4,8 tỷ, đưa nhu cầu về 3.498.000.000.
- **Vì sao đúng**: mục 5.1 chỉ cho tư vấn sản phẩm VPBank, và mục 7 yêu cầu so sánh chúng với nhau và với phương án không vay. Mục 6.2 yêu cầu nguồn trả nợ có tên và ngày: ở đây là hóa đơn cụ thể và ngày 11/02/2027. Hành động N phụ thuộc người mua hoặc nhà cung cấp đồng ý, nên engine giữ khoản tài trợ làm khuyến nghị và bản nháp buộc phải nêu cả N01, N02 (O07) để RM bàn với khách phương án rẻ hơn trước. Không có phương án VPBank thay thế vì mọi sản phẩm đã là VPBank.

#### SME0007 — không nên vay (thị trường)

- **Đầu vào**: công ty logistics, phạm vi thị trường, CIC nhóm 1, có bất động sản bảo đảm. Biên lợi nhuận gộp 15,24% trong khi chi phí vận hành bằng 25,14% doanh thu. Tiền khả dụng 231.134.000.
- **Engine**: số dư âm từ tuần 4 và đi xuống đến cuối kỳ, thấp nhất −3.076.525.000 ở tuần 26; tiền không bao giờ trở lại mức an toàn. Nhu cầu 3.349.000.000. Quyết định **D02 `khong_nen_vay_thieu_hut_co_cau`**, không chọn sản phẩm nào, dù sáu sản phẩm đủ điều kiện và P-VCB-OD có thể phủ đủ. Lý do ghi trong bằng chứng: hai khối 4 tuần liền nhau có dòng tiền ròng âm (tuần 1–4: −108.768.000 sau khi cắt khoản chi đột biến tuần 4 về trung vị; tuần 5–8: −40.567.000), và không có hóa đơn, đơn hàng hay vụ thu hoạch nào để trả nợ. Thay vào đó, N03 nêu khoảng cần đóng mỗi tháng bằng cắt chi phí hoặc tăng biên: 229.490.000.
- **Vì sao đúng**: mục 7 hỏi liệu khoản vay có tài trợ cho lỗ kéo dài không và nên làm gì thay. Ở đây có: chi phí vận hành vượt lợi nhuận gộp, nên khoản vay chỉ lấp lỗ mà không có nguồn trả (mục 6.2 bắt buộc nêu nguồn trả nợ). Ngân hàng có thể duyệt không có nghĩa là nên vay; đây là ca "không nên vay" mà mục 8 yêu cầu.

#### SME0071 — ca đội chọn: hành động không vay đủ phủ thiếu hụt

- **Đầu vào**: công ty cơ khí chế tạo, phạm vi thị trường, CIC nhóm 1, có bất động sản bảo đảm, đủ năm giấy tờ chung trong hồ sơ tín dụng. Tiền khả dụng 560.324.000. Khoản chi trọng yếu ngày 21/12/2026.
- **Engine**: số dư âm từ tuần 3, thấp nhất −1.433.614.000 ở tuần 4. Mức an toàn 285.256.000, nhu cầu 1.719.000.000, phục hồi ngay ở tuần 7. Quyết định **D05 `tai_tro_thieu_hut`**, chọn **P-VCB-OD** (thấu chi có bảo đảm) cho 1.719.000.000, dùng 41 ngày, chi phí 27.518.129; nguồn trả nợ là dòng tiền phục hồi tuần 7 (20/01/2027). P-VPB-REV là phương án VPBank thay thế, đắt hơn 11.524.364. N01: nếu nhà cung cấp lùi 30 ngày hóa đơn đến hạn 21/12, nhu cầu về 0. P-EXIST bị loại vì dưới mức vay tối thiểu (P07); sản phẩm tài trợ chuỗi bị chặn ở E07.
- **Vì sao chọn và vì sao đúng**: ca này cho thấy điểm khác của giải pháp: thiếu hụt ngắn có thể giải quyết mà không cần vay, và bản nháp không được giấu điều đó (O07). Engine vẫn chuẩn bị khoản thấu chi rẻ nhất, kịp ngày chi, phòng khi nhà cung cấp không đồng ý, vì hành động N chỉ là lời khuyên có điều kiện. Nó cũng cho thấy giấy tờ theo từng phương án (thấu chi có bảo đảm thêm hồ sơ tài sản bảo đảm) và lý do từng sản phẩm bị loại.

### Edge case có test

- **Chưa có đồng ý**: thiếu đồng ý tra CIC hoặc đồng ý dùng dữ liệu thì engine và agent không chạy, không có bằng chứng nào, và lần thử bị từ chối vẫn được ghi; người không phải RM không ghi nhận được đồng ý (`test_nothing_is_read_without_consent`, `test_without_consent_the_engine_and_the_agent_never_run`, `test_only_the_rm_records_consent_and_a_refusal_is_logged`).
- **Chỉ phạm vi VPBank**: hồ sơ `chi_vpbank` chỉ thấy sản phẩm VPBank; hồ sơ thị trường không thấy sản phẩm `tu_van_vpbank` (`test_vpbank_scope_offers_only_vpbank_products`, `test_market_case_excludes_vpbank_only_products`).
- **Đoạn âm còn mở ở cuối kỳ**: mỗi đoạn số dư âm được báo riêng, kể cả đoạn kéo đến tuần 26 (`test_separate_negative_stretches_are_reported_one_by_one`, `test_the_rm_sees_each_negative_stretch_as_c02_reports_it`).
- **Bản nháp hỏng**: hai bản nháp trượt thì template soạn; template trượt thì RM nhận bảng engine; bản nháp đến muộn khi hồ sơ đã đổi trạng thái bị bỏ (`test_two_failed_drafts_hand_over_to_the_template`, `test_a_failed_template_leaves_the_engine_tables`, `test_a_draft_written_while_the_case_moved_on_is_dropped`).
- **Lời trả nợ cũ gõ không dấu**: "tra no cu" và các biến thể vẫn trượt O08, còn "kiểm tra", "cụ thể", "cam kết" và câu mô tả việc trả khoản vay mới thì không (`test_debt_repayment_wording_fails_without_diacritics`, `test_unaccented_or_colliding_words_do_not_fail_o08`).
- Thêm: không có nhu cầu thì không định giá phương án (D01); nợ quá hạn chặn mọi sản phẩm (D03); không nguồn trả nợ thì không vay; phương án dưới mức tối thiểu hoặc dùng quá kỳ hạn bị loại; phủ một phần (D06) và không đủ nguồn (D07); hộ kinh doanh không dùng được sản phẩm doanh nghiệp.

## Giả định và giới hạn

- **Tham số phương pháp là của đội**, không phải điều kiện bắt buộc: mức an toàn, ngưỡng phủ 70%/45%, khối 4 tuần, hệ số chi đột biến, vị trí lãi suất theo nhóm CIC, mức vay tối thiểu, số ngày nhà cung cấp lùi hạn. Tất cả nằm trong `packages/engine/engine/params.py` kèm lý do. Phiên bản hiện tại là `RULE_SET_VERSION = "0.7.0"`. Đổi tham số thì phải tăng phiên bản, và hồ sơ ghi bằng phiên bản cũ sẽ từ chối chạy lại; khi đó chạy `python -m api.seed reset --if-stale`.
- **Bảng giấy tờ theo sản phẩm (P09) là giả định của đội**, đang chờ xác nhận. Gói dữ liệu chỉ có giấy tờ chung của hồ sơ; giấy tờ riêng theo nguồn tài trợ được suy từ hồ sơ tín dụng theo Thông tư 39/2016/TT-NHNN.
- **Lãi suất là minh họa**, trừ số được ghi là công khai trong `financing_products.co_so_lai_suat`. Đây không phải biểu phí.
- **Dự báo**: engine dùng bảng dự báo 26 tuần có sẵn trong bộ dữ liệu, không tự dự báo.
- **Chưa làm trong MVP**: thiếu hụt tại đúng thời điểm thanh toán trong tuần (engine tính theo số dư cuối tuần); mức 2 và 3 của hồ sơ tín dụng.
- **Danh tính chỉ là demo**: không mật khẩu, không đăng nhập thật.
- **Một tiến trình API**: trạng thái hồ sơ dựng lại từ nhật ký trong một tiến trình; chưa chạy nhiều bản API song song.
- **Model**: mặc định `H4B_LLM=mock`, không cần key. Chạy model thật bằng `H4B_LLM=openai` cùng `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_OUTPUT_MODE` (xem kết quả chạy thử ở trên). Dù model nào, con số và kết luận vẫn do engine quyết định.

## Phần giả lập và tài nguyên bên thứ ba

### Phần giả lập

- **Khách hàng và số liệu**: toàn bộ là bộ dữ liệu giả lập của ban tổ chức, không có khách hàng thật.
- **Đăng nhập và mã xác minh**: người dùng demo có sẵn, không mật khẩu; mã xác minh hiện trên màn hình thay cho SMS hay email.
- **Tra CIC, phản hồi của đối tác và của đầu mối tín dụng**: RM hoặc khách ghi tay trên màn hình; hệ thống không kết nối CIC, ngân hàng hay nhà cung cấp nào.
- **Giấy tờ và gói bàn giao**: chỉ ghi trạng thái, không tải tệp và không gửi sang hệ thống thẩm định.
- **Model giả lập**: `H4B_LLM=mock` dùng cho test và chạy thử không cần key. Bản chạy chính thức dùng model thật.

### Tài nguyên bên thứ ba

| Tài nguyên | Dùng để | Giấy phép |
|-|-|-|
| DeepSeek V4.1 Flash, gọi qua cổng tương thích OpenAI | Soạn nháp và trả lời RM | Dịch vụ, theo điều khoản của nhà cung cấp |
| FastAPI, Pydantic, PydanticAI | API, kiểm tra kiểu, agent | MIT |
| Uvicorn, itsdangerous | Chạy API, ký session cookie | BSD-3-Clause |
| OpenAI SDK, OpenTelemetry | Gọi model, truy vết | Apache-2.0 |
| React, TanStack Query và Router, Recharts, Valibot, Zustand, Tailwind CSS, Vite | Giao diện web | MIT |
| Be Vietnam Pro, JetBrains Mono | Phông chữ | OFL-1.1 |
| Caddy | HTTPS và proxy trên server | Apache-2.0 |
| Arize Phoenix | Xem trace của agent, không bắt buộc | Elastic License 2.0 |

Nguồn của số liệu thị trường nằm trong `deliverables/en/brd/market-sources.md`. Phiên bản chính xác của từng package nằm trong `bun.lock` và `uv.lock`.

## Bộ dữ liệu của ban tổ chức

Bộ dữ liệu giả lập cho bài toán vốn lưu động của doanh nghiệp vừa và nhỏ tại Việt Nam. Ngày chốt số liệu là **03/12/2026**. Đơn vị tiền là **VND**, trừ một số tài khoản và hóa đơn xuất khẩu ghi bằng USD rồi quy đổi theo tỷ giá cố định của bộ dữ liệu.

Đây không phải dữ liệu khách hàng và không phải sao kê thật. Lãi suất chỉ là số công khai khi `financing_products.co_so_lai_suat` ghi `cong_khai`. Các mức còn lại là minh họa, không phải biểu phí.

### Vì sao bài toán được thu hẹp

Đề bài ban đầu gộp nhiều nghiệp vụ dòng tiền: chi tiêu và ngân sách, công nợ phải thu/phải trả, và thanh khoản. Góp ý chuyên gia là SME không nên ôm cả cụm nghiệp vụ đó. Việc hữu ích hơn là đi trọn một quyết định.

Bộ dữ liệu đi theo đề xuất đó: **AI Working Capital Financing Agent**.

Một SME có hợp đồng hoặc kỳ thanh toán sắp tới. Agent phải làm bốn việc, trên cùng một hồ sơ:

1. Xác định có thiếu vốn lưu động trong kỳ dự báo hay không, và thiếu bao nhiêu.
2. So sánh các kênh tài trợ mà doanh nghiệp thực sự đủ điều kiện.
3. Đề xuất phương án rẻ, kịp ngày chi, và phủ được lỗ hổng. Đôi khi phương án đúng là không vay.
4. Chỉ ra hồ sơ còn thiếu nếu muốn trình khoản tài trợ, rồi nêu lợi ích ròng bằng tiền.

Chi tiêu định kỳ, hóa đơn và công nợ vẫn có trong dữ liệu vì chúng là đầu vào của dự báo tiền. Chúng không phải sản phẩm riêng để thi.

### Quy mô

1.350 hồ sơ. 1.000 hồ sơ đầu là SME đa ngân hàng. 300 hồ sơ tiếp theo là doanh nghiệp chỉ được đối chiếu sản phẩm VPBank. 50 hồ sơ cuối là hộ kinh doanh, cũng nằm trong tập VPBank.

Mỗi hồ sơ có khách hàng, nhà cung cấp, tài khoản, sao kê 12 tháng, công nợ, chi phí định kỳ và dự báo 26 tuần. Số dòng từng file nằm trong `data/manifest.json`.

Đội thi nhận `data/`, `docs/`, `samples/` và `practice_set/`. Đáp án và tình huống thiết kế do ban tổ chức giữ, không phát cho đội.

|File đội thi|Vai trò|
|-|-|
|`data/working_capital_cases.csv`|Một dòng một hồ sơ. Không có tình huống thiết kế, nhu cầu vốn đã tính, nhãn hay đoạn giải thích.|
|`data/weekly_cashflow_forecast.csv`|26 tuần số dư, thu và chi. Không có cột mức thiếu.|
|`data/financing_products.csv`|Điều kiện sản phẩm. Cột `co_so_lai_suat` nói số nào lấy từ website, số nào là minh họa.|
|`data/bank_transactions.csv`|Sao kê từ 01/12/2025 đến trước 03/12/2026.|
|`data/working_capital.sqlite`|Các bảng đội thi được phép đọc.|

Các bảng còn lại trong `data/`: hồ sơ rút gọn, khách hàng, nhà cung cấp, tài khoản, phải thu, phải trả, chi phí định kỳ, đơn hàng, lãi lỗ 12 tháng, checklist hồ sơ và khó khăn vận hành. Checklist phát cho đội không có cột nhóm sản phẩm mà ban tổ chức đã chọn.

Đề bài, điều kiện sản phẩm bắt buộc và tiêu chí chấm nằm trong **đề bài Vòng 2, Chủ đề 1 (bản Light)**. Khi tài liệu trong gói này khác đề bài, đề bài được ưu tiên. Tập luyện tập 50 hồ sơ (`practice_set/`) cho số dư tham chiếu và kết quả đủ điều kiện để đội tự kiểm tra.

### Cách mở

SQLite phù hợp hơn Excel với file sao kê (khoảng 208.000 dòng).

```bash
sqlite3 data/working_capital.sqlite
```

```sql
SELECT case_id, loai_hinh, nganh, pham_vi_tu_van, tien_kha_dung_vnd
FROM working_capital_cases
WHERE sme_id = 'SME0001';
```

Một số truy vấn mẫu nằm trong `docs/queries.sql`. Đáp án không nằm trong SQLite phát cho đội.

CSV dùng UTF-8 có BOM để Excel hiển thị tiếng Việt. Khóa nối là `sme_id`. Hóa đơn và giao dịch có khóa riêng.

### Luồng nghiệp vụ

```text
Hồ sơ SME
  → dự báo tuần (tiền đầu kỳ, thu, chi, mức an toàn)
  → nhu cầu vốn = số tiền cần bơm để số dư không xuống dưới mức an toàn
  → với mỗi sản phẩm: đủ điều kiện không, vay được bao nhiêu, hết bao nhiêu tiền, có kịp ngày chi không
  → chọn phương án tham chiếu hoặc từ chối
  → checklist giấy tờ còn thiếu
  → lợi nhuận gộp giữ được trừ chi phí vốn
```

`docs/recommendation-logic.md` mô tả một luật tham chiếu minh bạch. Đội thi được phép ra phương án khác nếu giải thích được bằng chi phí, thời gian và rủi ro.

1.000 hồ sơ thị trường được phân tầng theo nhiều tình huống kinh doanh, không theo tần suất thị trường. 350 hồ sơ `pham_vi_tu_van = chi_vpbank` chỉ được tư vấn trên sản phẩm VPBank. Agent đạt yêu cầu khi đi từ số dư, công nợ, ngày chi và chính sách sản phẩm ra kết luận.

Nhu cầu vốn không được ghi sẵn. Đội tự tính từ số dư cuối tuần và quy tắc mức an toàn trong `docs/recommendation-logic.md`.

### Những gì cố ý không mô phỏng

* Thuế GTGT, thuế thu nhập doanh nghiệp, thưởng Tết.
* Thị phần ngân hàng thật. Tên ngân hàng trong 1.000 hồ sơ thị trường chỉ để sản phẩm có chủ thể quen thuộc.
* Lãi suất tuyệt đối cho những nhóm VPBank mà website chỉ nêu mức giảm so với lãi suất cơ sở. Xem `docs/vpbank-public-snapshot.md`.
* `NhanhVon` và `VonLinhHoat` là tổ chức cho vay giả lập.
* Tỷ giá USD/VND cố định **25.400**, chỉ để quy đổi trong bộ dữ liệu.
* Số dư USD không được tự động cộng vào dự báo VND.
* Dự báo tuần là mô hình doanh thu chạy đều cộng khoản đột biến. Không cộng thêm một lần nữa các hóa đơn mở, vì phần thu của vòng vốn đã nằm trong dự báo.
* Sao kê quá khứ khớp số dư đầu kỳ và số dư ngày 03/12/2026. Sao kê không phải là dự báo.
