# Sơ đồ tuần tự — Finpal, trợ lý tư vấn vốn lưu động

Hai sơ đồ dưới đây mô tả tương tác giữa người dùng, ứng dụng, AI, rule engine, dữ liệu giả lập và nhật ký đúng như code của `main` ngày 23/12/2026, `RULE_SET_VERSION` 0.7.0 (`apps/api/api/cases.py`, `agent.py`, `assistant.py`; `packages/engine/engine/workflow.py`, `output_check.py`, `scenarios.py`). Mã nguồn Mermaid nằm ngay trong tài liệu và trong `seq-a-advice.mmd`, `seq-b-assistant.mmd`; ảnh được render bằng `@mermaid-js/mermaid-cli` ra SVG và PNG.

Người tham gia: RM, Khách hàng, Web (React), API (FastAPI), Rule engine (`packages/engine`), Agent soạn nháp, Trợ lý RM, Model (endpoint tương thích OpenAI, hoặc model giả lập khi `H4B_LLM=mock`), Bộ kiểm O (`output_check.py`), Nhật ký (bảng `audit_log` SQLite chỉ-thêm), Dữ liệu giả lập (`data/working_capital.sqlite`).

Quy ước chung của cả hai sơ đồ:

- Mỗi mũi tên tới **Nhật ký** là một dòng `audit_log` (sự kiện, người làm, vai, trạng thái trước/sau, `accepted`, chi tiết). Sự kiện bị từ chối cũng được ghi, với `accepted=false`, trước khi API trả 409. Trigger SQLite chặn UPDATE và DELETE.
- **`_lock`** là khóa của API quanh mọi thay đổi hồ sơ. Lời gọi model luôn nằm **ngoài** khóa; sau khi model trả lời, API lấy lại khóa và kiểm lại hồ sơ trước khi ghi.
- Model chỉ nhận dữ liệu đã che qua `agent._mask` (tên doanh nghiệp, mã số thuế, số tài khoản) và chỉ của một `sme_id`.

## (a) Từ đồng ý tới màn hình khách hàng

Đồng ý (khách tự đồng ý, hoặc RM ghi kèm kênh) → engine chạy các luật C, E, P, N, D, V, H và ghi sổ bằng chứng → agent soạn nháp từ bản tóm tắt đã che, có thể gọi `get_evidence` → luật O kiểm (tự sửa một lần trong lượt, tối đa hai lượt của model, rồi template, rồi bảng engine) → RM duyệt, sửa, trả lại, đóng hoặc mở lại → RM gửi bản đã duyệt → khách hàng chỉ thấy lời khuyên đã điền số sau khi RM gửi, kèm số phiên bản và `CUSTOMER_NOTICE`. Trong lúc đó khách đánh dấu giấy tờ, RM ghi dữ kiện theo dõi (H01–H03 chạy lại) và bàn giao khi đủ điều kiện.

![Sơ đồ (a)](seq-a-advice.png)

SVG: [`seq-a-advice.svg`](seq-a-advice.svg)

```mermaid
sequenceDiagram
    autonumber
    actor RM
    actor KH as Khách hàng
    participant Web
    participant API
    participant ENG as Rule engine
    participant AG as Agent soạn nháp
    participant MD as Model<br/>(OpenAI-compatible)
    participant OC as Bộ kiểm O
    participant LOG as Nhật ký<br/>(SQLite append-only)
    participant DATA as Dữ liệu giả lập<br/>(working_capital.sqlite)

    alt khách tự đồng ý
        KH->>Web: Đồng ý CIC + dữ liệu
    else khách đồng ý ngoài hệ thống
        RM->>Web: Ghi nhận đồng ý kèm kênh
    end
    Web->>API: POST /api/cases/{sme_id}/consent {cic, customer_data, channel?}
    Note over API: giữ _lock
    alt thiếu đồng ý, RM thiếu kênh hoặc sai vai
        API->>LOG: give_consent hoặc record_consent (accepted=false)
        API-->>Web: 409 Event rejected
    else đủ đồng ý
        API->>LOG: give_consent hoặc record_consent: → da_dong_y
        API->>ENG: evaluate_case(sme_id)
        ENG->>DATA: đọc đúng một sme_id
        DATA-->>ENG: hồ sơ, dự báo 26 tuần, công nợ, sản phẩm
        Note over ENG: C → E → P → N → D → V → H<br/>mỗi luật một Ledger.add (EV-...)
        ENG-->>API: CaseResult + sổ bằng chứng
        API->>LOG: run_engine: da_dong_y → da_tinh (rule_set_version)
    end
    Note over API: nhả _lock

    loop tối đa 2 bản nháp của model (MAX_DRAFT_ATTEMPTS)
        API->>AG: write_draft(result, rm_comment), ngoài _lock
        AG->>AG: brief() (+ rm_comment sau return/reopen)<br/>+ _mask() (che tên, MST, số TK)
        AG->>MD: system.md + bản tóm tắt JSON đã che
        opt cần đầu vào của một bằng chứng
            MD->>AG: get_evidence(evidence_id)
            AG-->>MD: inputs/output đã che (chỉ hồ sơ này)
        end
        MD-->>AG: DraftText (placeholder {{EV-...}})
        AG->>OC: check_draft (output_validator)
        opt trượt luật O
            AG->>MD: ModelRetry "Bản nháp vi phạm: ..." (tự sửa 1 lần)
            MD-->>AG: bản sửa
        end
        alt model lỗi (AgentRunError)
            AG-->>API: lỗi
            API-->>Web: 502, hồ sơ giữ da_tinh (RM gọi POST /draft)
        else có bản nháp
            AG-->>API: Draft + bản ghi model (prompt_version, rm_comment)
            Note over API: lấy lại _lock, kiểm lại trạng thái,<br/>số lần trượt, độ dài nhật ký
            alt hồ sơ đã đổi trong lúc chờ
                API-->>Web: bỏ bản nháp cũ, trả hồ sơ hiện tại
            else vẫn như cũ
                API->>LOG: submit_draft: da_tinh → da_soan
                API->>OC: run_checks: check_draft O01–O08, O10, O11
                OC-->>API: kết quả từng luật
                API->>LOG: check_passed → cho_duyet hoặc check_failed → da_tinh
            end
        end
    end
    opt 2 bản của model đều trượt
        API->>API: template_draft (TEMPLATE_VERSION)
        API->>LOG: submit_draft (template)
        API->>OC: run_checks
        API->>LOG: check_passed → cho_duyet, hoặc check_failed + tables_only → cho_duyet
    end
    API-->>Web: CaseDetail (draft, checks, cash, evaluation, allowed_events)

    RM->>Web: Xem bản nháp cạnh bảng engine và bằng chứng
    Web->>API: GET /evidence/{evidence_id}, GET /audit
    alt duyệt (có thể kèm bản sửa)
        Web->>API: POST /approve {text?}
        API->>OC: bản sửa phải qua O01–O08, O10, O11
        API->>LOG: approve: cho_duyet → da_duyet (hoặc từ chối → 409)
        Note over RM,API: Khách chưa thấy khuyến nghị cho đến khi RM gửi
        Web->>API: POST /send
        API->>LOG: send: da_duyet → da_gui, ghi số phiên bản<br/>(từ chối khi bản không còn theo kế hoạch chính H03)
    else trả lại kèm nhận xét
        Web->>API: POST /return {comment}
        API->>LOG: return: cho_duyet → da_tinh, rồi soạn lại qua POST /draft<br/>(comment vào bản tóm tắt thành rm_comment)
    else đóng hồ sơ
        Web->>API: POST /close {reason}
        API->>LOG: close: cho_duyet → da_dong
    else mở lại hồ sơ đã duyệt, đã gửi hoặc đã đóng
        Web->>API: POST /reopen {reason}
        API->>LOG: reopen: → da_tinh, khách thôi thấy lời khuyên<br/>(reason thành rm_comment khi soạn lại)
    end

    KH->>Web: Mở hồ sơ của mình
    Web->>API: GET /api/cases/{sme_id} (vai khach_hang)
    alt state = da_gui
        API->>API: customer_view(): render() điền số từ sổ bằng chứng
        API-->>Web: customer_advice (có version) + CUSTOMER_NOTICE
    else trạng thái khác
        API-->>Web: customer_advice = null
    end

    opt theo dõi sau khi engine đã tính
        KH->>Web: Đánh dấu giấy tờ đã có hoặc hẹn nộp
        Web->>API: POST /documents/{code}
        API->>LOG: mark_document
        RM->>Web: Ghi xác minh, ETA, câu trả lời đối tác
        Web->>API: POST /verifications, /eta, /partner-responses
        API->>ENG: chạy lại H02, H01 hoặc H03
        ENG-->>API: bằng chứng trong sổ riêng EV-...-F(n)-H..
        API->>LOG: record_verification, record_eta, record_partner_response
    end
    opt da_gui và H02 đủ ba điều kiện
        RM->>Web: Bàn giao thẩm định
        Web->>API: POST /handoff
        API->>LOG: hand_off
        API-->>Web: HandoffPackage
    end
```

Ghi chú:

- Vòng soạn nháp lặp tối đa `MAX_DRAFT_ATTEMPTS = 2` lần. Nhánh 502 kết thúc request; hồ sơ giữ `da_tinh` và RM gọi `POST /api/cases/{sme_id}/draft` khi model hoạt động lại.
- Template chỉ soạn khi hai bản của model đều trượt luật O. Nếu template cũng trượt, hồ sơ vẫn sang `cho_duyet` với `tables_only = true` và không có bản nháp. `approve` từ chối hồ sơ chỉ có bảng số khi H03 đã là `phi_tin_dung`; RM trả lại để soạn lại.
- Khách đồng ý lại sau khi thu hồi thì sự kiện đồng ý ghi `facts_expired`: câu trả lời của đối tác, kết quả xác minh, ETA và giấy tờ ghi ở vòng trước hết hiệu lực.
- Sau `return` hoặc `reopen`, hồ sơ về `da_tinh` và vòng soạn nháp chạy lại khi RM gọi `POST /draft`. Lượt soạn lại nhận nhận xét (`comment` của `return`) hoặc lý do (`reason` của `reopen`) trong bản tóm tắt dưới khóa `rm_comment`, đã che như mọi chuỗi gửi model; prompt bảo model sửa theo nhận xét mà không đổi kết luận, luật O vẫn chạy đủ, và bản ghi model của bản nháp mới có `rm_comment: true`.
- Khách hàng chỉ mở được hồ sơ của mình (hồ sơ khác trả 404) và không bao giờ nhận bảng số liệu, bằng chứng, nhật ký hay hỏi đáp.

## (b) RM hỏi trợ lý, kể cả kịch bản giả định

RM hỏi → API kiểm vai và trạng thái (từ chối thì ghi nhật ký, không gọi model) → che câu hỏi → trợ lý gọi model ngoài khóa; model có thể gọi `find_evidence`, `get_evidence` và `run_scenario`, khi đó engine tính lại N01/N02 trong sổ riêng của kịch bản → `check_answer` (O01, O02, O04, O06, O08, O09, tự sửa một lần), từng câu đã qua kiểm hiện dần trên màn hình → API ghi từng `run_scenario` rồi `ask`, trạng thái hồ sơ không đổi.

![Sơ đồ (b)](seq-b-assistant.png)

SVG: [`seq-b-assistant.svg`](seq-b-assistant.svg)

```mermaid
sequenceDiagram
    autonumber
    actor RM
    participant Web
    participant API
    participant TL as Trợ lý RM
    participant MD as Model<br/>(OpenAI-compatible)
    participant ENG as Rule engine
    participant OC as Bộ kiểm O
    participant LOG as Nhật ký<br/>(SQLite append-only)

    RM->>Web: "Nếu nhà cung cấp gia hạn 60 ngày thì sao?"
    Web->>API: POST /api/cases/{sme_id}/ask/stream {question, thread, context}
    Note over API: giữ _lock
    alt không phải RM hoặc trạng thái không cho ask
        API->>LOG: ask (accepted=false, reason)
        API-->>Web: AskFailed 409 (không gọi model)
    else da_tinh, cho_duyet, da_duyet hoặc da_gui
        API->>API: mask_question: _mask + mã SME khác → [MA_KHACH_HANG_KHAC]
        API->>API: AskDeps(result, kịch bản đã có,<br/>các lượt trước của đoạn chat, đoạn bôi đen đã che)
    end
    Note over API: nhả _lock

    API->>TL: stream_answer(deps, câu hỏi đã che), ngoài _lock
    TL->>MD: assistant.md + bản tóm tắt đã che + câu hỏi
    opt cần tìm đúng mã bằng chứng và tên trường
        MD->>TL: find_evidence(rule, subject)
        TL-->>MD: danh sách bằng chứng đã che
    end
    opt cần chi tiết một bằng chứng
        MD->>TL: get_evidence(evidence_id)
        TL-->>MD: inputs/output đã che (hồ sơ này hoặc kịch bản của nó)
    end
    opt câu hỏi what-if (tối đa 3 kịch bản)
        MD->>TL: run_scenario(rule=N01, extension_days=60)
        TL->>ENG: run_scenario(result, n, rule, giả định)
        alt ngoài khoảng params.py hoặc hồ sơ không có N01/N02
            ENG-->>TL: ScenarioRefused
            TL-->>MD: ModelRetry "Engine không chạy kịch bản này: ..."
        else trong khoảng
            Note over ENG: tính lại N01/N02 trên đúng chứng từ,<br/>ghi sổ riêng EV-...-S1-N01.<br/>Sổ, N và D của hồ sơ không đổi
            ENG-->>TL: Scenario
            TL-->>MD: scenario_evidence, assumptions, output (đã che)
        end
    end
    MD-->>TL: AnswerParts (mảnh văn bản và mảnh bằng chứng)<br/>ghép thành placeholder {{EV-...}}
    API-->>Web: AskStep, AskSentence (từng câu đã qua luật O)
    TL->>OC: check_answer: O01, O02, O04, O06, O08, O09
    opt trượt
        TL->>MD: ModelRetry "Câu trả lời vi phạm: ..." (tự sửa 1 lần)
        API-->>Web: AskRestart (bỏ các câu đã hiện)
        MD-->>TL: bản sửa
    end
    alt model lỗi (AgentRunError)
        TL-->>API: lỗi
        API-->>Web: AskFailed 502, không ghi gì vào nhật ký
    else có câu trả lời
        TL-->>API: text + bản ghi model (ASSISTANT_PROMPT_VERSION), kịch bản mới
        Note over API: lấy lại _lock
        alt hồ sơ hoặc số kịch bản đã đổi
            API-->>Web: AskFailed 409 "the case changed while<br/>the assistant answered, ask again"
        else như cũ
            loop mỗi kịch bản mới
                API->>ENG: run_scenario: state machine tính lại từ giả định
                API->>LOG: run_scenario (giả định, kết quả, evidence_id), trạng thái không đổi
            end
            API->>OC: check_answer lại trong sự kiện ask
            API->>LOG: ask (câu hỏi đã che, câu trả lời, checks, passed, số kịch bản)
            API-->>Web: AskDone chứa AskResult (qua: văn bản đã điền số + thẻ kịch bản<br/>"chỉ để RM tham khảo", trượt: chỉ luật trượt)
        end
    end
```

Ghi chú:

- Khoảng cho phép của kịch bản nằm trong `params.py`: gia hạn 1–90 ngày, 10–100% chứng từ, chiết khấu 0–36%/năm; tối đa ba kịch bản cho một câu hỏi.
- Khi ghi sự kiện `run_scenario`, state machine tính lại kịch bản từ giả định đã ghi; khi dựng lại hồ sơ từ nhật ký, kết quả phải khớp bản đã lưu.
- Câu trả lời trượt luật O sau một lần sửa vẫn được ghi đủ vào `ask` (`passed=false`); RM chỉ thấy các luật trượt.
- Kịch bản chỉ để RM tham khảo: không đổi sổ bằng chứng, hành động N hay quyết định D của hồ sơ, không vào bản nháp và không tới khách hàng.

## Render lại

```bash
bunx @mermaid-js/mermaid-cli -i deliverables/technical/seq-a-advice.mmd -o deliverables/technical/seq-a-advice.svg -b white
bunx @mermaid-js/mermaid-cli -i deliverables/technical/seq-a-advice.mmd -o deliverables/technical/seq-a-advice.png -b white -s 2
```

Trên Windows không có Chromium của puppeteer, thêm `-p puppeteer.json` với nội dung `{"executablePath": "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"}`.
