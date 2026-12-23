# Sequence diagrams: Finpal, a working-capital advisory assistant

The two diagrams below describe how users, the application, AI, the rule engine, the simulated data and the audit log interact. They follow the code on `main` as of 23/12/2026, `RULE_SET_VERSION` 0.7.0 (`apps/api/api/cases.py`, `agent.py`, `assistant.py`; `packages/engine/engine/workflow.py`, `output_check.py`, `scenarios.py`). The Mermaid source is in this document and in `seq-a-advice.mmd` and `seq-b-assistant.mmd`; the images are rendered to SVG and PNG with `@mermaid-js/mermaid-cli`.

Participants: RM (relationship manager), Customer, Web (React), API (FastAPI), Rule engine (`packages/engine`), Drafting agent, RM assistant, Model (an OpenAI-compatible endpoint, or a mock model when `H4B_LLM=mock`), O checker (`output_check.py`), Audit log (append-only SQLite table `audit_log`), Simulated data (`data/working_capital.sqlite`).

Conventions for both diagrams:

- Each arrow to the **Audit log** is one `audit_log` row (event, actor, role, state before and after, `accepted`, detail). Refused events are also written, with `accepted=false`, before the API returns 409. SQLite triggers block UPDATE and DELETE.
- **`_lock`** is the API's lock around every case change. Model calls always happen **outside** the lock; after the model replies, the API takes the lock again and checks the case before writing.
- The model receives only data masked by `agent._mask` (business name, tax code, account number), and only for one `sme_id`.
- The browser sends the interface language in the header `X-Lang`. The draft and the assistant's answer are written in that language, Vietnamese or English, and an RM edit keeps the draft's language. The log records `lang` only when it is `en`.

State names used in the diagrams: `moi_tao` new, `da_dong_y` consent recorded, `da_tinh` computed, `da_soan` drafted, `cho_duyet` awaiting approval, `da_duyet` approved but not sent, `da_gui` sent, `da_dong` closed, `da_thu_hoi` consent withdrawn.

## (a) From consent to the customer's screen

Consent is given by the customer, or recorded by the RM with its channel. The engine runs rules C, E, P, N, D, V and H and writes the evidence ledger. The agent writes a draft from the masked brief and may call `get_evidence`. The O rules check the draft: one self-correction per run, at most two model runs, then the template, then the engine tables. The RM approves, edits, returns, closes or reopens, and then sends the approved advice. The customer sees the advice, with figures filled in, only after the RM sends it, together with its version number and `CUSTOMER_NOTICE`. Meanwhile the customer marks documents, the RM records follow-up facts (H01–H03 run again), and the RM hands off the case when it is ready.

![Diagram (a)](seq-a-advice.png)

SVG: [`seq-a-advice.svg`](seq-a-advice.svg)

```mermaid
sequenceDiagram
    autonumber
    actor RM
    actor KH as Customer
    participant Web
    participant API
    participant ENG as Rule engine
    participant AG as Drafting agent
    participant MD as Model<br/>(OpenAI-compatible)
    participant OC as O checker
    participant LOG as Audit log<br/>(SQLite append-only)
    participant DATA as Simulated data<br/>(working_capital.sqlite)

    alt customer gives consent
        KH->>Web: Consent to CIC check + data use
    else customer consents outside the system
        RM->>Web: Record consent with its channel
    end
    Web->>API: POST /api/cases/{sme_id}/consent {cic, customer_data, channel?}
    Note over API: hold _lock
    alt consent missing, RM gave no channel, or wrong role
        API->>LOG: give_consent or record_consent (accepted=false)
        API-->>Web: 409 Event rejected
    else both consents given
        API->>LOG: give_consent or record_consent: → da_dong_y
        API->>ENG: evaluate_case(sme_id)
        ENG->>DATA: read exactly one sme_id
        DATA-->>ENG: case, 26-week forecast, receivables and payables, products
        Note over ENG: C → E → P → N → D → V → H<br/>each rule makes one Ledger.add (EV-...)
        ENG-->>API: CaseResult + evidence ledger
        API->>LOG: run_engine: da_dong_y → da_tinh (rule_set_version)
    end
    Note over API: release _lock

    loop at most 2 model drafts (MAX_DRAFT_ATTEMPTS)
        API->>AG: write_draft(result, rm_comment), outside _lock
        AG->>AG: brief() (+ rm_comment after return/reopen)<br/>+ _mask() (name, tax code, account no.)
        AG->>MD: system.md + masked JSON brief
        opt inputs of an evidence entry are needed
            MD->>AG: get_evidence(evidence_id)
            AG-->>MD: masked inputs/output (this case only)
        end
        MD-->>AG: DraftText (placeholders {{EV-...}})
        AG->>OC: check_draft (output_validator)
        opt an O rule fails
            AG->>MD: ModelRetry with the violations (1 self-correction)
            MD-->>AG: corrected draft
        end
        alt model error (AgentRunError)
            AG-->>API: error
            API-->>Web: 502, case stays in da_tinh (RM calls POST /draft)
        else draft available
            AG-->>API: Draft + model record (prompt_version, rm_comment)
            Note over API: take _lock again, recheck state,<br/>failure count and log length
            alt case changed while waiting
                API-->>Web: discard the stale draft, return the current case
            else unchanged
                API->>LOG: submit_draft: da_tinh → da_soan
                API->>OC: run_checks: check_draft O01–O08, O10, O11
                OC-->>API: result of each rule
                API->>LOG: check_passed → cho_duyet or check_failed → da_tinh
            end
        end
    end
    opt both model drafts fail
        API->>API: template_draft (TEMPLATE_VERSION)
        API->>LOG: submit_draft (template)
        API->>OC: run_checks
        API->>LOG: check_passed → cho_duyet, or check_failed + tables_only → cho_duyet
    end
    API-->>Web: CaseDetail (draft, checks, cash, evaluation, allowed_events)

    RM->>Web: Read the draft beside the tables and evidence
    Web->>API: GET /evidence/{evidence_id}, GET /audit
    alt approve (optionally with edits)
        Web->>API: POST /approve {text?}
        API->>OC: the edit must pass O01–O08, O10, O11
        API->>LOG: approve: cho_duyet → da_duyet (or refused → 409)
        Note over RM,API: The customer sees no advice until the RM sends it
        Web->>API: POST /send
        API->>LOG: send: da_duyet → da_gui, record the version number<br/>(refused when the advice no longer follows the H03 main plan)
    else return with a comment
        Web->>API: POST /return {comment}
        API->>LOG: return: cho_duyet → da_tinh, then redraft via POST /draft<br/>(comment enters the brief as rm_comment)
    else close the case
        Web->>API: POST /close {reason}
        API->>LOG: close: cho_duyet → da_dong
    else reopen an approved, sent or closed case
        Web->>API: POST /reopen {reason}
        API->>LOG: reopen: → da_tinh, customer no longer sees the advice<br/>(reason becomes rm_comment in the redraft)
    end

    KH->>Web: Open their own case
    Web->>API: GET /api/cases/{sme_id} (role khach_hang)
    alt state = da_gui
        API->>API: customer_view(): render() fills figures from the evidence ledger
        API-->>Web: customer_advice (with version) + CUSTOMER_NOTICE
    else any other state
        API-->>Web: customer_advice = null
    end

    opt follow-up after the engine has run
        KH->>Web: Mark documents as available or to be submitted
        Web->>API: POST /documents/{code}
        API->>LOG: mark_document
        RM->>Web: Record verification, ETA, partner replies
        Web->>API: POST /verifications, /eta, /partner-responses
        API->>ENG: rerun H02, H01 or H03
        ENG-->>API: evidence in a separate ledger EV-...-F(n)-H..
        API->>LOG: record_verification, record_eta, record_partner_response
    end
    opt da_gui and all three H02 conditions met
        RM->>Web: Hand off to credit appraisal
        Web->>API: POST /handoff
        API->>LOG: hand_off
        API-->>Web: HandoffPackage
    end
```

Notes:

- The drafting loop runs at most `MAX_DRAFT_ATTEMPTS = 2` times. The 502 branch ends the request; the case stays in `da_tinh` and the RM calls `POST /api/cases/{sme_id}/draft` when the model works again. The response carries a general message; the technical cause goes to the server log only.
- The template writes only when both model drafts fail the O rules. If the template also fails, the case still moves to `cho_duyet` with `tables_only = true` and no draft. `approve` refuses a case that has only tables when H03 is already `phi_tin_dung` (main plan without a loan); the RM returns it for a redraft.
- When the customer consents again after a withdrawal, the consent event records `facts_expired`: partner replies, verification results, ETA and documents recorded in the previous round expire.
- After `return` or `reopen`, the case goes back to `da_tinh` and the drafting loop runs again when the RM calls `POST /draft`. The redraft receives the comment (`comment` of `return`) or the reason (`reason` of `reopen`) in the brief under the key `rm_comment`, masked like every string sent to the model. The prompt tells the model to follow the comment without changing the conclusion, all O rules still run, and the model record of the new draft has `rm_comment: true`.
- Customers can open only their own case (another case returns 404) and never receive tables, evidence, the audit log or the Q&A.

## (b) The RM asks the assistant, including what-if scenarios

The RM asks a question. The API checks the role and state; a refusal is logged and the model is not called. The question is masked, and the assistant calls the model outside the lock. The model may call `find_evidence`, `get_evidence` and `run_scenario`; for a scenario, the engine recomputes N01 or N02 in the scenario's own ledger. `check_answer` applies O01, O02, O04, O06, O08 and O09 with one self-correction, and sentences that pass appear on the screen one at a time. The API then logs each `run_scenario` followed by `ask`. The case state does not change.

![Diagram (b)](seq-b-assistant.png)

SVG: [`seq-b-assistant.svg`](seq-b-assistant.svg)

```mermaid
sequenceDiagram
    autonumber
    actor RM
    participant Web
    participant API
    participant TL as RM assistant
    participant MD as Model<br/>(OpenAI-compatible)
    participant ENG as Rule engine
    participant OC as O checker
    participant LOG as Audit log<br/>(SQLite append-only)

    RM->>Web: "What if the supplier extends by 60 days?"
    Web->>API: POST /api/cases/{sme_id}/ask/stream {question, thread, context}
    Note over API: hold _lock
    alt not an RM, or the state does not allow ask
        API->>LOG: ask (accepted=false, reason)
        API-->>Web: AskFailed 409 (model not called)
    else da_tinh, cho_duyet, da_duyet or da_gui
        API->>API: mask_question: _mask + other SME codes → [MA_KHACH_HANG_KHAC]
        API->>API: AskDeps(result, existing scenarios,<br/>earlier turns of the chat, masked selected passages)
    end
    Note over API: release _lock

    API->>TL: stream_answer(deps, masked question), outside _lock
    TL->>MD: assistant.md + masked brief + question
    opt exact evidence codes and field names are needed
        MD->>TL: find_evidence(rule, subject)
        TL-->>MD: masked list of evidence
    end
    opt details of an evidence entry are needed
        MD->>TL: get_evidence(evidence_id)
        TL-->>MD: masked inputs/output (this case or its scenarios)
    end
    opt what-if question (at most 3 scenarios)
        MD->>TL: run_scenario(rule=N01, extension_days=60)
        TL->>ENG: run_scenario(result, n, rule, assumptions)
        alt outside the params.py range, or the case has no N01/N02
            ENG-->>TL: ScenarioRefused
            TL-->>MD: ModelRetry with the engine's reason
        else inside the range
            Note over ENG: recompute N01/N02 on the same document,<br/>write a separate ledger EV-...-S1-N01.<br/>The case's ledger, N and D do not change
            ENG-->>TL: Scenario
            TL-->>MD: scenario_evidence, assumptions, output (masked)
        end
    end
    MD-->>TL: AnswerParts (text parts and evidence parts)<br/>joined into placeholders {{EV-...}}
    API-->>Web: AskStep, AskSentence (each sentence passed the O rules)
    TL->>OC: check_answer: O01, O02, O04, O06, O08, O09
    opt a rule fails
        TL->>MD: ModelRetry with the violations (1 self-correction)
        API-->>Web: AskRestart (drop the sentences already shown)
        MD-->>TL: corrected answer
    end
    alt model error (AgentRunError)
        TL-->>API: error
        API-->>Web: AskFailed 502, nothing written to the audit log
    else answer available
        TL-->>API: text + model record (ASSISTANT_PROMPT_VERSION), new scenarios
        Note over API: take _lock again
        alt the case or the number of scenarios changed
            API-->>Web: AskFailed 409: the case changed,<br/>ask again
        else unchanged
            loop each new scenario
                API->>ENG: run_scenario: state machine recomputes from the assumptions
                API->>LOG: run_scenario (assumptions, result, evidence_id), state unchanged
            end
            API->>OC: check_answer again inside the ask event
            API->>LOG: ask (masked question, answer, checks, passed, scenario numbers)
            API-->>Web: AskDone with AskResult (passed: text with figures + scenario cards<br/>for the RM's reference, failed: failed rules only)
        end
    end
```

Notes:

- The allowed ranges for scenarios are in `params.py`: extension 1–90 days, 10–100% of the document, discount 0–36% a year; at most three scenarios per question.
- When `run_scenario` is logged, the state machine recomputes the scenario from the recorded assumptions; when a case is rebuilt from the log, the result must match the stored one.
- An answer that still fails the O rules after one correction is written in full to `ask` (`passed=false`); the RM sees only the failed rules.
- Scenarios are for the RM's reference only. They do not change the case's evidence ledger, N actions or D decision, do not enter the draft and do not reach the customer.

## Rendering again

```bash
bunx @mermaid-js/mermaid-cli -i deliverables/en/technical/seq-a-advice.mmd -o deliverables/en/technical/seq-a-advice.svg -b white
bunx @mermaid-js/mermaid-cli -i deliverables/en/technical/seq-a-advice.mmd -o deliverables/en/technical/seq-a-advice.png -b white -s 2
```

On Windows without puppeteer's Chromium, add `-p puppeteer.json` with the content `{"executablePath": "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"}`.
