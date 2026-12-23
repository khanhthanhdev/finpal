# Finpal: a working-capital advisory assistant for RMs

Finpal is the product name; H4B is the prefix of its environment variables. This is an MVP for Round 2, Topic 1 (AI Working Capital Financing Agent). The brief is in `Problem.md`. The live version runs at <https://timmi.io.vn>.

This is the English edition of the `README.md` at the repository root. It describes the product code at commit `b30960002a52094850b24ae4037408fcd14d6e55` (23/12/2026). The submitted version is the commit tagged `round2-submission`: `git rev-parse "round2-submission^{commit}"` prints its hash. File paths and commands below are relative to the repository root.

Terms used below: **RM** is the bank's relationship manager; **CIC** is Vietnam's Credit Information Center; **SME** is a small or medium-sized enterprise; **ETA** is an expected date. Codes, state names and field names stay in Vietnamese without accents, as they appear in the code.

| English document | Content |
|-|-|
| Project overview ([PowerPoint](../deck/project-overview.pptx), [PDF](../deck/project-overview.pdf)) | Ten slides on the problem, solution, demo cases and roadmap |
| [BRD](brd/BRD.md) ([Word](brd/BRD.docx)) | Business requirements, rules and parameters, use cases, user stories, scope, metrics |
| [Business flow](brd/business-flow.md) ([Word](brd/business-flow.docx)) | As-Is and To-Be diagrams |
| [Financial model](brd/financial-model.md) ([Word](brd/financial-model.docx), [Excel](brd/financial-model.xlsx)), [market sources](brd/market-sources.md) ([Word](brd/market-sources.docx)) | Three scenarios, and the source of each market figure |
| [Wireframes](wireframes/README.md) ([PDF](wireframes/wireframes.pdf)) | 23 screens captured from the running product |
| [Sequence diagrams](technical/sequence-diagram.md) | The advice flow and the RM assistant |
| [API specification](technical/api-spec.md) | Inputs, outputs and errors |
| [Prompt Engineering Document](technical/prompt-engineering.md) ([Word](technical/prompt-engineering.docx)) | Model, parameters, system prompts, guardrails, edge cases, examples |

## Product

### Problem

Many SMEs are profitable on paper but short of cash: customers pay late, stock must be bought before an order is delivered, and supplier invoices fall due first. The owner finds it hard to know whether to borrow, how much, which product fits, what it costs and which documents are needed. At the bank, the RM needs a lot of manual work to answer those questions for each customer.

This MVP helps the RM advise one SME on working capital, from cash flow to recommendation, within a single case. The conclusion may be "do not borrow".

### Idea

A rule engine computes every figure and every conclusion: how much cash is missing, when, which products the business is eligible for, what they cost, and whether it should borrow. Each rule writes an evidence entry with its inputs and result. The drafting agent only explains those results in words. It does not write figures itself; it writes placeholders `{{evidence_id.field}}` that point to the evidence ledger. Ten O rules (O01–O08, O10, O11) check every draft before the RM sees it. The customer sees a recommendation only after the RM approves and sends it. The product never approves a loan, disburses money or signs anything.

### How it is used

1. **Consent**: the customer consents to the CIC check and to the use of their data in their own account, or the RM records consent given on paper or by phone, together with the channel. Without consent, the engine and the agent do not run. When the customer withdraws consent, the case stops, the customer no longer sees the recommendation, and the log is kept.
2. **Engine**: computes cash flow (C), product eligibility under Appendix A (E), cost (P), actions that need no loan (N), the decision (D), the VPBank alternative for market cases (V), then the processing deadline and the conditions for handoff to appraisal (H).
3. **Drafting**: the agent writes the advice from the engine's results, with figures as placeholders.
4. **Checking**: the O rules run on the draft. If it fails, the agent writes it again.
5. **RM review**: the RM reads the draft next to the engine's tables and evidence, then edits it, approves it, returns it or closes the case. A return needs a comment; the agent receives that comment, masked, in the summary for the next draft. A version edited by the RM must pass every O rule too. The RM can reopen a case that is approved, sent or closed, and the reason for reopening also reaches the next draft.
6. **Customer**: sees only their own case, and only after the RM approves the content and then sends it. These are two separate steps, and each advice sent has a version number. Figures are filled in from the evidence ledger, with a notice that this is advice, not a credit decision.
7. **Documents and handoff**: the customer marks each document "already have" or "will submit" with a date (no files are uploaded). The RM requests documents, records verification results and records the response ETA of the credit contact. Each fact reruns the H rule that reads it, in a separate evidence ledger: H01 compares the ETA with the payment deadline, and H02 checks the three handoff conditions. When all three are met, the RM exports the handoff package for appraisal. The RM also records whether the supplier or buyer agrees or declines. When the partner agrees, and the action meets the payment deadline and covers the full need, H03 selects it as the main plan, and a draft written before that must be redrafted. The RM's queue orders work by the H01 processing deadline.

The `TRANSITIONS` table in `packages/engine/engine/workflow.py` states who may do what in each state. Every event, including a refused one, is written to an append-only audit log.

### Languages

The interface has a Vietnamese and an English version, and each reader switches between them on the page. A draft or an assistant answer is written in the language of the person who asks for it, and an RM edit keeps the draft's language. A text already written is not translated. The O rules check both languages, and look for forbidden wording in both. Product names stay in Vietnamese because they come from the organisers' catalogue.

### When the model fails

There are three levels:

1. The real model writes the draft, with one self-correction allowed in each attempt.
2. After two consecutive drafts fail the O rules, a deterministic template writes the advice from the same engine results. The template must pass the O rules too.
3. If the template also fails, the RM receives the engine's tables without any wording.

When the model cannot be reached, the case stays in the computed state until the RM asks for a new draft.

### Q&A assistant for the RM

Once the engine has run, and also after the advice has been sent, the RM can ask a second agent about the engine's results in the assistant panel. The assistant only explains: figures are placeholders, as in the draft, and an answer must pass O01, O02, O04, O06, O08 and O09, with one self-correction allowed. The RM can ask follow-up questions in the same conversation, and can select text on the case screen to ask about it. The assistant finds evidence with the tools `find_evidence` and `get_evidence`. When an answer fails, the RM sees only the rules it failed. Business names, tax codes and account numbers are masked in the question before it reaches the model or the log. The prompt is `apps/api/prompts/assistant.md`; its hash is logged with every answer.

Each question is an `ask` event by the RM and does not change the state of the case. The appraisal officer can read the conversation; the customer never sees it.

### What-if scenarios

The RM can ask "what if the supplier extends by 60 days?" or "what if the buyer pays half early at an 8% discount?". The assistant calls the `run_scenario` tool, and the engine reruns N01 (supplier extension) or N02 (early payment by the buyer) with the RM's assumptions: days of extension, share of the document that is deferred or collected early, and annual discount rate.

- **Limits**: a scenario runs only on the document the engine selected for N01 or N02 of the case; a case without that action has no scenario. Assumptions must stay within the ranges in `params.py` (extension of 1–90 days, 10–100% of the document, discount of 0–36% a year). Outside them the engine refuses and the assistant gives the reason. One question can run at most three scenarios.
- **Separate evidence ledger**: each scenario writes to its own ledger, with codes such as `EV-SME0009-S1-N01`. The case's ledger, its N actions and its D decision do not change. An answer may cite placeholders from the case ledger and the scenario ledger; a draft for the customer may not cite a scenario (it fails O01).
- **RM only**: the scenario card appears under the answer with the label "What-if scenario · The case conclusion is unchanged". Scenarios do not enter the draft, the decision or the customer's screen.
- **Event**: each scenario is a `run_scenario` event by the RM that does not change the state. It records the assumptions and the result, and stands immediately before the `ask` event that uses it (`ask` records the scenario number). When a case is rebuilt, the engine recomputes the scenario from the logged assumptions, and the result must match the stored one exactly.

### Demo sign-in

There are no passwords and no real identities. The user chooses a demo user from `apps/api/api/users.py`: one RM, one appraisal officer, and four customers for the four demo cases (SME0009, SME1091, SME0007, SME0071). The server writes the role into a signed session cookie. Every route reads the role from the session; the client never declares its own role.

Customers of other cases create an account on the sign-in screen with a tax code and a one-time verification code (`apps/api/api/accounts.py`). The tax code is used only to find the case and is not stored. The sandbox sends no SMS or email, so the verification code appears on the screen.

A public demo can set `DEMO_ACCESS_CODE`; the shared access code is then required before choosing a user or creating a customer account.

## Running the MVP

You need [Bun](https://bun.sh) ≥ 1.4 and [uv](https://docs.astral.sh/uv/) ≥ 0.8. uv installs Python 3.11+ if the machine does not have it.

```bash
bun install          # JS packages for every workspace
uv sync --all-packages   # shared Python environment in .venv
bun run dev          # API on :8000, web on http://localhost:5173 (Vite forwards /api to the API)
```

| Command | Purpose |
|-|-|
| `bun run gen` | Exports OpenAPI from FastAPI, then generates the TypeScript client, valibot schemas and TanStack Query hooks |
| `bun run typecheck` | Type-checks all TypeScript after regenerating the client |
| `bun run test` | Engine tests, then API tests (pytest) |
| `bun run build` | Builds the web app into `apps/web/dist` |
| `bun run lint`, `bun run format` | Checks and formats the code |

Turborepo runs these commands in dependency order and skips what has not changed. Use `turbo run <task>`, not `turbo <task>`.

| Directory | Content |
|-|-|
| `packages/engine` | Rule engine: cash flow, product eligibility, cost, decision, evidence ledger, O rules, case state machine |
| `apps/api` | FastAPI around the engine, the drafting agent, the audit log; simulated sign-in with a signed session cookie |
| `packages/api-client` | Code generated from `apps/api/openapi.json`, not edited by hand |
| `apps/web` | React + Vite + TanStack Router/Query, Zustand for interface state, Tailwind, Recharts |

Settings come from environment variables or a `.env` file at the repository root. `.env.example` lists every variable, and `apps/api/api/settings.py` checks their types at start-up. With `H4B_ENV=prod`, the API refuses to start unless `H4B_SESSION_SECRET` is set, and sends cookies over HTTPS only.

The audit log is the only stored state. It is kept in SQLite at `H4B_APP_DB` (default `var/app.sqlite`), where a trigger blocks every UPDATE and DELETE. When the API restarts, each case is rebuilt by replaying its logged events. If a log was written under a `RULE_SET_VERSION` other than the current one, the API refuses to open the case instead of silently recomputing it with the new rules.

`uv run --package h4b-api python -m api.seed reset` moves the log to `app.<UTC time>.sqlite` and creates a new file (`--if-stale`: only when a case was logged under another rule set). `python -m api.seed samples` records consent for 10 sample cases that have no log, so that the agent drafts them. Stop the API before a reset. Production runs both on deployment (`deploy/README.md`).

### Running as in production

```bash
bun run build
H4B_ENV=prod H4B_SESSION_SECRET=... uv run --package h4b-api uvicorn api.main:app --port 8000
```

The API serves the built web app on the same port, along with `/api/health`.

### Tracing the agent with Phoenix

```bash
uvx --from arize-phoenix phoenix serve     # interface at http://localhost:6006
H4B_OTLP_ENDPOINT=http://localhost:6006/v1/traces bun run dev
```

Each draft creates a `write_draft` trace with the agent run, the model calls and the tool calls. Its `trace_id` is stored in the `submit_draft` entry of the audit log. Spans contain only what the model sees: the summary with personal data masked, and text with placeholders.

### Docker and deployment

`Dockerfile` builds a single image: the API also serves the web app on port 8000, and cases are stored in the `/data` volume. `deploy/compose.yaml` runs that image behind Caddy, with automatic HTTPS when a domain is set. CI builds the image on every run. On `main`, CI pushes the image to GHCR and, once a server is configured, deploys it over SSH. `deploy/README.md` covers the first server installation and the variables to set on GitHub.

```bash
docker build -t h4b . && docker run -p 8000:8000 -e H4B_SESSION_SECRET=dev -e H4B_COOKIE_SECURE=false h4b
```

### The drafting agent and the model

The agent uses PydanticAI. It writes wording only: the engine decides the conclusion and the product, and every figure is a placeholder that points to the evidence ledger. Business names, tax codes and account numbers are masked in everything sent to the model, both prompts and tool results. The system prompt is `apps/api/prompts/system.md`, and its hash is written to the audit log with every draft.

| Environment variable | Default | Meaning |
|-|-|-|
| `H4B_LLM` | `mock` | `mock`: a deterministic simulated model that needs no key; `openai`: any OpenAI-compatible endpoint |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | | Endpoint, key and model name when `H4B_LLM=openai` |
| `LLM_OUTPUT_MODE` | `tool` | `tool`, `native` (JSON schema), or `prompted` for endpoints without tool calling |
| `LLM_TEMPERATURE` | `0.2` | Sampling temperature |
| `DEMO_ACCESS_CODE` | empty | Shared access code required before demo sign-in |
| `H4B_HIDE_NAMES` | empty | `true`: every business is shown as "Doanh nghiệp <sme_id>", for screen recordings |

Test run on 23/12/2026: `or-deepseek-v4.1-flash-1214` (DeepSeek V4.1 Flash) through UnoRouter, with `LLM_OUTPUT_MODE=tool`, passed all ten rules O01–O08, O10 and O11 on the first draft in 24 of 24 runs with no self-correction: the four demo cases, three times each in Vietnamese and in English.

```bash
H4B_LLM=openai LLM_BASE_URL=https://api.unorouter.com/v1 LLM_API_KEY=... \
LLM_MODEL=or-deepseek-v4.1-flash-1214 bun run dev
```

## Testing

### Running the tests

```bash
bun run test
```

This command runs pytest for the engine (`packages/engine/tests`, 239 tests) and then for the API (`apps/api/tests`, 64 tests). Every test uses `H4B_LLM=mock`, needs no key and calls no real model.

### Test suites

| File | What it checks |
|-|-|
| `packages/engine/tests/test_engine.py` | Product eligibility matches every row of `practice_set/practice_t1_eligibility.csv` (684 rows, including the first E rule failed under Appendix A); lowest balance, its week and the first negative week match `practice_t1_cashflow.csv`; the safety buffer and funding need match the six examples in `samples/vi_du_tinh_huong.md`; the four demo cases; a factoring cost calculated by hand; ranking of options; advisory scope; the VPBank alternative; actions N01–N03; N01/N02 what-ifs recomputed in a separate ledger (SME0009 with a 60-day extension gives a need of 4,632,000,000) and refused when out of range; documents for each option; every figure traceable to evidence; the same data gives the same evidence |
| `packages/engine/tests/test_workflow.py` | State machine: the customer sees nothing before approval; an event outside `TRANSITIONS` is refused and still logged; no data is read without consent; the template takes over after two failed drafts; an RM edit must pass the O rules; a return needs a comment; reopening; replaying the log rebuilds the same case, or refuses when it cannot be reproduced |
| `packages/engine/tests/test_output_check.py` | Rules O01–O08, O10 and O11: a valid draft passes all of them, and each bad draft fails exactly its own rule. The bad drafts cover: a figure without a placeholder, a wrong conclusion or product, a product outside the scope, a missing repayment source, wording that implies loan approval, a missing VPBank alternative, leaked personal data or another case, a missing action without a loan, a loan used to repay old debt, a wrong or missing section heading, and a main plan that does not name the action the partner agreed to |
| `apps/api/tests/test_api.py` | The flow through the API: a session and access code are required; a customer opens only their own case; only the RM records consent; the agent drafts and the draft reaches the RM; the template and engine tables when the model fails; an unreachable model; approve, edit, return, close, reopen; a restart rebuilds cases from the log; the log cannot be edited or deleted; no business name, tax code or account number reaches the model or the log |

The ten draft rules, O01–O08, O10 and O11:

| Rule | A draft fails when |
|-|-|
| O01 | It contains a figure that is not a placeholder, a placeholder that does not point to this case's evidence, or `{{ }}` around something that is not an evidence code (such as `{{P-VCB-OD}}`) |
| O02 | Its conclusion or product differs from decision D; it names a product outside the scope; it names an ineligible product without citing the E rule that blocks it; it recommends a product other than the one D chose, or any product when D does not lend ("Nên vay P-VCB-OD", should borrow P-VCB-OD, for SME0007); or it recommends a loan while calling the shortfall structural or citing the two negative blocks of D02 |
| O03 | It recommends a loan without citing the dated repayment source of the chosen option, without naming a risk of the loan, or without saying that the loan needs collateral when the engine sets the flag `can_tsbd` |
| O04 | It says or implies that the loan is approved, will be disbursed or is committed |
| O05 | A market case whose chosen product is not from VPBank does not name the nearest VPBank option (and the rule that blocks it, if any) |
| O06 | It reveals a business name, tax code or account number, or mentions another case |
| O07 | It omits an action without a loan that the engine found, or states the excess of costs over income (N03) without mentioning how to raise the margin |
| O08 | It suggests using the loan to repay or roll over existing debt, also when typed without accents |
| O10 | It is not divided into the sections set for the conclusion: one `## <heading>` per line, in the right order, nothing added or removed (`SECTIONS` in `output_check.py`). Each heading has a Vietnamese and an English form. Loan: "Why your business is short of cash", "Recommended way to borrow", "Cost and repayment source", "What to do". No funding needed: "Your business's cash flow", "What to do". Should not borrow: "Why your business is short of cash", "Why not borrow yet", "What to do". When the partner has agreed and H03 selects that action as the main plan, the section "Main plan" follows the first section and "Recommended way to borrow" becomes "Fallback loan" (`sections()`) |
| O11 | H03 selects an action the partner agreed to as the main plan, and the "Main plan" section does not cite the evidence of that action, or cites the evidence of the loan (DR-08, DQ-12) |

### Four demo cases

`test_demo_cases_match_expected_results` fixes the D rule, the lowest balance, its week and the funding need of all four cases. The figures below come from the engine with `RULE_SET_VERSION` 0.7.0 and are in VND. Version 0.5.0 added group H, 0.6.0 added outputs to H01, and 0.7.0 added H03 and outputs to N; none of them changed a figure here. "Need" is the amount that keeps the balance from falling below the safety buffer over 26 weeks, rounded up to the next VND million. The negative balance as defined in Appendix A is reported separately. "Section" refers to a section of the brief.

#### SME0009: short of cash, several options (market)

- **Input**: a consumer goods distributor that buys stock before orders; market scope; CIC group 1; inventory available as collateral. Available cash 679,344,000. Critical payment on 25/12/2026.
- **Output**: the balance is negative from week 4 and lowest at −4,959,512,000 in week 4. The safety buffer is 345,848,000 and the need 5,306,000,000; cash returns above the buffer in week 21. The decision is **D05 `tai_tro_thieu_hut`** (finance the shortfall), with **P-MB-WC** chosen for 5,306,000,000: 100% coverage, on time for the payment, cost 247,268,322. The repayment source is the cash flow recovery in week 21 (28/04/2027). P-VPB-REV also covers the full need on time but costs 38,499,755 more, so it is named as the VPBank alternative together with the cost difference. Five products are eligible. Action N01 (ask the supplier to extend the invoice due on 25/12 by 30 days) only reduces the need to 4,806,000,000 and does not replace the loan.
- **Why it is right**: section 7 asks for the size and timing of the need, a comparison of at least two options, and a VPBank option where relevant. Products marked `tu_van_vpbank` are excluded because this is a market case (section 5.1, condition 1). Options are ranked by timing and coverage first, then by total cost, and P-MB-WC is the cheapest of those that cover the full need on time. Section 6.3 is met because the top product is not from VPBank and the VPBank alternative is named.

#### SME1091: advice within VPBank products

- **Input**: a mechanical manufacturer; scope `chi_vpbank` (VPBank only); main bank VPBank; CIC group 2; no collateral; a large confirmed receivable. Available cash 1,722,765,000. Critical payment on 19/12/2026.
- **Output**: the balance is negative from week 3 and lowest at −3,157,704,000 in week 4. The safety buffer is 877,044,000 and the need 4,035,000,000, with recovery in week 11. The decision is **D05 `tai_tro_thieu_hut`**, with **P-VPB-FACT** (factoring) chosen for 4,035,000,000, which is below 80% of the confirmed invoice of 5,519,000,000 due on 11/02/2027. It is used for 66 days at 13.7% a year and costs 116,097,452. The other VPBank products cover only part of the need (P-VPB-OD-HDDT and P-VPB-GROW 500,000,000 each, P-VPB-LIMIT 134,259,000). Two actions need no loan. N02 asks the buyer to pay that invoice early, on 17/12, at a discount cost of 50,805,041; this is cheaper than factoring and brings the need to 0. N01 asks the supplier to extend an invoice of 4.8 billion and brings the need to 3,498,000,000.
- **Why it is right**: section 5.1 allows advice on VPBank products only, and section 7 asks for them to be compared with one another and with options that need no loan. Section 6.2 requires a named repayment source with a date: here, a specific invoice and 11/02/2027. An N action depends on the agreement of the buyer or supplier, so the engine keeps the financing as its recommendation, and the draft must state both N01 and N02 (O07) so that the RM discusses the cheaper action with the customer first. There is no VPBank alternative because every product is already from VPBank.

#### SME0007: should not borrow (market)

- **Input**: a logistics company; market scope; CIC group 1; real estate available as collateral. Gross margin is 15.24% while operating costs are 25.14% of revenue. Available cash 231,134,000.
- **Output**: the balance is negative from week 4 and falls until the end of the period, lowest at −3,076,525,000 in week 26; cash never returns to the safety buffer. The need is 3,349,000,000. The decision is **D02 `khong_nen_vay_thieu_hut_co_cau`** (should not borrow, structural shortfall) and no product is chosen, although six products are eligible and P-VCB-OD could cover the full need. The evidence records the reason: two adjacent 4-week blocks have negative net cash flow (weeks 1–4: −108,768,000 after the one-off outflow in week 4 is cut to the median; weeks 5–8: −40,567,000), and no invoice, order or harvest exists to repay a loan. N03 instead states the gap to close each month by cutting costs or raising the margin: 229,490,000.
- **Why it is right**: section 7 asks whether the loan would finance continuing losses and what to do instead. It would here: operating costs exceed gross profit, so a loan would only cover losses and would have no repayment source, which section 6.2 requires. A bank's ability to approve a loan does not mean the business should take it. This is the "do not borrow" case required by section 8.

#### SME0071: the team's own case, where an action without a loan can cover the shortfall

- **Input**: a mechanical manufacturer; market scope; CIC group 1; real estate available as collateral; all five common documents present in the credit file. Available cash 560,324,000. Critical payment on 21/12/2026.
- **Output**: the balance is negative from week 3 and lowest at −1,433,614,000 in week 4. The safety buffer is 285,256,000 and the need 1,719,000,000, with recovery by week 7. The decision is **D05 `tai_tro_thieu_hut`**, with **P-VCB-OD** (secured overdraft) chosen for 1,719,000,000, used for 41 days at a cost of 27,518,129. The repayment source is the cash flow recovery in week 7 (20/01/2027). P-VPB-REV is the VPBank alternative and costs 11,524,364 more. N01: if the supplier extends the invoice due on 21/12 by 30 days, the need falls to 0. P-EXIST is removed because it is below the minimum loan amount (P07); the supply chain finance product is blocked by E07.
- **Why the team chose it and why it is right**: this case shows what sets the solution apart. A short gap can be resolved without a loan, and the draft may not hide that (O07). The engine still prepares the cheapest overdraft that arrives on time, in case the supplier declines, because an N action is conditional advice. The case also shows documents by option (a secured overdraft adds collateral documents) and the reason each product is excluded.

### Edge cases with tests

- **No consent**: without consent to the CIC check or to data use, the engine and the agent do not run, no evidence exists, and the refused attempt is still logged. Anyone other than an RM cannot record consent on a customer's behalf (`test_nothing_is_read_without_consent`, `test_without_consent_the_engine_and_the_agent_never_run`, `test_only_the_rm_records_consent_and_a_refusal_is_logged`).
- **VPBank scope only**: a `chi_vpbank` case sees VPBank products only, and a market case does not see `tu_van_vpbank` products (`test_vpbank_scope_offers_only_vpbank_products`, `test_market_case_excludes_vpbank_only_products`).
- **A negative stretch still open at the end of the period**: each stretch of negative balance is reported separately, including one that runs to week 26 (`test_separate_negative_stretches_are_reported_one_by_one`, `test_the_rm_sees_each_negative_stretch_as_c02_reports_it`).
- **Failed drafts**: after two failed drafts the template writes the advice; when the template fails, the RM receives the engine's tables; a draft that arrives after the case has changed state is dropped (`test_two_failed_drafts_hand_over_to_the_template`, `test_a_failed_template_leaves_the_engine_tables`, `test_a_draft_written_while_the_case_moved_on_is_dropped`).
- **Repaying old debt, typed without accents**: "tra no cu" (repay old debt) and its variants still fail O08, while "kiểm tra" (check), "cụ thể" (specific), "cam kết" (commit) and a sentence about repaying the new loan do not (`test_debt_repayment_wording_fails_without_diacritics`, `test_unaccented_or_colliding_words_do_not_fail_o08`).
- **Others**: with no need, no option is priced (D01); overdue debt blocks every product (D03); with no repayment source the conclusion is not to borrow; an option below the minimum amount or used beyond its tenor is removed; partial coverage (D06) and insufficient credit (D07); a household business cannot use company products.

## Assumptions and limitations

- **The method parameters are the team's own**, not mandatory conditions: safety buffer, the 70%/45% coverage thresholds, 4-week blocks, the one-off outflow multiple, the rate position by CIC group, the minimum loan amount and the days of supplier extension. All are in `packages/engine/engine/params.py` with their reasons. The current version is `RULE_SET_VERSION = "0.7.0"`. Changing a parameter requires a new version, and cases logged under the old version refuse to replay; in that case, run `python -m api.seed reset --if-stale`.
- **The table of documents by product (P09) is a team assumption** awaiting confirmation. The data package contains only the common documents of each case; documents specific to a funding source are derived from the credit file under Circular 39/2016/TT-NHNN.
- **Interest rates are illustrative**, except those marked as public in `financing_products.co_so_lai_suat`. They are not a price list.
- **Forecast**: the engine uses the 26-week forecast supplied in the dataset and makes no forecast of its own.
- **Not in the MVP**: a shortfall at the exact payment time within a week (the engine uses week-end balances), and levels 2 and 3 of the credit file.
- **Identity is for demonstration only**: no passwords and no real sign-in.
- **One API process**: case state is rebuilt from the log inside one process; several API instances in parallel are not supported yet.
- **Model**: the default `H4B_LLM=mock` needs no key. To run a real model, set `H4B_LLM=openai` with `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` and `LLM_OUTPUT_MODE` (see the test run above). Whatever the model, the engine decides the figures and the conclusion.

## Simulated parts and third-party resources

### Simulated parts

- **Customers and figures**: all come from the organisers' simulated dataset. There are no real customers.
- **Sign-in and verification codes**: demo users are predefined and have no passwords; the verification code appears on the screen instead of being sent by SMS or email.
- **CIC check, partner replies and replies from the credit contact**: the RM or the customer records them on the screen. The system is not connected to CIC, a bank or a supplier.
- **Documents and the handoff package**: only their status is recorded. No file is uploaded and nothing is sent to an appraisal system.
- **Mock model**: `H4B_LLM=mock` serves the tests and runs without a key. The live version uses a real model.

### Third-party resources

| Resource | Used for | Licence |
|-|-|-|
| DeepSeek V4.1 Flash, through an OpenAI-compatible gateway | Drafts and answers for the RM | Service, under the provider's terms |
| FastAPI, Pydantic, PydanticAI | API, type checks, agents | MIT |
| Uvicorn, itsdangerous | Running the API, signing the session cookie | BSD-3-Clause |
| OpenAI SDK, OpenTelemetry | Model calls, tracing | Apache-2.0 |
| React, TanStack Query and Router, Recharts, Valibot, Zustand, Tailwind CSS, Vite | Web interface | MIT |
| Be Vietnam Pro, JetBrains Mono | Fonts | OFL-1.1 |
| Caddy | HTTPS and proxy on the server | Apache-2.0 |
| Arize Phoenix | Viewing agent traces, optional | Elastic License 2.0 |

The sources of the market figures are in [market sources](brd/market-sources.md). `bun.lock` and `uv.lock` hold the exact version of each package.

## The organisers' dataset

This is a simulated dataset on the working capital of small and medium-sized enterprises in Vietnam. The data date is **03/12/2026**. Amounts are in **VND**, except for some accounts and export invoices recorded in USD and converted at the fixed rate of the dataset.

It contains no customer data and no real bank statements. An interest rate is public only when `financing_products.co_so_lai_suat` says `cong_khai`. The other rates are illustrative and are not a price list.

### Why the problem was narrowed

The original problem combined several cash flow tasks: spending and budgets, receivables and payables, and liquidity. Expert feedback was that an SME should not take on all of them at once, and that following one decision from start to finish is more useful.

The dataset follows that proposal: **AI Working Capital Financing Agent**.

An SME has an upcoming contract or payment. The agent must do four things within the same case:

1. Determine whether working capital will fall short in the forecast period, and by how much.
2. Compare the funding channels the business is actually eligible for.
3. Propose an option that is cheap, on time for the payment, and covers the gap. Sometimes the right option is not to borrow.
4. State which documents are missing for a financing application, then give the net benefit in money.

Recurring costs, invoices, receivables and payables remain in the data because they are inputs to the cash forecast. They are not separate products for the competition.

### Size

There are 1,350 cases. The first 1,000 are multi-bank SMEs. The next 300 are businesses compared with VPBank products only. The last 50 are household businesses, also in the VPBank set.

Each case has customers, suppliers, accounts, 12 months of statements, receivables and payables, recurring costs and a 26-week forecast. The row count of each file is in `data/manifest.json`.

Teams receive `data/`, `docs/`, `samples/` and `practice_set/`. The organisers keep the answers and the designed situations and do not distribute them.

| File for teams | Role |
|-|-|
| `data/working_capital_cases.csv` | One row per case. It contains no designed situation, computed funding need, label or explanation. |
| `data/weekly_cashflow_forecast.csv` | 26 weeks of balances, inflows and outflows. It has no shortfall column. |
| `data/financing_products.csv` | Product conditions. The column `co_so_lai_suat` says which figures come from websites and which are illustrative. |
| `data/bank_transactions.csv` | Statements from 01/12/2025 until before 03/12/2026. |
| `data/working_capital.sqlite` | The tables teams may read. |

The other tables in `data/` are short profiles, customers, suppliers, accounts, receivables, payables, recurring costs, orders, 12-month profit and loss, the document checklist and operating difficulties. The checklist given to teams does not include the column with the product group the organisers chose.

The brief, the mandatory product conditions and the judging criteria are in the **Round 2 brief, Topic 1 (Light version)**. Where a document in this package differs from the brief, the brief takes precedence. The practice set of 50 cases (`practice_set/`) provides reference balances and eligibility results for self-checking.

### Opening the data

SQLite suits the statement file better than Excel, as it has about 208,000 rows.

```bash
sqlite3 data/working_capital.sqlite
```

```sql
SELECT case_id, loai_hinh, nganh, pham_vi_tu_van, tien_kha_dung_vnd
FROM working_capital_cases
WHERE sme_id = 'SME0001';
```

Sample queries are in `docs/queries.sql`. The SQLite file given to teams does not contain the answers.

The CSV files use UTF-8 with a BOM so that Excel displays Vietnamese correctly. The join key is `sme_id`. Invoices and transactions have their own keys.

### Business flow of the dataset

```text
SME case
  → weekly forecast (opening cash, inflows, outflows, safety buffer)
  → funding need = amount to inject so that the balance does not fall below the safety buffer
  → for each product: is it eligible, how much can be borrowed, what does it cost, does it meet the payment date
  → choose the reference option or decline
  → checklist of missing documents
  → gross profit retained minus the cost of capital
```

`docs/recommendation-logic.md` describes a transparent reference rule. A team may reach a different option if it can explain the choice by cost, timing and risk.

The 1,000 market cases are stratified by business situation, not by market frequency. The 350 cases with `pham_vi_tu_van = chi_vpbank` may be advised on VPBank products only. An agent meets the requirement when it reaches its conclusion from balances, receivables and payables, payment dates and product policy.

The funding need is not given. Teams compute it from week-end balances and the safety buffer rule in `docs/recommendation-logic.md`.

### What is deliberately not simulated

- VAT, corporate income tax and Tet bonuses.
- Real bank market shares. Bank names in the 1,000 market cases only give the products a familiar provider.
- Absolute interest rates for VPBank groups where the website gives only a reduction from the base rate. See `docs/vpbank-public-snapshot.md`.
- `NhanhVon` and `VonLinhHoat` are simulated lenders.
- The USD/VND rate is fixed at **25,400** and is used only for conversion within the dataset.
- USD balances are not added automatically to the VND forecast.
- The weekly forecast is a steady revenue model plus one-off items. Open invoices must not be added again, because collections in the working-capital cycle are already in the forecast.
- Past statements match the opening balance and the balance on 03/12/2026. Statements are not a forecast.
