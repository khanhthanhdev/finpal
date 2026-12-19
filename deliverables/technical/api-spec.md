# Đặc tả API — H4B Working Capital Advisory API

Nguồn: `apps/api/openapi.json` (FastAPI, `version 0.1.0`) và code tại commit `9d08b32` (`apps/api/api/users.py`, `cases.py`, `main.py`, `discovery.py`; `packages/engine/engine/workflow.py`). Mọi route nằm dưới `/api`, nhận và trả JSON. Tên hàm trong client sinh (`packages/api-client`) là `operationId` viết camelCase, ví dụ `record_consent` → `recordConsent`.

## Xác thực và vai trò

- **Session demo**: `POST /api/session` ghi `user_id` vào cookie có ký `h4b_session` (`SameSite=Lax`; chỉ HTTPS khi `H4B_ENV=prod` hoặc `H4B_COOKIE_SECURE=true`). Không mật khẩu, không danh tính thật. Mọi route hồ sơ đọc người dùng từ session (`current_user`); client không bao giờ tự khai vai.
- **Mã truy cập chung**: khi đặt `DEMO_ACCESS_CODE`, `POST /api/session` phải kèm `access_code` đúng (so sánh hằng thời gian), nếu không trả 401.
- **Người dùng demo** (`DEMO_USERS`): `rm-01` (vai `rm`), `td-01` (vai `tham_dinh`), `kh-sme0009`, `kh-sme1091`, `kh-sme0007`, `kh-sme0071` (vai `khach_hang`, mỗi người gắn đúng một `sme_id`).
- **Quyền**: ai được bắn sự kiện nào ở trạng thái nào chỉ do bảng `TRANSITIONS` quyết định (cuối trang). `rm` làm mọi sự kiện của người; `tham_dinh` chỉ đọc (kể cả bằng chứng, nhật ký, hỏi đáp); `khach_hang` chỉ mở hồ sơ của mình và chỉ thấy `customer_advice` sau khi RM gửi.

## Mã lỗi chung

| Mã | Khi nào |
|-|-|
| 401 | Chưa có session hợp lệ (`sign in first`); hoặc `POST /api/session` sai/thiếu mã truy cập (`wrong or missing access code`). |
| 403 | Khách hàng gọi route chỉ dành cho nhân viên: bằng chứng, nhật ký (`staff only`). |
| 404 | `sme_id` không tồn tại, **hoặc** khách hàng mở hồ sơ không phải của mình (trả 404, không lộ là hồ sơ có tồn tại); bằng chứng không có trong hồ sơ; người dùng demo không tồn tại. |
| 409 | (a) State machine từ chối sự kiện: sai trạng thái, sai vai, hoặc trượt điều kiện (thiếu đồng ý, thiếu nhận xét/lý do, bản RM sửa trượt luật O). Lần từ chối **đã được ghi** vào nhật ký trước khi trả 409; body `application/problem+json` `{"type","title":"Event rejected","status":409,"detail"}`. (b) Dựng lại hồ sơ từ nhật ký thất bại, ví dụ nhật ký ghi với `RULE_SET_VERSION` khác phiên bản hiện tại hoặc chạy lại không tái tạo được nhật ký. (c) `POST /draft` khi người gọi không phải RM hoặc hồ sơ không ở `da_tinh` (không ghi nhật ký). (d) `POST /ask` khi hồ sơ đổi trong lúc trợ lý trả lời (`ask again`). |
| 422 | Body hoặc tham số sai kiểu (kiểm tra của FastAPI/Pydantic; đây là mã lỗi duy nhất có trong `openapi.json`). |
| 502 | Model không gọi được (`AgentRunError`): `the drafting model failed: ...` (hồ sơ giữ ở `da_tinh`, RM gọi lại `POST /draft`) hoặc `the assistant model failed: ...` (không ghi gì vào nhật ký). |

## 1. Session

| Method, path | Body | Trả về | Lỗi |
|-|-|-|-|
| `GET /api/demo-users` | | `DemoUser[]`: `id`, `name`, `role`, `sme_id` | |
| `GET /api/sign-in-options` | | `{access_code_required: bool}` | |
| `POST /api/session` | `SignIn {user_id, access_code?}` | `DemoUser`; đặt cookie | 401 mã truy cập, 404 người dùng, 422 |
| `DELETE /api/session` | | 204, xóa session | |
| `GET /api/me` | | `DemoUser` | 401 |

## 2. Hồ sơ (đọc)

| Method, path | Tham số | Trả về | Lỗi |
|-|-|-|-|
| `GET /api/cases` | `q` (lọc theo `sme_id` hoặc tên, mặc định rỗng), `limit` (mặc định 50) | `CaseSummary[]`: `sme_id`, `ten_doanh_nghiep`, `loai_hinh`, `nganh`, `pham_vi_tu_van`, `ngay_chi_trong_yeu`. Khách hàng chỉ nhận hồ sơ của mình. | 401, 422 |
| `GET /api/cases/{sme_id}` | | `CaseDetail` (bên dưới) | 401, 404, 409 (b), 422 |

`CaseDetail`, cũng là body trả về của mọi sự kiện ở mục 3 trừ `ask`:

| Trường | Nội dung | Ai thấy |
|-|-|-|
| `summary` | `CaseSummary` | mọi vai |
| `state` | `moi_tao`, `da_dong_y`, `da_tinh`, `da_soan`, `cho_duyet`, `da_duyet`, `da_gui`, `da_dong` | mọi vai |
| `allowed_events` | sự kiện người đăng nhập được bắn ở trạng thái này, lấy từ `TRANSITIONS`; web chỉ hiện các nút này | mọi vai |
| `can_request_draft` | RM và hồ sơ ở `da_tinh` | |
| `cash` | `CashView`: 26 tuần, số dư thấp nhất, đoạn âm, mức đệm, nhu cầu, mã bằng chứng | nhân viên |
| `evaluation` | `EvaluationView`: quyết định D, phương án đã xếp hạng (chi phí, ngày giải ngân, nguồn trả nợ, giấy tờ P09, cờ rủi ro P10), sản phẩm và luật E trượt, hành động N, phương án VPBank, giấy tờ | nhân viên |
| `draft` | `DraftView`: `text` có placeholder, `segments` đã điền số, `model` (tên, tham số, `prompt_version`, `rm_comment`, usage), `from_template`, `edited_by_rm` | nhân viên |
| `checks` | kết quả O01–O08 của bản nháp gần nhất | nhân viên |
| `tables_only` | bản nháp và template đều trượt; RM duyệt trên bảng engine | |
| `customer_advice` | chỉ khi `da_gui`: `outcome`, `product_id`, `advice` (đã điền số, `null` nếu duyệt bảng engine), `missing_documents`, `notice`, `version` (số lần RM đã gửi) | mọi vai |
| `conversation` | `AnswerView[]` hỏi đáp của RM với trợ lý | nhân viên |

## 3. Sự kiện của hồ sơ

Mọi route dạng `POST /api/cases/{sme_id}/<sự kiện>`. Lỗi chung: 401, 404, 409 (a, b), 422.

| Route | Body | Sự kiện workflow | Kết quả chính | Lỗi riêng |
|-|-|-|-|-|
| `/consent` | `Consent {cic: bool, customer_data: bool}` | `record_consent` (rm) → `run_engine` (system) → soạn nháp (`submit_draft`, `run_checks`; tối đa hai bản của model, rồi template, rồi bảng engine) | `CaseDetail`, thường ở `cho_duyet` | 409 khi không phải RM hoặc một trong hai đồng ý là `false`; 502 model hỏng (hồ sơ ở `da_tinh`) |
| `/draft` | | soạn lại như trên; sau `return` hoặc `reopen`, nhận xét (`comment`) hoặc lý do (`reason`) của RM được che rồi đưa vào bản tóm tắt gửi model (khóa `rm_comment`) | `CaseDetail`; `draft.model.rm_comment` là `true` khi lượt soạn nhận nhận xét | 409 (c); 502 |
| `/approve` | `Approval {text?}`: bỏ trống để duyệt nguyên bản; có `text` khác bản nháp thì là bản RM sửa | `approve` | `CaseDetail` ở `da_duyet`; khách hàng chưa thấy gì | 409 khi bản sửa trượt luật O (detail liệt kê luật), không có gì để duyệt, sai vai/trạng thái |
| `/send` | | `send` | `CaseDetail` ở `da_gui`; khách hàng bắt đầu thấy `customer_advice`, `version` tăng một | 409 khi sai vai/trạng thái |
| `/return` | `Return {comment}` | `return` | `CaseDetail` ở `da_tinh`, bản nháp bị xóa; `comment` tới lượt soạn lại (`POST /draft`) | 409 khi `comment` rỗng |
| `/close` | `Closure {reason}` | `close` | `CaseDetail` ở `da_dong` | 409 khi `reason` rỗng |
| `/reopen` | `Reopening {reason}` | `reopen` | `CaseDetail` ở `da_tinh`; khách hàng thôi thấy lời khuyên; `reason` tới lượt soạn lại (`POST /draft`) | 409 khi `reason` rỗng |
| `/ask` | `Question {question, thread, context}`: câu hỏi 1–2000 ký tự, có ký tự khác khoảng trắng; `thread` là đoạn chat đang có, bỏ trống để mở đoạn mới; `context` tối đa 5 `Passage {text, evidence_ids}` RM bôi đen (mã bằng chứng hồ sơ không có bị bỏ) | `run_scenario` (0–3, mỗi kịch bản what-if một sự kiện) rồi `ask`; trạng thái không đổi | `AskResult {answer, conversation}`. `AnswerView`: `seq`, `thread`, `asked_by`, `asked_at`, `question` (đã che), `context` (đã che), `passed`, `text` và `segments` (rỗng khi bị giữ lại), `checks` (O01, O02, O04, O06, O08, O09; câu hỏi cũ giữ bộ luật lúc ghi), `model`, `scenarios` (`ScenarioView`: `number`, `rule_id`, `evidence_id`, `document`, giả định, `need_before`, `need_after`, `cost`) | 409 khi không phải RM hoặc trạng thái không cho hỏi (ghi nhật ký, trước khi gọi model), 404 khi `thread` không có, 409 (d); 502 model hỏng (không ghi gì) |

Câu trả lời trượt luật O sau một lần tự sửa vẫn trả 200 với `passed: false`, `text: null` và danh sách luật trượt.

## 4. Bằng chứng và nhật ký (chỉ nhân viên)

| Method, path | Trả về | Lỗi |
|-|-|-|
| `GET /api/cases/{sme_id}/evidence/{evidence_id}` | `EvidenceView`: `evidence_id`, `rule_id`, `subject`, `inputs`, `output`, `passed`, `fix_hint`, `rule_set_version`, `data_date`. Tra sổ của hồ sơ và sổ của các kịch bản (`EV-<sme_id>-S<n>-N01/N02`). | 401, 403, 404 (không có bằng chứng, hoặc engine chưa chạy), 409 (b) |
| `GET /api/cases/{sme_id}/audit` | `AuditEntry[]`: `seq`, `event`, `actor`, `role`, `from_state`, `to_state`, `accepted`, `detail`, `evidence_ids`, `recorded_at`. Gồm cả sự kiện bị từ chối (`accepted: false`, `detail.reason`). Bảng SQLite chỉ-thêm; trigger chặn UPDATE và DELETE. | 401, 403, 404, 409 (b) |

## 5. Công khai và khám phá

| Method, path | Trả về | Ghi chú |
|-|-|-|
| `GET /api/health` | `{status, rule_set_version, llm, prompt_version}` | không cần session |
| `GET /openapi.json`, `GET /docs` | đặc tả OpenAPI và giao diện tương tác | do FastAPI phục vụ |
| `GET /.well-known/api-catalog` | linkset RFC 9727 trỏ tới `/openapi.json` và `/docs` | không có trong `openapi.json` |
| `GET /robots.txt`, `GET /sitemap.xml` | chặn `/api/` và `/cases`; sitemap chỉ có `/login` | không có trong `openapi.json` |
| `GET /`, `GET /login` với `Accept: text/markdown` | bản Markdown của trang công khai | middleware `negotiate_markdown`; `/` còn có header `Link` |

## State machine (`TRANSITIONS`, `packages/engine/engine/workflow.py`)

| Trạng thái | Sự kiện | Vai | Trạng thái đích |
|-|-|-|-|
| `moi_tao` | `record_consent` | rm | `da_dong_y` |
| `da_dong_y` | `run_engine` | system | `da_tinh` |
| `da_tinh` | `submit_draft` | agent | `da_soan` |
| `da_soan` | `run_checks` | system | do luật O quyết định: `check_passed` → `cho_duyet`; `check_failed` → `da_tinh` (còn lượt model hoặc tới lượt template) hoặc `cho_duyet` với `tables_only` (template cũng trượt) |
| `cho_duyet` | `approve` | rm | `da_duyet` |
| `cho_duyet` | `return` | rm | `da_tinh` |
| `cho_duyet` | `close` | rm | `da_dong` |
| `da_duyet` | `send` | rm | `da_gui` |
| `da_duyet` | `reopen` | rm | `da_tinh` |
| `da_gui` | `reopen` | rm | `da_tinh` |
| `da_dong` | `reopen` | rm | `da_tinh` |
| `da_tinh` | `ask` | rm | `da_tinh` |
| `cho_duyet` | `ask` | rm | `cho_duyet` |
| `da_duyet` | `ask` | rm | `da_duyet` |
| `da_gui` | `ask` | rm | `da_gui` |
| `da_tinh` | `run_scenario` | rm | `da_tinh` |
| `cho_duyet` | `run_scenario` | rm | `cho_duyet` |
| `da_duyet` | `run_scenario` | rm | `da_duyet` |
| `da_gui` | `run_scenario` | rm | `da_gui` |

Vai `system` và `agent` chỉ do API bắn (actor `rule-engine`, `drafting-agent`, `template-writer`, `output-check`); không route nào cho người dùng bắn chúng. Sự kiện ngoài bảng, sai vai hoặc trượt điều kiện bị từ chối, được ghi với `accepted: false`, và API trả 409.
