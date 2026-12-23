# Đặc tả API — Finpal (H4B Working Capital Advisory API)

Nguồn: `apps/api/openapi.json` (FastAPI, `version 0.1.0`) và code của `main` ngày 23/12/2026, `RULE_SET_VERSION` 0.7.0 (`apps/api/api/users.py`, `cases.py`, `main.py`, `discovery.py`; `packages/engine/engine/workflow.py`). Mọi route nằm dưới `/api`, nhận và trả JSON. Tên hàm trong client sinh (`packages/api-client`) là `operationId` viết camelCase, ví dụ `record_consent` → `recordConsent`.

## Xác thực và vai trò

- **Session demo**: `POST /api/session` ghi `user_id` vào cookie có ký `h4b_session` (`SameSite=Lax`; chỉ HTTPS khi `H4B_ENV=prod` hoặc `H4B_COOKIE_SECURE=true`). Không mật khẩu, không danh tính thật. Mọi route hồ sơ đọc người dùng từ session (`current_user`); client không bao giờ tự khai vai.
- **Mã truy cập chung**: khi đặt `DEMO_ACCESS_CODE`, `POST /api/session` phải kèm `access_code` đúng (so sánh hằng thời gian), nếu không trả 401.
- **Người dùng demo** (`DEMO_USERS`): `rm-01` (vai `rm`), `td-01` (vai `tham_dinh`), `kh-sme0009`, `kh-sme1091`, `kh-sme0007`, `kh-sme0071` (vai `khach_hang`, mỗi người gắn đúng một `sme_id`).
- **Tài khoản khách** (`apps/api/api/accounts.py`): khách của hồ sơ không nằm trong `DEMO_USERS` tạo tài khoản bằng mã số thuế và mã xác minh một lần (mục 1). Session ghi `account_sme_id`; người dùng là `kh-<sme_id>` với vai `khach_hang`.
- **Quyền**: ai được bắn sự kiện nào ở trạng thái nào chỉ do bảng `TRANSITIONS` quyết định (cuối trang). `rm` ghi đồng ý thay khách (kèm kênh), duyệt, gửi, xác minh, ghi ETA, bàn giao; `tham_dinh` đọc và ghi ý kiến khi hồ sơ chờ duyệt; `khach_hang` chỉ mở hồ sơ của mình, tự đồng ý và thu hồi, đánh dấu giấy tờ, và chỉ thấy `customer_advice` sau khi RM gửi.

## Mã lỗi chung

Câu trong `detail` viết bằng tiếng Việt vì người dùng đọc trên màn hình; chúng lấy từ `thong_bao_loi` và `ly_do_tu_choi` trong `packages/engine/engine/terms.vi.json`.

| Mã | Khi nào |
|-|-|
| 401 | Chưa có session hợp lệ, hoặc `POST /api/session` sai hay thiếu mã truy cập. |
| 403 | Khách hàng gọi route chỉ dành cho nhân viên: bằng chứng, nhật ký. |
| 404 | `sme_id` không tồn tại, **hoặc** khách hàng mở hồ sơ không phải của mình (trả 404, không lộ là hồ sơ có tồn tại); bằng chứng không có trong hồ sơ; người dùng demo không tồn tại. |
| 409 | (a) State machine từ chối sự kiện: sai trạng thái, sai vai, hoặc trượt điều kiện (thiếu đồng ý, thiếu nhận xét/lý do, bản RM sửa trượt luật O). Lần từ chối **đã được ghi** vào nhật ký trước khi trả 409; body `application/problem+json` `{"type","title":"Event rejected","status":409,"detail"}`. (b) Dựng lại hồ sơ từ nhật ký thất bại, ví dụ nhật ký ghi với `RULE_SET_VERSION` khác phiên bản hiện tại hoặc chạy lại không tái tạo được nhật ký. (c) `POST /draft` khi người gọi không phải RM hoặc hồ sơ không ở `da_tinh` (không ghi nhật ký). (d) `POST /ask` khi hồ sơ đổi trong lúc trợ lý trả lời; RM hỏi lại. |
| 422 | Body hoặc tham số sai kiểu (kiểm tra của FastAPI/Pydantic; đây là mã lỗi duy nhất có trong `openapi.json`). |
| 502 | Model không gọi được (`AgentRunError`). Khi soạn nháp, hồ sơ giữ ở `da_tinh` và RM gọi lại `POST /draft`. Khi hỏi trợ lý, không ghi gì vào nhật ký. Phản hồi chỉ có câu thông báo chung; nguyên nhân kỹ thuật ghi vào log của server. |

## 1. Session

| Method, path | Body | Trả về | Lỗi |
|-|-|-|-|
| `GET /api/demo-users` | | `DemoUser[]`: `id`, `name`, `role`, `sme_id` | |
| `GET /api/sign-in-options` | | `{access_code_required: bool}` | |
| `POST /api/session` | `SignIn {user_id, access_code?}` | `DemoUser`; đặt cookie | 401 mã truy cập, 404 người dùng, 422 |
| `DELETE /api/session` | | 204, xóa session | |
| `GET /api/me` | | `DemoUser` | 401 |
| `POST /api/accounts/code` | `CodeRequest {tax_code, access_code?}` | `CodeSent {challenge_id, expires_at, demo_code}`. Mã số thuế chỉ dùng để tìm `sme_id`, không lưu, không ghi nhật ký. Sandbox trả mã trong `demo_code` thay cho SMS hay email | 401 mã truy cập, 404 không hồ sơ nào có mã số thuế này, 422 |
| `POST /api/accounts/verify` | `CodeCheck {challenge_id, code}` | `SignedUp {user, created}`; đặt cookie. Mã sống 10 phút, dùng một lần, sai 5 lần thì hủy; `created` là `false` khi tài khoản đã có | 401 mã hết hạn hoặc sai, 422 |

## 2. Hồ sơ (đọc)

| Method, path | Tham số | Trả về | Lỗi |
|-|-|-|-|
| `GET /api/cases` | `q` (lọc theo `sme_id` hoặc tên, mặc định rỗng), `scope` (phạm vi tư vấn), `state` (trạng thái), `sort` (`sme_id` mặc định, `ten_doanh_nghiep` hoặc `ngay_chi_trong_yeu`), `descending` (mặc định `false`), `limit` (mặc định 50, cắt sau khi sắp xếp) | `CaseSummary[]`: `sme_id`, `ten_doanh_nghiep`, `loai_hinh`, `nganh`, `pham_vi_tu_van`, `ngay_chi_trong_yeu`. Khách hàng chỉ nhận hồ sơ của mình. | 401, 422 |
| `GET /api/cases/recent` | | `RecentCase[]`: `sme_id`, `ten_doanh_nghiep`, `state`, `updated_at` của mọi hồ sơ đã có nhật ký, cho thanh bên của nhân viên | 401, 403 |
| `GET /api/cases/{sme_id}` | | `CaseDetail` (bên dưới) | 401, 404, 409 (b), 422 |
| `GET /api/cases/queue` | | `Queue {counts, outcomes, urgencies, items, unreadable}`: việc của nhân viên đang đăng nhập trên mọi hồ sơ có nhật ký; `outcomes` đếm hồ sơ theo kết luận D; `urgencies` đếm hồ sơ có việc theo mức độ gấp. `QueueItem`: `sme_id`, `ten_doanh_nghiep`, `state`, `kind`, `item`, `text` (câu mô tả việc theo mẫu cố định), `processing_deadline` (H01), `days_left` (số ngày từ hôm nay theo giờ Việt Nam tới hạn, âm khi đã qua), `urgency` (`qua_han`, `hom_nay`, `gan_han` trong 7 ngày, `binh_thuong`), `evidence_id`, `outcome`, `outcome_evidence_id`; xếp theo hạn gần nhất, hồ sơ không có hạn xếp cuối. `unreadable`: hồ sơ ghi ở bộ luật khác | 401, 403 |
| `GET /api/cases/{sme_id}/handoff` | | `HandoffPackage` của lần bàn giao gần nhất (mục 3) | 401, 403, 404 chưa bàn giao, 409 (b) |

`CaseDetail`, cũng là body trả về của mọi sự kiện ở mục 3 trừ `/ask`, `/ask/stream` và `/handoff`:

| Trường | Nội dung | Ai thấy |
|-|-|-|
| `summary` | `CaseSummary` | mọi vai |
| `state` | `moi_tao`, `da_dong_y`, `da_tinh`, `da_soan`, `cho_duyet`, `da_duyet`, `da_gui`, `da_dong`, `da_thu_hoi` | mọi vai |
| `today` | ngày hôm nay theo giờ Việt Nam, để hiển thị; engine không đọc | mọi vai |
| `funds_date_passed` | `true` khi ngày có vốn (P02) của phương án được chọn đã qua, nên ước tính cần cập nhật | nhân viên; khách sau khi RM gửi |
| `level` | mức tiếp nhận: 1 chưa có kết quả engine, 2 hoặc 3 theo H02 | mọi vai |
| `tasks` | `TaskView[]` việc của vai đang đăng nhập: `kind`, `item`, `item_name`, `status` (`can_lam`, `da_hen`, `cho`, `xong`), `due` | mọi vai |
| `progress` | `{done, total}` trên việc của khách | mọi vai |
| `documents` | `DocumentStatus[]`: `code`, `name`, `available`, `status` (`co_san`, `thieu`, `chua_kiem`, `hen_nop`, `cho_xac_minh`, `can_bo_sung`, `da_xac_minh`), `due`, `history` (mọi lần đánh dấu và xác minh) | mọi vai |
| `eta` | `EtaView` của lần chạy H01 mới nhất: `deadline`, `latest_response`, `processing_deadline`, `response_eta`, `funds_eta`, `funds_after_response`, `bridge_days` và `disburse_days` (đầu vào của H01: phản hồi muộn nhất = hạn chi + số ngày khách tự xoay − số ngày giải ngân), `next_update`, `timing`, `days_to_deadline`, và nghĩa vụ trọng yếu (`critical_bill`, `critical_bill_supplier`, `critical_bill_amount`, `bills_due_on_critical_date`) | nhân viên |
| `handoff` | `HandoffView` của lần chạy H02 mới nhất: `level`, `ready`, ba điều kiện, `missing_documents`, lần bàn giao nếu có | nhân viên |
| `plan` | `PlanView` của lần chạy H03 mới nhất: `main_plan` (`phi_tin_dung`, `khoan_vay`, `khong_vay`), `action`, `action_evidence_id`, `responses` (câu trả lời của đối tác) | nhân viên |
| `stated_need` | nhu cầu vốn khách tự ước tính: `amount`, `purpose`, `needed_by`, `at`; chỉ để tham khảo, không luật nào đọc | mọi vai |
| `opinions` | `OpinionView[]` ý kiến của thẩm định: `by_name`, `recorded_at`, `stance`, `note` | nhân viên |
| `document_counts`, `milestones` | số giấy tờ theo trạng thái; các mốc hồ sơ khách theo dõi được | mọi vai |
| `uncertainties`, `profile` | điểm RM còn phải xác minh; thông tin doanh nghiệp và quan hệ ngân hàng | nhân viên |
| `lifecycle` | các trạng thái hồ sơ đã qua, theo nhật ký | nhân viên |
| `rereviews` | `RereviewView[]`: mỗi lần H01, H02 hoặc H03 chạy lại, kết luận trước và sau, mã bằng chứng cũ và mới | nhân viên |
| `allowed_events` | sự kiện người đăng nhập được bắn ở trạng thái này, lấy từ `TRANSITIONS`; web chỉ hiện các nút này | mọi vai |
| `can_request_draft` | RM và hồ sơ ở `da_tinh` | |
| `cash` | `CashView`: 26 tuần, số dư thấp nhất, đoạn âm, mức đệm, nhu cầu, mã bằng chứng | nhân viên |
| `evaluation` | `EvaluationView`: quyết định D, phương án đã xếp hạng (chi phí, ngày giải ngân, nguồn trả nợ, giấy tờ P09, cờ rủi ro P10), sản phẩm và luật E trượt, hành động N, phương án VPBank, giấy tờ | nhân viên |
| `draft` | `DraftView`: `text` có placeholder, `segments` đã điền số và ghi sản phẩm bằng tên như khách sẽ đọc, `model` (tên, tham số, `prompt_version`, `rm_comment`, usage), `from_template`, `edited_by_rm` | nhân viên |
| `checks` | kết quả O01–O08, O10 và O11 của bản nháp gần nhất | nhân viên |
| `tables_only` | bản nháp và template đều trượt; RM duyệt trên bảng engine | |
| `customer_advice` | chỉ khi `da_gui`: `outcome`, `product_id`, `product_name` và `provider` (tên sản phẩm và ngân hàng, `null` khi không có phương án được chọn), `advice` (đã điền số, sản phẩm ghi bằng tên thay cho mã; `null` nếu duyệt bảng engine), `missing_documents`, `notice`, `version` (số lần RM đã gửi), `next_update` (H01), `approved_at`, `approved_by`, `amount` (P01), `funds_date` (P02), `data_date` (ngày P02 bắt đầu tính) | mọi vai |
| `conversation` | `AnswerView[]` hỏi đáp của RM với trợ lý | nhân viên |

## 3. Sự kiện của hồ sơ

Mọi route dạng `POST /api/cases/{sme_id}/<sự kiện>`. Lỗi chung: 401, 404, 409 (a, b), 422.

| Route | Body | Sự kiện workflow | Kết quả chính | Lỗi riêng |
|-|-|-|-|-|
| `/consent` | `Consent {cic: bool, customer_data: bool, tax_invoice?: bool, channel?}`; `channel` là `giay` hoặc `dien_thoai`, bắt buộc khi RM ghi | khách: `give_consent`; RM: `record_consent`; rồi `run_engine` (system) → soạn nháp (`submit_draft`, `run_checks`; tối đa hai bản của model, rồi template, rồi bảng engine). Đồng ý lại từ `da_thu_hoi` ghi `facts_expired: true`: dữ kiện ghi ở vòng trước hết hiệu lực, nhật ký giữ nguyên | `CaseDetail`, thường ở `cho_duyet` | 409 khi vai thẩm định, một trong hai đồng ý bắt buộc là `false`, hoặc RM thiếu kênh; 502 model hỏng (hồ sơ ở `da_tinh`) |
| `/withdraw-consent` | `Withdrawal {reason?}` | `withdraw_consent` (khách) | `CaseDetail` ở `da_thu_hoi`; kết quả, bản nháp và bản đã gửi bị bỏ khỏi hồ sơ, nhật ký giữ nguyên | 409 khi không phải khách hoặc sai trạng thái |
| `/documents/{code}` | `DocumentMark {status, due?, note?}`; `status` là `da_co` hoặc `hen_nop` (kèm `due`) | `mark_document` (khách) | `CaseDetail`; lần đánh dấu vào `documents[].history` | 409 khi giấy tờ không trong danh sách, thiếu ngày hẹn, sai vai/trạng thái |
| `/document-requests` | `DocumentRequest {codes, note?}` | `request_documents` (rm) | `CaseDetail`; mỗi giấy tờ thành việc của khách | 409 khi mã giấy tờ không trong danh sách |
| `/verifications` | `Verification {item, result, note?}`; `item` là mã giấy tờ, `nguon_tra_no`, hoặc `han_muc_hien_huu` khi có phương án rút hạn mức hiện hữu; `result` là `dat` hoặc `khong_dat` | `record_verification` (rm); H02 chạy lại trong sổ `EV-<sme_id>-F<n>-H02` | `CaseDetail` với `handoff` mới và một dòng `rereviews` | 409 khi `khong_dat` không kèm ghi chú, mục không có trong hồ sơ |
| `/stated-need` | `NeedStatement {amount, purpose, needed_by?}`; `amount` là số nguyên đồng lớn hơn 0, `purpose` theo danh sách `NEED_PURPOSES` | `state_need` (khách) | `CaseDetail` với `stated_need` mới | 422 khi số tiền không phải số nguyên từ 1 đến 1.000 tỷ đồng; 409 khi mục đích hoặc ngày không hợp lệ, sai vai/trạng thái |
| `/partner-responses` | `PartnerResponse {action, response, note?}`; `action` là `N01` hoặc `N02`, `response` là `dong_y` hoặc `tu_choi` | `record_partner_response` (rm); H03 chạy lại trong sổ `EV-<sme_id>-F<n>-H03` | `CaseDetail` với `plan` mới; khi kế hoạch chính đổi, bản nháp cũ thành việc `soan_lai` | 409 khi hồ sơ không có hành động đó, từ chối mà không có ghi chú |
| `/opinion` | `Opinion {stance, note?}`; `stance` là `dong_y`, `luu_y` hoặc `khong_dong_y` | `record_opinion` (thẩm định) khi hồ sơ ở `cho_duyet` | `CaseDetail` với `opinions` mới; không chặn việc duyệt | 409 khi `luu_y` hoặc `khong_dong_y` mà thiếu ghi chú, sai vai/trạng thái |
| `/eta` | `EtaRecord {response_eta?, next_update?, note?}` (ngày ISO) | `record_eta` (rm); H01 chạy lại trong sổ `EV-<sme_id>-F<n>-H01` | `CaseDetail` với `eta` mới và một dòng `rereviews` | 409 khi không có ETA mà cũng không có ghi chú lý do |
| `/handoff` | | `hand_off` (rm) | `HandoffPackage`: `case_id`, `rule_set_version`, `handed_off_by`, `handed_off_at`, `level`, `outcome`, `product_id`, `need`, `eta`, `handoff`, `documents`, `evidence_ids` | 409 khi hồ sơ chưa ở `da_gui`, H02 mới nhất chưa cho mức 3, hoặc lần chạy H02 đó đã bàn giao |
| `/draft` | | soạn lại như trên; sau `return` hoặc `reopen`, nhận xét (`comment`) hoặc lý do (`reason`) của RM được che rồi đưa vào bản tóm tắt gửi model (khóa `rm_comment`) | `CaseDetail`; `draft.model.rm_comment` là `true` khi lượt soạn nhận nhận xét | 409 (c); 502 |
| `/approve` | `Approval {text?}`: bỏ trống để duyệt nguyên bản; có `text` khác bản nháp thì là bản RM sửa | `approve` | `CaseDetail` ở `da_duyet`; khách hàng chưa thấy nội dung khuyến nghị | 409 khi bản được duyệt, kể cả nguyên bản, trượt luật O theo H03 mới nhất (detail liệt kê luật), hồ sơ chỉ có bảng số mà H03 đã là `phi_tin_dung`, không có gì để duyệt, sai vai/trạng thái |
| `/send` | | `send` | `CaseDetail` ở `da_gui`; khách hàng bắt đầu thấy `customer_advice`, `version` tăng một | 409 khi sai vai/trạng thái, hoặc bản đã duyệt không còn theo kế hoạch chính H03 mới nhất (RM mở lại để soạn lại) |
| `/return` | `Return {comment}` | `return` | `CaseDetail` ở `da_tinh`, bản nháp bị xóa; `comment` tới lượt soạn lại (`POST /draft`) | 409 khi `comment` rỗng |
| `/close` | `Closure {reason}` | `close` | `CaseDetail` ở `da_dong` | 409 khi `reason` rỗng |
| `/reopen` | `Reopening {reason}` | `reopen` | `CaseDetail` ở `da_tinh`; khách hàng thôi thấy lời khuyên; `reason` tới lượt soạn lại (`POST /draft`) | 409 khi `reason` rỗng |
| `/ask` | `Question {question, thread, context}`: câu hỏi 1–2000 ký tự, có ký tự khác khoảng trắng; `thread` là đoạn chat đang có, bỏ trống để mở đoạn mới; `context` tối đa 5 `Passage {text, evidence_ids}` RM bôi đen (mã bằng chứng hồ sơ không có bị bỏ) | `run_scenario` (0–3, mỗi kịch bản what-if một sự kiện) rồi `ask`; trạng thái không đổi | `AskResult {answer, conversation}`. `AnswerView`: `seq`, `thread`, `asked_by`, `asked_at`, `question` (đã che), `context` (đã che), `passed`, `text` và `segments` (rỗng khi bị giữ lại), `checks` (O01, O02, O04, O06, O08, O09; câu hỏi cũ giữ bộ luật lúc ghi), `model`, `scenarios` (`ScenarioView`: `number`, `rule_id`, `evidence_id`, `document`, giả định, `need_before`, `need_after`, `cost`) | 409 khi không phải RM hoặc trạng thái không cho hỏi (ghi nhật ký, trước khi gọi model), 404 khi `thread` không có, 409 (d); 502 model hỏng (không ghi gì) |
| `/ask/stream` | như `/ask` | như `/ask` | Server-sent events: `AskStep` (bước đang làm), `AskSentence` (từng câu đã qua luật O), `AskRestart` (cả câu trả lời trượt, viết lại), cuối cùng `AskDone` chứa `AskResult` | 401 và 422 trả như HTTP thường; lỗi còn lại (404, 409, 502) đến dưới dạng sự kiện `AskFailed {status, detail}` vì luồng đã mở |

Câu trả lời trượt luật O sau một lần tự sửa vẫn trả 200 với `passed: false`, `text: null` và danh sách luật trượt.

## 4. Bằng chứng và nhật ký (chỉ nhân viên)

| Method, path | Trả về | Lỗi |
|-|-|-|
| `GET /api/cases/{sme_id}/evidence/{evidence_id}` | `EvidenceView`: `evidence_id`, `rule_id`, `subject`, `inputs`, `output`, `passed`, `fix_hint`, `rule_set_version`, `data_date`. Tra sổ của hồ sơ, sổ của các kịch bản (`EV-<sme_id>-S<n>-N01/N02`) và sổ của các lần rà lại (`EV-<sme_id>-F<n>-H01/H02/H03`). | 401, 403, 404 (không có bằng chứng, hoặc engine chưa chạy), 409 (b) |
| `GET /api/cases/{sme_id}/audit` | `AuditEntry[]`: `seq`, `event`, `actor`, `role`, `from_state`, `to_state`, `accepted`, `detail`, `evidence_ids`, `recorded_at`, `segments` (văn bản của `submit_draft` và `approve` đã điền số, sản phẩm ghi bằng tên; rỗng ở sự kiện khác hoặc khi hồ sơ chưa có kết quả engine). Gồm cả sự kiện bị từ chối (`accepted: false`, `detail.reason`). Bảng SQLite chỉ-thêm; trigger chặn UPDATE và DELETE. | 401, 403, 404, 409 (b) |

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
| `moi_tao`, `da_thu_hoi` | `give_consent` | khach_hang | `da_dong_y` |
| `moi_tao`, `da_thu_hoi` | `record_consent` | rm | `da_dong_y` |
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui`, `da_dong` | `withdraw_consent` | khach_hang | `da_thu_hoi` |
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
| `cho_duyet` | `record_opinion` | tham_dinh | `cho_duyet` |
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `mark_document` | khach_hang | không đổi |
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `request_documents`, `record_verification`, `record_eta`, `record_partner_response` | rm | không đổi |
| `moi_tao`, `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `state_need` | khach_hang | không đổi |
| `da_gui` | `hand_off` | rm | `da_gui` |

Vai `system` và `agent` chỉ do API bắn (actor `rule-engine`, `drafting-agent`, `template-writer`, `output-check`); không route nào cho người dùng bắn chúng. Sự kiện ngoài bảng, sai vai hoặc trượt điều kiện bị từ chối, được ghi với `accepted: false`, và API trả 409.
