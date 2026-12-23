# API specification: Finpal (H4B Working Capital Advisory API)

Sources: `apps/api/openapi.json` (FastAPI, `version 0.1.0`) and the code on `main` as of 23/12/2026, `RULE_SET_VERSION` 0.7.0 (`apps/api/api/users.py`, `cases.py`, `main.py`, `discovery.py`; `packages/engine/engine/workflow.py`). Every route is under `/api` and accepts and returns JSON. Function names in the generated client (`packages/api-client`) are the `operationId` in camelCase, for example `record_consent` → `recordConsent`.

State names, roles and field values are Vietnamese without accents, as in the code. States: `moi_tao` new, `da_dong_y` consent recorded, `da_tinh` computed, `da_soan` drafted, `cho_duyet` awaiting approval, `da_duyet` approved but not sent, `da_gui` sent, `da_dong` closed, `da_thu_hoi` consent withdrawn. Roles: `rm` relationship manager, `tham_dinh` credit appraisal, `khach_hang` customer.

## Authentication and roles

- **Demo session**: `POST /api/session` writes `user_id` to the signed cookie `h4b_session` (`SameSite=Lax`; HTTPS only when `H4B_ENV=prod` or `H4B_COOKIE_SECURE=true`). There is no password and no real identity. Every case route reads the user from the session (`current_user`); the client never states its own role.
- **Shared access code**: when `DEMO_ACCESS_CODE` is set, `POST /api/session` must include the correct `access_code` (compared in constant time), otherwise it returns 401.
- **Demo users** (`DEMO_USERS`): `rm-01` (role `rm`), `td-01` (role `tham_dinh`), and `kh-sme0009`, `kh-sme1091`, `kh-sme0007`, `kh-sme0071` (role `khach_hang`, each tied to exactly one `sme_id`).
- **Customer accounts** (`apps/api/api/accounts.py`): customers whose case is not in `DEMO_USERS` create an account with a tax code and a one-time verification code (section 1). The session records `account_sme_id`; the user is `kh-<sme_id>` with role `khach_hang`.
- **Permissions**: the `TRANSITIONS` table alone decides who may fire which event in which state (end of this page). `rm` records consent on the customer's behalf (with its channel), approves, sends, verifies, records the ETA and hands off; `tham_dinh` reads, and records an opinion while the case awaits approval; `khach_hang` opens only their own case, gives and withdraws consent, marks documents, and sees `customer_advice` only after the RM sends it.

## Language

The header `X-Lang` (`vi` or `en`) carries the language the reader chose in the interface; without it, the language is `vi`. It decides the language of the text written by that request: the draft made by `/consent` and `/draft`, and the answer of `/ask` and `/ask/stream`. An RM edit sent to `/approve` keeps the draft's language. `draft`, `customer_advice` and each `AnswerView` state theirs in `lang`. A text already written is not translated when the reader switches language.

Everything else the API returns, such as task sentences and error messages, is in Vietnamese; the web app translates it for a reader who chose English.

## Common error codes

Messages in `detail` are in Vietnamese, and the web app shows them in the reader's language. They come from `thong_bao_loi` and `ly_do_tu_choi` in `packages/engine/engine/terms.vi.json`.

| Code | When |
|-|-|
| 401 | No valid session, or `POST /api/session` with a wrong or missing access code. |
| 403 | A customer calls a route for staff only, such as evidence or the audit log. |
| 404 | The `sme_id` does not exist, **or** a customer opens a case that is not theirs (404 does not reveal that the case exists); the evidence is not in the case; the demo user does not exist. |
| 409 | (a) The state machine refuses the event: wrong state, wrong role or a failed condition (missing consent, missing comment or reason, an RM edit that fails the O rules). The refusal is **already logged** when 409 is returned; the body is `application/problem+json` `{"type","title":"Event rejected","status":409,"detail"}`. (b) The case cannot be rebuilt from the log, for example because the log was written under another `RULE_SET_VERSION` or the replay does not reproduce it. (c) `POST /draft` when the caller is not an RM or the case is not in `da_tinh` (not logged). (d) `POST /ask` when the case changed while the assistant was answering; the RM asks again. |
| 422 | The body or a parameter has the wrong type (FastAPI/Pydantic validation; this is the only error code listed in `openapi.json`). |
| 502 | The model cannot be called (`AgentRunError`). When drafting, the case stays in `da_tinh` and the RM calls `POST /draft` again. When asking, nothing is written to the audit log. The response carries a general message; the technical cause is written to the server log only. |

## 1. Session

| Method, path | Body | Returns | Errors |
|-|-|-|-|
| `GET /api/demo-users` | | `DemoUser[]`: `id`, `name`, `role`, `sme_id` | |
| `GET /api/sign-in-options` | | `{access_code_required: bool}` | |
| `POST /api/session` | `SignIn {user_id, access_code?}` | `DemoUser`; sets the cookie | 401 access code, 404 user, 422 |
| `DELETE /api/session` | | 204, ends the session | |
| `GET /api/me` | | `DemoUser` | 401 |
| `POST /api/accounts/code` | `CodeRequest {tax_code, access_code?}` | `CodeSent {challenge_id, expires_at, demo_code}`. The tax code is used only to find the `sme_id`; it is not stored or logged. The sandbox returns the code in `demo_code` in place of SMS or email | 401 access code, 404 no case has this tax code, 422 |
| `POST /api/accounts/verify` | `CodeCheck {challenge_id, code}` | `SignedUp {user, created}`; sets the cookie. The code lasts 10 minutes, works once and is voided after 5 wrong attempts; `created` is `false` when the account already exists | 401 expired or wrong code, 422 |

## 2. Cases (read)

| Method, path | Parameters | Returns | Errors |
|-|-|-|-|
| `GET /api/cases` | `q` (filter by `sme_id` or name, empty by default), `scope` (advisory scope), `state`, `sort` (`sme_id` by default, `ten_doanh_nghiep` or `ngay_chi_trong_yeu`), `descending` (default `false`), `limit` (default 50, applied after sorting) | `CaseSummary[]`: `sme_id`, `ten_doanh_nghiep` (business name), `loai_hinh` (type), `nganh` (industry), `pham_vi_tu_van` (scope), `ngay_chi_trong_yeu` (critical payment date). Customers receive only their own case. | 401, 422 |
| `GET /api/cases/recent` | | `RecentCase[]`: `sme_id`, `ten_doanh_nghiep`, `state`, `updated_at` of every case with a log, for the staff sidebar | 401, 403 |
| `GET /api/cases/{sme_id}` | | `CaseDetail` (below) | 401, 404, 409 (b), 422 |
| `GET /api/cases/queue` | | `Queue {counts, outcomes, urgencies, items, unreadable}`: the tasks of the signed-in staff member across every case with a log. `outcomes` counts cases by D conclusion; `urgencies` counts cases with tasks by urgency. `QueueItem`: `sme_id`, `ten_doanh_nghiep`, `state`, `kind`, `item`, `text` (a sentence built from a fixed pattern), `processing_deadline` (H01), `days_left` (from today in Vietnam to the deadline, negative once it has passed), `urgency` (`qua_han` overdue, `hom_nay` today, `gan_han` within 7 days, `binh_thuong` normal), `evidence_id`, `outcome`, `outcome_evidence_id`; ordered by nearest deadline, with cases without a deadline last. `unreadable`: cases logged under another rule set | 401, 403 |
| `GET /api/cases/{sme_id}/handoff` | | `HandoffPackage` of the latest handoff (section 3) | 401, 403, 404 not handed off, 409 (b) |

`CaseDetail` is also the response body of every event in section 3 except `/ask`, `/ask/stream` and `/handoff`:

| Field | Content | Visible to |
|-|-|-|
| `summary` | `CaseSummary` | all roles |
| `state` | `moi_tao`, `da_dong_y`, `da_tinh`, `da_soan`, `cho_duyet`, `da_duyet`, `da_gui`, `da_dong`, `da_thu_hoi` | all roles |
| `today` | today's date in Vietnam, for display; the engine does not read it | all roles |
| `funds_date_passed` | `true` when the chosen option's funds date (P02) is before today, so the estimate needs an update | staff; customers once the advice is sent |
| `level` | intake level: 1 no engine results yet, 2 or 3 from H02 | all roles |
| `tasks` | `TaskView[]`, tasks of the signed-in role: `kind`, `item`, `item_name`, `status` (`can_lam` to do, `da_hen` scheduled, `cho` waiting, `xong` done), `due` | all roles |
| `progress` | `{done, total}` over the customer's tasks | all roles |
| `documents` | `DocumentStatus[]`: `code`, `name`, `available`, `status` (`co_san` on file, `thieu` missing, `chua_kiem` not checked, `hen_nop` to be submitted, `cho_xac_minh` awaiting verification, `can_bo_sung` more needed, `da_xac_minh` verified), `due`, `history` (every mark and verification) | all roles |
| `eta` | `EtaView` of the latest H01 run: `deadline`, `latest_response`, `processing_deadline`, `response_eta`, `funds_eta`, `funds_after_response`, `bridge_days` and `disburse_days` (H01 inputs: latest response = payment deadline + days the customer can bridge − disbursement days), `next_update`, `timing`, `days_to_deadline`, and the critical obligation (`critical_bill`, `critical_bill_supplier`, `critical_bill_amount`, `bills_due_on_critical_date`) | staff |
| `handoff` | `HandoffView` of the latest H02 run: `level`, `ready`, the three conditions, `missing_documents`, and the handoff if there is one | staff |
| `plan` | `PlanView` of the latest H03 run: `main_plan` (`phi_tin_dung` no loan, `khoan_vay` loan, `khong_vay` do not borrow), `action`, `action_evidence_id`, `responses` (partner replies) | staff |
| `stated_need` | funding need estimated by the customer: `amount`, `purpose`, `needed_by`, `at`; for reference only, no rule reads it | all roles |
| `opinions` | `OpinionView[]`, appraisal opinions: `by_name`, `recorded_at`, `stance`, `note` | staff |
| `document_counts`, `milestones` | number of documents by status; case milestones the customer can follow | all roles |
| `uncertainties`, `profile` | points the RM still has to verify; business information and bank relationships | staff |
| `lifecycle` | the states the case has passed through, from the log | staff |
| `rereviews` | `RereviewView[]`: each rerun of H01, H02 or H03, with the conclusion before and after and the old and new evidence codes | staff |
| `allowed_events` | events the signed-in user may fire in this state, from `TRANSITIONS`; the web app shows only these buttons | all roles |
| `can_request_draft` | the user is an RM and the case is in `da_tinh` | |
| `cash` | `CashView`: 26 weeks, lowest balance, negative stretches, buffer, need, evidence codes | staff |
| `evaluation` | `EvaluationView`: decision D, ranked options (cost, disbursement date, repayment source, P09 documents, P10 risk flags), products with failed E rules, N actions, VPBank alternative, documents | staff |
| `draft` | `DraftView`: `text` with placeholders, `lang`, `segments` with figures filled in and products named as the customer will read them, `model` (name, parameters, `prompt_version`, `rm_comment`, usage), `from_template`, `edited_by_rm` | staff |
| `checks` | O01–O08, O10 and O11 results of the latest draft | staff |
| `tables_only` | both the drafts and the template failed; the RM approves on the engine tables | |
| `customer_advice` | only in `da_gui`: `outcome`, `product_id`, `product_name` and `provider` (product and bank name, `null` when no option was chosen), `advice` (figures filled in, products by name; `null` when engine tables were approved), `missing_documents`, `notice`, `version` (number of sends by the RM), `next_update` (H01), `approved_at`, `approved_by`, `amount` (P01), `funds_date` (P02), `data_date` (the day P02 counts from), `lang` | all roles |
| `conversation` | `AnswerView[]`, the RM's Q&A with the assistant | staff |

## 3. Case events

Every route has the form `POST /api/cases/{sme_id}/<event>`. Common errors: 401, 404, 409 (a, b), 422.

| Route | Body | Workflow event | Main result | Specific errors |
|-|-|-|-|-|
| `/consent` | `Consent {cic: bool, customer_data: bool, tax_invoice?: bool, channel?}`; `channel` is `giay` (paper) or `dien_thoai` (phone), required when the RM records | customer: `give_consent`; RM: `record_consent`; then `run_engine` (system) → drafting (`submit_draft`, `run_checks`; at most two model drafts, then the template, then the engine tables). Consenting again from `da_thu_hoi` records `facts_expired: true`: facts from the previous round expire and the log is kept | `CaseDetail`, usually in `cho_duyet` | 409 for the appraisal role, when a mandatory consent is `false`, or when the RM gives no channel; 502 model failure (case in `da_tinh`) |
| `/withdraw-consent` | `Withdrawal {reason?}` | `withdraw_consent` (customer) | `CaseDetail` in `da_thu_hoi`; results, draft and sent advice are removed from the case and the log is kept | 409 when not the customer or in the wrong state |
| `/documents/{code}` | `DocumentMark {status, due?, note?}`; `status` is `da_co` (already have) or `hen_nop` (will submit, with `due`) | `mark_document` (customer) | `CaseDetail`; the mark is added to `documents[].history` | 409 when the document is not in the list, the date is missing, or the role or state is wrong |
| `/document-requests` | `DocumentRequest {codes, note?}` | `request_documents` (rm) | `CaseDetail`; each document becomes a customer task | 409 when a code is not in the list |
| `/verifications` | `Verification {item, result, note?}`; `item` is a document code, `nguon_tra_no` (repayment source), or `han_muc_hien_huu` (existing limit) when an option draws on it; `result` is `dat` (passed) or `khong_dat` (failed) | `record_verification` (rm); H02 runs again in ledger `EV-<sme_id>-F<n>-H02` | `CaseDetail` with a new `handoff` and one `rereviews` row | 409 when `khong_dat` has no note or the item is not in the case |
| `/stated-need` | `NeedStatement {amount, purpose, needed_by?}`; `amount` is a whole number of dong above 0, `purpose` comes from `NEED_PURPOSES` | `state_need` (customer) | `CaseDetail` with a new `stated_need` | 422 when the amount is not a whole number from 1 to VND 1,000 billion; 409 when the purpose or date is invalid, or the role or state is wrong |
| `/partner-responses` | `PartnerResponse {action, response, note?}`; `action` is `N01` or `N02`, `response` is `dong_y` (agrees) or `tu_choi` (declines) | `record_partner_response` (rm); H03 runs again in ledger `EV-<sme_id>-F<n>-H03` | `CaseDetail` with a new `plan`; when the main plan changes, the existing draft becomes a `soan_lai` (redraft) task | 409 when the case has no such action, or a refusal has no note |
| `/opinion` | `Opinion {stance, note?}`; `stance` is `dong_y` (agree), `luu_y` (note) or `khong_dong_y` (disagree) | `record_opinion` (appraisal) while the case is in `cho_duyet` | `CaseDetail` with new `opinions`; does not block approval | 409 when `luu_y` or `khong_dong_y` has no note, or the role or state is wrong |
| `/eta` | `EtaRecord {response_eta?, next_update?, note?}` (ISO dates) | `record_eta` (rm); H01 runs again in ledger `EV-<sme_id>-F<n>-H01` | `CaseDetail` with a new `eta` and one `rereviews` row | 409 when there is neither an ETA nor a note giving the reason |
| `/handoff` | | `hand_off` (rm) | `HandoffPackage`: `case_id`, `rule_set_version`, `handed_off_by`, `handed_off_at`, `level`, `outcome`, `product_id`, `need`, `eta`, `handoff`, `documents`, `evidence_ids` | 409 when the case is not in `da_gui`, the latest H02 run is not level 3, or that H02 run was already handed off |
| `/draft` | | redraft as above; after `return` or `reopen`, the RM's comment (`comment`) or reason (`reason`) is masked and added to the brief sent to the model (key `rm_comment`) | `CaseDetail`; `draft.model.rm_comment` is `true` when the run received a comment | 409 (c); 502 |
| `/approve` | `Approval {text?}`: empty to approve the draft as it is; a `text` that differs from the draft is an RM edit | `approve` | `CaseDetail` in `da_duyet`; the customer does not see the advice yet | 409 when the approved text, edited or not, fails the O rules under the latest H03 (the detail lists the rules), when the case has only tables and H03 is already `phi_tin_dung`, when there is nothing to approve, or when the role or state is wrong |
| `/send` | | `send` | `CaseDetail` in `da_gui`; the customer starts to see `customer_advice`, and `version` increases by one | 409 when the role or state is wrong, or the approved advice no longer follows the latest H03 main plan (the RM reopens the case for a redraft) |
| `/return` | `Return {comment}` | `return` | `CaseDetail` in `da_tinh`, draft removed; `comment` goes to the redraft (`POST /draft`) | 409 when `comment` is empty |
| `/close` | `Closure {reason}` | `close` | `CaseDetail` in `da_dong` | 409 when `reason` is empty |
| `/reopen` | `Reopening {reason}` | `reopen` | `CaseDetail` in `da_tinh`; the customer no longer sees the advice; `reason` goes to the redraft (`POST /draft`) | 409 when `reason` is empty |
| `/ask` | `Question {question, thread, context}`: a question of 1–2000 characters that is not only spaces; `thread` is an existing chat, empty to start a new one; `context` holds at most 5 `Passage {text, evidence_ids}` selected by the RM (evidence codes the case does not hold are dropped) | `run_scenario` (0–3, one event per what-if scenario) then `ask`; the state does not change | `AskResult {answer, conversation}`. `AnswerView`: `seq`, `thread`, `asked_by`, `asked_at`, `question` (masked), `lang` (of the answer), `context` (masked), `passed`, `text` and `segments` (empty when withheld), `checks` (O01, O02, O04, O06, O08, O09; an older question keeps the rules it was logged with), `model`, `scenarios` (`ScenarioView`: `number`, `rule_id`, `evidence_id`, `document`, assumptions, `need_before`, `need_after`, `cost`) | 409 when not an RM or the state does not allow questions (logged, before the model is called), 404 when `thread` does not exist, 409 (d); 502 model failure (nothing logged) |
| `/ask/stream` | as `/ask` | as `/ask` | Server-sent events: `AskStep` (current step), `AskSentence` (each sentence that passed the O rules), `AskRestart` (the whole answer failed and is being rewritten), and finally `AskDone` with the `AskResult` | 401 and 422 are returned as ordinary HTTP; other errors (404, 409, 502) arrive as an `AskFailed {status, detail}` event because the stream is already open |

An answer that still fails the O rules after one self-correction returns 200 with `passed: false`, `text: null` and the list of failed rules.

## 4. Evidence and audit log (staff only)

| Method, path | Returns | Errors |
|-|-|-|
| `GET /api/cases/{sme_id}/evidence/{evidence_id}` | `EvidenceView`: `evidence_id`, `rule_id`, `subject`, `inputs`, `output`, `passed`, `fix_hint`, `rule_set_version`, `data_date`. Looks in the case's ledger, the scenario ledgers (`EV-<sme_id>-S<n>-N01/N02`) and the review ledgers (`EV-<sme_id>-F<n>-H01/H02/H03`). | 401, 403, 404 (no such evidence, or the engine has not run), 409 (b) |
| `GET /api/cases/{sme_id}/audit` | `AuditEntry[]`: `seq`, `event`, `actor`, `role`, `from_state`, `to_state`, `accepted`, `detail`, `evidence_ids`, `recorded_at`, `segments` (the text of `submit_draft` and `approve` with figures filled in and products named; empty for other events or when the case has no engine results). Includes refused events (`accepted: false`, `detail.reason`). The SQLite table is append-only; triggers block UPDATE and DELETE. | 401, 403, 404, 409 (b) |

## 5. Public routes and discovery

| Method, path | Returns | Note |
|-|-|-|
| `GET /api/health` | `{status, rule_set_version, llm, prompt_version}` | no session needed |
| `GET /openapi.json`, `GET /docs` | the OpenAPI specification and its interactive page | served by FastAPI |
| `GET /.well-known/api-catalog` | an RFC 9727 linkset pointing to `/openapi.json` and `/docs` | not in `openapi.json` |
| `GET /robots.txt`, `GET /sitemap.xml` | block `/api/` and `/cases`; the sitemap lists only `/login` | not in `openapi.json` |
| `GET /`, `GET /login` with `Accept: text/markdown` | Markdown version of the public page | middleware `negotiate_markdown`; `/` also has a `Link` header |

## State machine (`TRANSITIONS`, `packages/engine/engine/workflow.py`)

| State | Event | Role | Next state |
|-|-|-|-|
| `moi_tao`, `da_thu_hoi` | `give_consent` | khach_hang | `da_dong_y` |
| `moi_tao`, `da_thu_hoi` | `record_consent` | rm | `da_dong_y` |
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui`, `da_dong` | `withdraw_consent` | khach_hang | `da_thu_hoi` |
| `da_dong_y` | `run_engine` | system | `da_tinh` |
| `da_tinh` | `submit_draft` | agent | `da_soan` |
| `da_soan` | `run_checks` | system | decided by the O rules: `check_passed` → `cho_duyet`; `check_failed` → `da_tinh` (a model run remains, or the template is next) or `cho_duyet` with `tables_only` (the template also failed) |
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
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `mark_document` | khach_hang | unchanged |
| `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `request_documents`, `record_verification`, `record_eta`, `record_partner_response` | rm | unchanged |
| `moi_tao`, `da_tinh`, `cho_duyet`, `da_duyet`, `da_gui` | `state_need` | khach_hang | unchanged |
| `da_gui` | `hand_off` | rm | `da_gui` |

Only the API fires events with the roles `system` and `agent` (actors `rule-engine`, `drafting-agent`, `template-writer`, `output-check`); no route lets a user fire them. An event outside the table, with the wrong role or a failed condition is refused and logged with `accepted: false`, and the API returns 409.
