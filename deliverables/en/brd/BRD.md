# Business Requirements Document (BRD): Finpal, a working-capital advisory assistant for RMs

| Item | Content |
|---|---|
| Project | Finpal, AI Working Capital Financing Agent (Round 2, Topic 1); the repository is named H4B |
| Document version | 1.2, English edition, 23/12/2026. Version 1.1 of 19/12/2026 merged sections 3.3 and 3.4 and US-09 to US-12 from the version sent to the mentor on 17/12/2026, and moved to the standard codes of `SOURCE_OF_TRUTH.md`; the Google Docs version is no longer a source |
| Engine rule set | `RULE_SET_VERSION = 0.7.0` (`packages/engine/engine/params.py`) |
| Source of codes | `SOURCE_OF_TRUTH.md` issues every BR, UC, SU and rule code; this document only cites them |
| Companion documents | `market-sources.md` (market sources), `financial-model.xlsx` and `financial-model.md` (financial model), `business-flow.md` (As-Is and To-Be diagrams) |
| Data labels | **[ME]** market evidence with a source and date (codes M1–M15 in `market-sources.md`); **[SD]** observation on the simulated dataset, which is not market evidence; **[AS]** assumption made by the team |
| Personal data | This document refers to cases by `sme_id` only. It contains no business name, tax code or account number |

Terms used throughout: **RM** is the bank's relationship manager; **CIC** is Vietnam's Credit Information Center; **SME** is a small or medium-sized enterprise; **ETA** is an expected date. Codes, state names and field names stay in Vietnamese without accents, as they appear in the code, and are explained where they first matter.

## 1. Market context, target segment and problem

### 1.1 Market context

- SMEs make up most Vietnamese businesses: 940,078 businesses were operating on 31/12/2024 and nearly 98% of them were SMEs **[ME M2]**. FiinGroup counts 914,000 SMEs, about 94% of businesses under its own classification **[ME M1]**.
- SMEs provide many jobs but a small share of revenue: 6.6 million workers, 38.6% of the labour force, and under 20% of total business revenue **[ME M1]**. The team found no recent official figure for the GDP share of SMEs alone; the private sector accounts for about 42% of GDP **[ME M4]**.
- SMEs have limited access to credit: only 20.5% have a loan, compared with 61.4% of large businesses **[ME M1]**. IFC estimates that only 32.18% of MSME credit demand is met, leaving a gap of nearly USD 24 billion **[ME M5]**. SME loans outstanding at the end of August 2026 exceeded VND 4.1 million billion (4.1 quadrillion), about 20% of total credit in the economy **[ME M6]**.
- Access to finance is the second-largest obstacle for Vietnamese businesses (21%) and the largest for medium-sized ones (31%) **[ME M7]**. 32.8% of businesses use supplier or customer credit to finance working capital **[ME M7]**.
- The State Bank of Vietnam wants SME credit assessment to rely more on business plans, cash flow and value chains, and less on collateral **[ME M6]**. This is the weakness Appendix C describes at step 4.
- VPBank serves about 200,000 SMEs. In 2025 its number of SME customers grew 30% and its SME loans grew 38%. Flexible working capital and supply chain finance are its main growth drivers, and its direction for 2026 is to use transaction data and AI to predict needs and shorten the time to funding **[ME M8]**. The 2026 programmes that cut interest rates on working-capital loans **[ME M9, M11]** show that working capital is a need the bank is targeting.
- RM workload: DBS reports that credit memos and related work take up to 40% of an RM's time, and aims to cut this by at least 30% with AI drafts that people review **[ME M12]**. Those figures cover large and mid-sized corporate customers in Singapore. The team found no equivalent number of hours for Vietnamese SMEs, so the hours in the financial model are **[AS]**.

### 1.2 Target segment

**Primary user: SME RMs at VPBank**, when they advise on short-term working capital (under 12 months) for SMEs and household businesses that hold accounts at the bank. **End beneficiary: the SME owner**, who reads the advice after the RM approves it.

Reasons for this choice:

1. The RM is the bottleneck of today's journey: the RM looks up data, compares products and writes proposals by hand (Appendix C, steps 2–5). A tool for RMs reaches every customer they serve, while an app for SME owners has to win each user separately.
2. The bank already holds statements, e-invoices, receivables, payables and repayment schedules (Appendix C, business notes). Placing the tool with the RM allows this data to be used with the customer's consent and keeps a person responsible for the advice.
3. The customer base is large enough and has a public figure: about 200,000 SMEs at VPBank **[ME M8]**, while only about 20.5% of SMEs have a loan **[ME M1]**. Sound advice, including advice not to borrow, creates value for the rest.
4. The brief requires both scopes: neutral advice across the market (1,000 cases) and advice within VPBank products (350 cases, including 50 household businesses). The engine handles both with one process; only rule E01a changes the set of products.

Outside the segment: large corporations, medium- and long-term loans for fixed assets, and full financial management.

### 1.3 Problem statement

SME owners are often profitable on their contracts yet short of cash in the week they must pay suppliers, wages or materials. They have no cash flow forecast, notice the gap late, find options hard to compare, and do not know whether they should borrow. The RM does every step by hand: estimating the need, checking product conditions, comparing costs, listing documents and writing the proposal. The RM often proposes a familiar secured product instead of the most suitable one.

The specific problems below are used to trace the requirements in section 4:

| Code | Problem | Source |
|---|---|---|
| PB1 | The cash gap is noticed late; there is no cash flow forecast; amount and timing are estimated by hand | Appendix C, steps 1–2 |
| PB2 | Options are scattered and hard to compare on conditions, cost, speed, documents and risk | Appendix C, step 3 |
| PB3 | Proposals lean towards secured loans; a better-suited product or an option without a loan may not be mentioned | Appendix C, step 4 |
| PB4 | A loan may finance continuing losses, or have no specific repayment source | Brief, sections 6.2 and 7 |
| PB5 | Files go back and forth because document requirements differ by product | Appendix C, step 5 |
| PB6 | RMs spend many hours on each advisory case | Brief, section 1; DBS **[ME M12]** |
| PB7 | Risks of using AI: invented figures, wording that implies loan approval, data leaks, nobody accountable | Brief, section 6.4 and Part C |
| PB8 | Money arrives after the critical payment date | Appendix C, step 7 |

## 2. Stakeholders and needs

| Stakeholder | Role in the MVP (`apps/api/api/users.py`) | Needs | How the MVP meets them |
|---|---|---|---|
| SME RM | `rm`: records consent given outside the system (with its channel), approves, edits, sends, returns, closes, reopens, asks the assistant, runs what-ifs, requests documents, records verification results, records the response ETA, hands the case to appraisal | Know quickly whether the customer is short of cash, by how much and when; compare options fairly; have a correct draft to edit and approve; be able to explain every figure; know which case to handle first | Rule engine C/E/P/N/D/V/H, queue ordered by processing deadline, comparison table, evidence ledger, drafts checked by O01–O08, O10 and O11, Q&A assistant and what-if |
| SME owner, accountant | `khach_hang`: creates an account with a verification code, gives and withdraws consent, marks documents, views their own case after the RM sends it | Know whether to borrow, the real cost, the repayment source, the missing documents and who each task is waiting on; not be pushed into an unnecessary loan | Customer screen: consent by data type, tasks and progress, documents, advice sent, next update date, and a notice that this is not a credit decision |
| Household business | Same as customer; cases from SME1301 | Be assessed without financial statements; see products meant for household businesses | E01b blocks products for the wrong customer type; P09 replaces the registration document with `dk_hkd`; the assessment uses statements and cash flow |
| Credit appraisal officer | `tham_dinh`: reads the case, audit log, Q&A and handoff package; records an opinion while the draft waits for the RM | See the data, calculations and reasons; distinguish documents that are available, verified and missing; receive a case only when it is ready | Evidence ledger with the inputs of each rule; append-only audit log; `record_opinion`; handoff package when H02 gives level 3 |
| SME division management | No role in the MVP | RM productivity, proposal quality, compliance risk | Metrics in section 8; financial model |
| Risk, compliance, legal | No role in the MVP | No commitment to lend, no disbursement, data protection, traceability | O04, O06, O08, consent before any data is read, masking before data reaches the model, `RULE_SET_VERSION` |
| Technology and model operations | No role | Changing the model does not change conclusions; a fallback when the model fails | The model writes wording only; three fallback levels; the prompt hash is logged with each draft |

## 3. As-Is and To-Be processes

The Mermaid source and the explanatory tables are in `business-flow.md`.

### 3.1 As-Is

Based on Appendix C and checked against market sources (M6, M7, M12). There is no AI and no rule engine; red boxes are pain points.

![As-Is diagram](business-flow-as-is.png)

### 3.2 To-Be

The MVP covers steps 2–5 of Appendix C (analysis, forecast, assessment, advice). Purple boxes show where AI (the language model) works, orange boxes show where people review, blue boxes are the deterministic rule engine, and grey boxes are outside the MVP.

![To-Be diagram](business-flow-to-be.png)

### 3.3 Main changes from As-Is to To-Be

| Appendix C step | As-Is | To-Be with Finpal |
|---|---|---|
| 1. Trigger | The customer notices the gap, usually late | The RM opens the case; the engine reads the 26-week forecast and reports the first negative week (C02). Proactive alerts from account signals belong to a later phase |
| 2. Estimate the need | By hand | C01–C04: week-end balances, the actual deficit under Appendix A kept separate from the safety buffer, the funding need, and the recovery week |
| 3. Look for options | Scattered | E01a–E10 check every product in scope; P01–P10 compute amount, cost, timing, documents and risks; N01–N03 list ways to avoid borrowing |
| 4. Proposal | Available products, leaning towards collateral | D01–D07 choose by timing, coverage of the need, then cost, and may conclude that the customer should not borrow; V01 names the VPBank alternative; AI writes the advice in fixed sections, O01–O08, O10 and O11 check it, and the RM approves it |
| 5. Application file | Several rounds | P09 lists documents by the funding source of each option and marks them as available, missing or not checkable. The customer marks "already have" or "will submit" with a date; the RM requests documents and records verification results; every action is logged |
| 5→6. Handoff to appraisal | The RM tracks deadlines and decides when to hand off | H01 compares the response ETA entered by the RM with the latest response date that still brings the money in before the payment date; H02 checks three handoff conditions and sets the intake level; the RM exports the handoff package when all are met |
| 6–9 | By hand | Outside the MVP; appraisal can read the evidence ledger, the audit log and the handoff package |

### 3.4 The RM's two workflows

The RM interface has two workflows. Workflow 1 manages the overall workload: the queue of open cases, the tasks to do, and finding and opening a case (UC-11). Workflow 2 is the workspace of one case and opens only after the RM selects that case.

| Area of the interface | Workflow | Use case | Content |
|---|---|---|---|
| Business cases (Hồ sơ doanh nghiệp) | 1 | UC-11 | Task counts by type, the next task of each case, the processing deadline from H01 and its urgency; a case list with search, filters and sorting |
| Overview (Tổng quan) | 2 | UC-12, UC-10 | State, lifecycle, next task, conclusion, intake level, reviews |
| Analysis (Phân tích) | 2 | UC-02 to UC-04 | 26-week cash flow and structural check; comparison of options; actions that need no loan |
| Advice (Bản tư vấn) | 2 | UC-05, UC-06 | Draft in sections, O checks, approve then send |
| Documents (Giấy tờ) | 2 | UC-13 | Documents by option, what the customer has marked, RM requests and verification |
| Follow-up and handoff (Theo dõi và bàn giao) | 2 | UC-14, UC-15 | Processing deadline, response and funds ETA, three handoff conditions, handoff package |

ETA verification and handoff are separate from Analysis because they concern handling the case after a conclusion exists.

### 3.5 The SME owner's journey

Version 1.0 only let SME owners read approved advice. Since version 1.1, SME owners have their own account: they register, consent to data use, mark documents and follow pending tasks. The journey has 11 SU use cases linked to the RM's use cases. SU-09 to SU-11 were numbered later, so the table follows the order of the journey, not the numbers.

| Code | SME owner use case | Linked to RM | MVP scope |
|---|---|---|---|
| SU-01 | Notice an upcoming obligation and contact the RM | UC-01 | Outside the system; automatic alerts are on the roadmap (BR-23) |
| SU-09 | Create an account and start the journey | UC-01 | Yes: tax code and a one-time verification code |
| SU-02 | Provide information and consent to data use | UC-01 | Yes: consent by data type, can be withdrawn |
| SU-10 | Submit the initial documents | UC-13 | Yes, without file upload: mark "already have" or "will submit" |
| SU-03 | Read the advice the RM approved | UC-02, UC-05, UC-06 | Yes |
| SU-04 | Ask the supplier or buyer to confirm | UC-03, UC-07 | Outside the system; the advice raises it through N01 and N02 |
| SU-05 | Add documents for the repayment source | UC-13 | Yes: the customer marks, the RM verifies |
| SU-11 | Complete the file when documents are missing | UC-13 | Yes, without file upload |
| SU-06 | Follow pending tasks and update dates | UC-13, UC-14 | Yes |
| SU-07 | Receive advice not to borrow, or to pause borrowing | UC-04, UC-06 | Yes |
| SU-08 | Move to the bank's credit appraisal | UC-15 | Partly: the RM exports the handoff package; credit appraisal is out of scope (BR-26) |

SME owners see only the advice the RM has sent. They do not see drafts, O check results, appraisal opinions or internal tables. Everything they see carries a fixed notice that this is advice, not loan approval. Working through the RM (in person, by phone, on paper) remains possible: the RM records consent given outside the system together with its channel.

## 4. Business requirements, priority and status

Priorities follow MoSCoW: **M** must have, **S** should have, **C** could have, **W** will not have this time; **Unranked** marks a requirement that is built but whose priority the team has not settled. Status values: **Done** (code and tests exist), **Partial**, **Roadmap**, **Not planned**. Names, priorities and statuses follow section 6 of `SOURCE_OF_TRUTH.md`.

| Code | Requirement | Problem | Priority | MVP status | Implementation / evidence |
|---|---|---|---|---|---|
| BR-01 | Record the customer's consent to the CIC check and data use before reading any data | PB7 | M | Done | `give_consent` (by the customer) or `record_consent` (by the RM, with the channel) in `TRANSITIONS`; test `test_nothing_is_read_without_consent` |
| BR-02 | Show the financial position: inflows, outflows, 26-week balance, receivables and payables, unused limit, causes of liquidity risk | PB1 | M | Done | C01, C02; cash flow screen |
| BR-03 | Estimate whether there is a shortfall, when, how much and for how long; keep the actual deficit under Appendix A separate from the safety buffer | PB1 | M | Done | C02 (actual deficit, each negative stretch), C03 (safety buffer), C04 (need, recovery week); matches `practice_t1_cashflow.csv` |
| BR-04 | Apply the 10 mandatory conditions of Appendix A to every product in scope and list every blocking condition | PB2 | M | Done | E01a–E10; matches the 684 rows of `practice_t1_eligibility.csv` |
| BR-05 | Respect the advisory scope: market cases do not see `tu_van_vpbank` products; VPBank cases see VPBank products only | PB2 | M | Done | E01a; O02 blocks drafts that name a product outside the scope |
| BR-06 | Compare options on amount, total cost, disbursement date, time in use, tenor, collateral, documents and risks | PB2, PB8 | M | Done | P01–P10; comparison table |
| BR-07 | List actions that need no loan (supplier extension, early collection, higher margin, lower costs) and do not let the loan hide a cheaper option | PB3 | M | Done | N01–N03 (the reason is recorded when one does not apply); O07; the RM records whether the partner agrees, and H03 selects the main plan |
| BR-08 | Conclude whether the customer should borrow; if not, give the reason and what to do instead | PB4 | M | Done | D01–D04; case SME0007 → D02 |
| BR-09 | A recommended loan must have a named repayment source with a date | PB4 | M | Done | P02 `repayment_source`; D04; O03 |
| BR-10 | Give a VPBank alternative for market cases when the top option is not from VPBank; if there is none, name the blocking condition | PB2 | M | Done | V01; O05 |
| BR-11 | List documents for each option and distinguish available, missing and not checkable | PB5 | S | Partial | P09; the table of documents by funding source is a team assumption awaiting confirmation |
| BR-12 | Every figure in the advice can be traced to data or a calculation | PB7 | M | Done | Evidence ledger; `{{evidence_id.field}}` placeholders; O01 |
| BR-13 | No wording says or implies that a loan is approved; the product does not disburse, transact or sign | PB7 | M | Done | O04; the workflow has no disbursement event; notice on the customer screen |
| BR-14 | The RM approves before the customer sees anything; the RM can edit, return with a comment, close and reopen | PB7 | M | Done | Only the `rm` role can `approve` and `send`; `customer_view` reads only cases in `da_gui` (sent), after the RM approves and sends; an RM edit must pass O01–O08, O10 and O11; the return comment or reopening reason is masked and passed to the redraft |
| BR-15 | Mask personal data in prompts, logs and traces; never read across customers | PB7 | M | Done | `agent._mask`; O06; every query is limited to one `sme_id` |
| BR-16 | Never suggest using a loan to repay or roll over existing debt | PB4 | M | Done | O08 (also when typed without Vietnamese accents) |
| BR-17 | AI writes an explanation that is easy to understand; when the model fails, a safe output remains | PB6, PB7 | M | Done | PydanticAI agent; template after 2 failed drafts; engine tables when the template fails |
| BR-18 | Append-only audit log from which a case can be rebuilt; the rule version is fixed for each case | PB7 | M | Done | `store.py` (a trigger blocks UPDATE and DELETE); `AdvisoryCase.replay`; `RULE_SET_VERSION` |
| BR-19 | The RM asks the assistant about results and runs N01/N02 what-ifs with their own assumptions, without changing the conclusion | PB6 | S | Done | Events `ask` and `run_scenario`; separate evidence ledger; limits in `params.py` |
| BR-20 | Household businesses without financial statements are still assessed from cash flow and bank statements | PB2 | S | Done | The engine uses the weekly forecast and needs no financial statements; E01b; P09 `dk_hkd` |
| BR-21 | Detect a shortfall at the exact payment time within a week (not only the week-end balance) | PB8 | S | Roadmap | Phase 1 |
| BR-22 | Levels 2 and 3 of the credit file (retrieve statements, e-invoices and CIC data automatically; separate what the bank retrieves from what the customer submits) | PB5 | S | Roadmap | Phase 1 |
| BR-23 | Alert the RM to working-capital needs from account signals, without waiting for the customer to ask | PB1 | C | Roadmap | Phase 2 |
| BR-24 | Connect to real CIC, core banking and e-invoice systems | PB5 | C | Roadmap | The MVP simulates them, as section 6.1 of the brief allows |
| BR-25 | Combine two products into one formal recommendation | PB2 | C | Roadmap | D06 currently states partial coverage plus equity only |
| BR-26 | Appraisal, approval, disbursement and post-disbursement monitoring | — | W | Not planned | Outside the scope of the brief (steps 6–9) |
| BR-27 | Credit appraisal records an opinion on the draft before the RM approves; the customer does not see it | PB7 | S | Done | `record_opinion` (`dong_y` agree, `luu_y` note, `khong_dong_y` disagree); it does not block approval |
| BR-28 | SME owners create their own account and verify it with a code | PB6, PB7 | M | Done | The tax code is used only to find the case; it is not stored or logged. The verification code works once, expires after 10 minutes and is voided after 5 wrong attempts. The sandbox has no SMS or email, so the demo shows the code on screen |
| BR-29 | SME owners consent by data type and can withdraw consent | PB7 | Unranked | Done | `give_consent`: the CIC check and customer data are mandatory; tax returns and e-invoices are optional and only recorded. `withdraw_consent`: the case moves to `da_thu_hoi` (withdrawn), the customer no longer sees the advice, and the log is kept. The RM can still record consent given outside the system and must state the channel |
| BR-30 | SME owners mark documents "already have" or "will submit" with a date and add more later; every submission is kept. No file upload | PB5 | Unranked | Done | `mark_document`; the history of each document is read from the log |
| BR-31 | The SME owner's tasks show a status for each task and overall progress | PB5 | Unranked | Done | Task list (to do, scheduled, being processed, done) and progress bar, built from the log and P09 |
| BR-32 | RM queue: task counts by type, next task, processing deadline | PB6, PB8 | M | Done | Queue ordered by the H01 processing deadline, with urgency (overdue, today, within 7 days, normal) worked out from today's date; the list can be searched, filtered and sorted |
| BR-33 | Dashboard of one case: lifecycle, tasks, conclusion | PB6 | M | Done | Overview tab; intake level from H02 |
| BR-34 | The RM asks the customer for documents and records verification results | PB5 | Unranked | Done | `request_documents`, `record_verification` (a P09 document or the repayment source, `dat` passed or `khong_dat` failed) |
| BR-35 | Verification against the payment deadline: response ETA, usable-funds ETA, update date | PB8 | Unranked | Done | `record_eta` (the RM enters the response ETA of the credit contact); H01 compares it with the payment deadline; the usable-funds ETA comes from P02; when nothing is entered the result is "not determined" |
| BR-36 | Handoff to appraisal: three intake levels, three handoff conditions | PB5, PB6 | Unranked | Done | H02 computes the three conditions and the intake level; `hand_off` exports the information package when all are met and adds no new role or state for appraisal |
| BR-37 | Separate Approve from Send; each advice sent has a version number | PB7 | M | Done | `approve` then `send`; the customer reads only cases in `da_gui`; the version number is the number of sends |
| BR-38 | Review again when material data changes: keep the previous conclusion and rerun the affected rules | PB7 | M | Partial | Each fact the RM records reruns the H rule that reads it, in a separate evidence ledger. Earlier evidence and conclusions stay, and the Overview tab lists before and after. The dataset is read-only, so C to V do not rerun; when source data can change (BR-24), the RM reopens the case |
| BR-39 | The customer states an estimated funding need (amount, purpose, date needed) for the RM's reference | PB5 | C | Done | `state_need`; the purpose comes from a fixed list; no rule reads it, so it changes no figure or conclusion |

## 5. Business rules and parameters

The engine runs its rule groups in a fixed order: C cash flow → E eligibility → P pricing → N actions without a loan → D decision → V VPBank alternative → H deadline follow-up and handoff. Group H runs again whenever the RM records a fact it reads, in a separate evidence ledger, and changes no figure or conclusion from C to V. Each rule run writes exactly one evidence entry (inputs, result, `RULE_SET_VERSION`). The model computes no figure. Changing any parameter requires a new `RULE_SET_VERSION`; a case logged under another version refuses to replay.

### 5.1 Method parameters (`params.py`, version 0.7.0)

These are the team's own method (section 5.3 of the brief), not mandatory conditions. Starting values come from `docs/recommendation-logic.md` (the organisers' reference rules, which are guidance only) unless stated otherwise.

| Parameter | Value | Rule | Reason or source | Type |
|---|---|---|---|---|
| `BUFFER_DAYS` | 14 days of operating costs | C03 | About two weeks of wages and fixed costs, enough for one collection that arrives a week late plus weekly forecast error. Follows `docs/business-context.md` and the reference rules | AS (from guidance) |
| `BUFFER_FLOOR_VND` | 30,000,000 | C03 | Floor for very small businesses, so the safety buffer is not close to zero. Follows the reference rules | AS (from guidance) |
| Rounding of the need | Up to the next VND million | C04 | Actual loan amounts are rounded; avoids differences of a few thousand dong | AS |
| `MIN_DAYS_OF_USE` | 7 days | P02 | One week is the smallest unit of the forecast; interest is not computed for less than a week | AS (from guidance) |
| `CIC_RATE_POSITION` | Group 1: 0.15; 2: 0.55; 3: 0.85; 4–5: 1.00 | P03 | Position within the product's rate range by debt group: a worse group pays close to the ceiling. Rates remain illustrative unless published | AS (from guidance) |
| `YOUNG_BUSINESS_YEARS`, `YOUNG_BUSINESS_POSITION_ADD` | Under 3 years: add 0.10 to the position, maximum 1 | P03 | Young businesses have a shorter history and higher risk | AS (from guidance) |
| `REV_UNSECURED_CAP_VND` | 5,000,000,000 | P01 | Cap for P-VPB-REV when it relies only on CIC group 1 and revenue of at least VND 20 billion, without assets. Sources: VPBank's page on unsecured loans for SMEs states a limit of up to VND 5 billion, and Techcombank BusinessOne Credit Plus offers up to VND 5 billion unsecured, both read by the team on 15/12/2026 (M13, M14). **Differs** from the reference rules (VND 2 billion) | Sourced |
| `WEEK1_MAX_DAYS_TO_CRITICAL` | 4 days | P05 | When the shortfall starts in week 1, at most 4 days remain for the money to arrive | AS (from guidance) |
| Ranking of options (P06) | No weights. Tier 1: on time and full coverage; tier 2: on time; tier 3: late. Within a tier: higher coverage, then lower total cost, then faster disbursement, then more remaining limit | P06 | Advice is useful only if the money arrives before the payment date, and costs are comparable only for the same amount. This replaces the 34/36/16/14 weights of the reference rules, because weights could rank a cheap but late option first | AS (differs from guidance) |
| `MIN_AMOUNT_VND` | 50,000,000 | P07 | A smaller loan does not justify the cost of the paperwork; it is removed from the ranking | AS (from guidance) |
| `TENOR_EXCLUDE_RATIO` | 1.5 times the maximum tenor | P08 | Use beyond 1.5 times the tenor is a structural mismatch; use above the tenor but under 1.5 times only gets the risk flag `vuot_ky_han` | AS (from guidance) |
| `PRODUCT_DOCUMENTS` | Common file (`dk_kd`, `uy_quyen_cic`, `bctc`, `to_khai_thue`, `sao_ke`, `phuong_an_su_dung_von`) plus documents specific to the funding source; an existing limit needs only a drawdown request and proof of purpose | P09 | Follows the credit file components of Circular 39/2016/TT-NHNN (Appendix C, step 5). **Team assumption, awaiting confirmation**: the data package contains only the common documents of each case | AS |
| `FULL_COVERAGE` | 70% of the need | D05 | From 70% coverage, the remainder is small enough for equity or an N action | AS (from guidance) |
| `PARTIAL_COVERAGE` | 45% of the need | D06 | Below 45% the loan does not resolve the shortfall; the conclusion is D07 | AS (from guidance) |
| `STRUCTURAL_BLOCK_WEEKS` | Blocks of 4 weeks | D02 | One month of costs; two adjacent negative blocks are two consecutive months of cash losses | AS |
| `SPIKE_MEDIAN_MULTIPLE` | Weekly outflow above 2 times the 26-week median is cut to the median (for the D02 test only) | D02 | A one-off outflow (seasonal stock) is not a structural loss; the forecast and the need still use the real figures | AS |
| `SUPPLIER_EXTENSION_DAYS` | 30 days | N01 | One ordinary payment term; the data has no supplier terms, so the advice depends on the supplier's agreement | AS |
| `EARLY_PAYMENT_DISCOUNT_ANNUAL` | 6% a year | N02 | Upper end of the 3–6% annual range C2FO gives for early payment discounts (c2fo.com, read by the team on 10/12/2026, M15) | Sourced |
| `SCENARIO_EXTENSION_DAYS` | 1–90 days | What-if N01 | 90 days is the longest common trade credit term; anything longer is a loan from the supplier | AS |
| `SCENARIO_SHARE_PCT` | 10–100% of the document | What-if N01/N02 | The smallest share worth proposing to a partner | AS |
| `SCENARIO_DISCOUNT_ANNUAL_PCT` | 0–36% a year | What-if N02 | Approximately the terms "2/10 net 30" expressed as an annual rate | AS |
| `MAX_DRAFT_ATTEMPTS` | 2 | Workflow | After 2 model drafts fail the O rules, the deterministic template writes the advice; if the template fails, the RM gets the tables | AS |

Two differences from the reference rules should be stated to the judges. (1) The unsecured cap for P-VPB-REV is VND 5 billion, with a source, instead of VND 2 billion. (2) D02 relies on two adjacent negative cash flow blocks and the absence of a proven repayment source, not on comparing gross margin with the operating cost ratio. Gross margin and the cost ratio are still recorded in the D02 evidence as description, and N03 uses them to compute the monthly gap to close.

### 5.2 Mandatory conditions of Appendix A as E rules

Every E rule runs for every product in scope and is recorded, so the screen shows all the conditions that block a product. The rule order reproduces the first reason given in `practice_set`. `test_engine.py` checks 684 rows.

| Appendix A condition | Rule | A product is excluded when |
|---|---|---|
| 1. Outside the advisory scope | E01a | A market case meets a product with `pham_vi = tu_van_vpbank`; a VPBank case meets a product that is not from VPBank |
| 1. Wrong customer type | E01b | A `doanh_nghiep` (company) product meets a household business, or a `ho_kinh_doanh` (household) product meets a company |
| 2. Overdue debt | E02a | `no_qua_han = 1` |
| 2. CIC group | E02b | `nhom_no_cic > cic_toi_da` |
| 3. Time in operation | E03 | Below the minimum number of months or years |
| 4. Revenue | E04 | 12-month revenue is below the floor |
| 5. Industry | E05 | The industry is not in `nganh_ap_dung` |
| 6. E-invoices, main bank | E06a, E06b | P-VPB-OD-HDDT without e-invoices; P-VPB-LIMIT when the main bank is not VPBank |
| 7. Supply chain programme | E07 | The product needs an SCF programme and the case has none |
| 8. Collateral | E08a, E08b, E08c | Hard assets, inventory or agricultural assets are required and not available |
| 9. Funding source | E09a, E09b | There is no source of the right type (unused limit, confirmed receivable, order cost, export documents, marketplace revenue, asset value); an unsecured product while marketplace revenue is pending |
| 10. P-VPB-REV | E10 | There are no hard assets or inventory, and the case does not combine CIC group 1 with revenue of at least VND 20 billion |

### 5.3 Decision rules D and V, and follow-up rules H

In group D, the first matching rule wins. V01, H01, H02 and H03 run after D for every case. Group H has no parameters of its own: its rules read the case data, the results of P02, P05, P09 and D, and the facts the RM records.

| Rule | Conclusion | When |
|---|---|---|
| D01 | `khong_can_von` (no funding needed) | The need is 0 |
| D02 | `khong_nen_vay_thieu_hut_co_cau` (should not borrow, structural shortfall) | Two adjacent 4-week blocks have negative net cash flow (after one-off outflows are cut) and there is no proven repayment source: cash does not return to the safety buffer within 26 weeks and there is no dated invoice, order or harvest |
| D03 | `xu_ly_truoc_khi_vay` (resolve conditions before borrowing) | No product passes every E rule |
| D04 | `khong_nen_vay_khong_nguon_tra_no` (should not borrow, no repayment source) | Options are ranked but none has a repayment source |
| D05 | `tai_tro_thieu_hut` (finance the shortfall) | The best option with a repayment source covers at least 70% |
| D06 | `tai_tro_mot_phan_va_von_chu` (partial financing plus equity) | Coverage is from 45% to under 70%; the rest comes from equity or a smaller plan |
| D07 | `chua_du_nguon_tin_dung` (not enough credit available) | No option covers 45% or more |
| V01 | VPBank alternative | Market case where the chosen option is not from VPBank: the best VPBank option with its cost difference, or the nearest VPBank product with the rule that blocks it and how to resolve it |
| H01 | Verification timing: `khong_ap_dung` (not applicable), `tre_han` (late), `chua_xac_dinh` (not determined), `xac_minh_truoc` (verify first) or `du_phong_song_song` (prepare a fallback in parallel) | Latest response date = critical payment date + days the customer can bridge − disbursement days of the chosen option (the same timing calculation as P05). No chosen option: `khong_ap_dung`. Option late under P05: `tre_han`. No response ETA: `chua_xac_dinh`. ETA on or before that date: verify first; later: verify and prepare a fallback in parallel. The processing deadline in the queue is the latest response date, or the critical payment date when no option is chosen. Since 0.6.0, H01 also records the number of days from the data date to the payment deadline and the critical obligation: the largest open payable due on the critical payment date (the smaller code wins a tie). Without a critical payment date there is no critical obligation |
| H02 | Intake level 2 or 3 | Level 3 when all three conditions hold: D has chosen an option; the P02 repayment source is documented (not recovering cash flow) and the RM has verified it as passed; every P09 document of the option is verified as passed, or is available and has not failed verification. If any condition is missing, level 2. Level 1 is a case without engine results. An option that draws on an existing limit loses the product condition when the RM verifies that the limit is insufficient |
| H03 | Main plan: `phi_tin_dung` (no loan), `khoan_vay` (loan) or `khong_vay` (do not borrow) | N01 or N02 becomes the main plan when the RM records that the partner agrees, the action meets the payment deadline and it covers the full need (DR-08). Otherwise the plan is the loan D chose, or no loan. The D conclusion does not change; the advice follows the main plan and the loan becomes the fallback (O10, O11). Advice written before the partner agreed becomes a redraft task for the RM |

### 5.4 Draft check rules O

Every draft runs all ten rules O01–O08, O10 and O11, and one failure blocks it. O02 recognises products by their `P-…` code; when a sentence uses only the product name, the RM checks it before approving. The assistant's answers run O01, O02, O04, O06, O08 and O09.

| Rule | A draft fails when |
|---|---|
| O01 | It contains a digit outside a placeholder, a placeholder that does not point to a single value in this case's evidence ledger, or `{{ }}` around something that is not an evidence code |
| O02 | Its conclusion or product differs from decision D; it names a product outside the scope; it names an ineligible product without citing the E rule that blocks it; it uses recommending words ("nên vay", "khuyến nghị", "đề xuất": should borrow, recommend, propose) for a product other than the one D chose, or for any product when D does not lend; or it recommends a loan while calling the shortfall structural or citing the two negative blocks of D02 |
| O03 | It recommends a loan without citing the dated repayment source of the chosen option, without naming a risk of the loan, or without saying that the loan needs collateral when the engine sets the flag `can_tsbd` |
| O04 | It says or implies that the loan is approved, will be disbursed or is committed |
| O05 | A market case whose chosen product is not from VPBank does not name the VPBank alternative (and the rule that blocks it, if any) |
| O06 | It reveals a business name, tax code or account number, or mentions another case |
| O07 | It omits an action without a loan that the engine found, or states the excess of costs over income (N03) without mentioning how to raise the margin |
| O08 | It suggests using the loan to repay or roll over existing debt, also when typed without accents |
| O10 | It is not divided into the sections set for the conclusion: one `## <heading>` per line, in the right order, nothing added or removed (`SECTIONS` in `output_check.py`). Loan: Vì sao doanh nghiệp thiếu tiền (why the business is short of cash), Cách vay được khuyến nghị (recommended loan), Chi phí và nguồn trả nợ (cost and repayment source), Việc nên làm (what to do). No funding needed: Dòng tiền của doanh nghiệp (the business's cash flow), Việc nên làm. Should not borrow: Vì sao doanh nghiệp thiếu tiền, Vì sao chưa nên vay (why not to borrow now), Việc nên làm. When the partner has agreed and H03 selects that action as the main plan, the section "Kế hoạch chính" (main plan) follows the first section and "Cách vay được khuyến nghị" becomes "Khoản vay dự phòng" (fallback loan) (`sections()`) |
| O11 | H03 selects an action the partner agreed to as the main plan, and the "Kế hoạch chính" section does not cite the evidence of that action, or cites the evidence of the loan (DR-08, DQ-12) |

### 5.5 Financial model parameters (Appendix B)

The Appendix B defaults are kept: 3 years after go-live, a 12% annual discount rate, 1,760 hours per FTE per year, and adoption of 20% / 50% / 80%. The team changed none of them. Additional inputs and their sources are in the `Assumptions` sheet of `financial-model.xlsx` and in section 8.

## 6. Use cases and user stories

### 6.1 Use case list

| Code | Use case | Actor | Requirement |
|---|---|---|---|
| UC-01 | Record consent and run the engine | RM, Rule engine | BR-01, BR-02, BR-03, BR-29 |
| UC-02 | View the cash position and funding need | RM | BR-02, BR-03 |
| UC-03 | Compare options and actions that need no loan | RM | BR-04 – BR-07, BR-10, BR-11 |
| UC-04 | Receive a conclusion not to borrow | RM, Customer | BR-08, BR-09 |
| UC-05 | Write and check the draft | AI agent, Rule engine | BR-12, BR-13, BR-15 – BR-17 |
| UC-06 | Review, edit, approve, return, close, reopen | RM | BR-14, BR-18 |
| UC-07 | Ask the assistant and run what-ifs | RM, AI agent, Rule engine | BR-19 |
| UC-08 | Customer reads the approved advice | Customer | BR-13, BR-14 |
| UC-09 | Appraisal reads the case and log and records an opinion | Credit appraisal | BR-12, BR-18, BR-27 |
| UC-10 | Review again when material data changes | RM, Rule engine | BR-38 |
| UC-11 | View the queue and open a case | RM | BR-32 |
| UC-12 | View the dashboard of one case | RM, Credit appraisal | BR-33 |
| UC-13 | Request documents and record verification results | RM | BR-34 |
| UC-14 | Verify against the payment deadline (ETA) | RM, Rule engine | BR-35 |
| UC-15 | Hand off to appraisal | RM, Credit appraisal | BR-36 |

The use cases SME owners perform themselves (SU-01 to SU-11) are listed in section 3.5.

### 6.2 User stories and acceptance criteria

**US-01 (UC-01).** As an RM, I want to record consent the customer gives outside the system (on paper, by phone), so that the engine reads data only when permitted and customers without an account can still be advised.

- Given a case in state `moi_tao` (new), when the RM records both mandatory consents (CIC check, customer data) and the channel, the case moves to `da_dong_y` (consent recorded), the engine runs, and the case moves to `da_tinh` (computed). Consent for tax returns and e-invoices is optional and only recorded.
- When either mandatory consent or the channel is missing, the event is refused, no evidence entry exists, and the attempt stays in the log.
- When someone other than an RM records consent on the customer's behalf, the event is refused and logged.

**US-02 (UC-02).** As an RM, I want to see the 26-week balance, the first negative week, the actual deficit and the funding need after the safety buffer, so that I know whether the customer is short of cash, when, by how much and for how long.

- The lowest balance, its week and the first negative week match `practice_t1_cashflow.csv` for every case in the practice set.
- The actual deficit (Appendix A definition) and the safety buffer are shown as two separate figures; need = safety buffer − lowest balance, rounded up to the next VND million.
- Each continuous stretch of negative balance is reported separately, including one that runs to week 26.

**US-03 (UC-03).** As an RM, I want to compare every eligible option with the others and with actions that need no loan, so that I propose the most suitable option and not only a familiar one.

- Each ineligible product shows every E rule that blocks it, with a hint on how to resolve it when one exists.
- Each option shows the amount, coverage, disbursement date, whether it meets the payment date, days in use, interest rate, total cost, repayment source, documents (available, missing, not checkable) and risk flags.
- A market case whose top option is not from VPBank shows the nearest VPBank option (V01).

**US-04 (UC-04), the "do not borrow" case.** As an RM, I want the engine to say clearly when a loan would only cover operating losses, so that I do not advise the customer to borrow even if the bank could lend.

- Given a case with two adjacent 4-week blocks of negative cash flow and no proven repayment source, when the engine runs, the conclusion is D02 `khong_nen_vay_thieu_hut_co_cau` and no product is chosen, even when some products are eligible and cover the full need.
- The draft explains the two negative blocks with the placeholders `first_block_*` and `second_block_*` and states action N03 (the gap to close each month).
- The draft recommends no loan: a sentence such as "Nên vay P-VCB-OD" (should borrow P-VCB-OD) fails O02 although P-VCB-OD is eligible; a negative sentence ("không nên vay …", should not borrow) passes.

**US-05 (UC-05).** As an RM, I want the agent to prepare an explanation that uses only engine figures, so that I save time without checking every figure again.

- Every figure in the draft is a placeholder that points to the evidence ledger; one handwritten digit makes the draft fail O01.
- A draft that implies loan approval fails O04; a missing repayment source fails O03; a missing N action fails O07; a mention of repaying old debt fails O08.
- After two consecutive failed drafts, the template writes the advice; if the template fails, the RM gets the engine's tables.
- Prompts and tool results sent to the model contain no business name, tax code or account number.

**US-06 (UC-06).** As an RM, I want to approve, edit, return or close a case, so that I am responsible for the advice before the customer sees it.

- Only the `rm` role can approve; an RM edit must pass every O rule for drafts and is refused otherwise.
- Returning requires a comment; closing and reopening require a reason.
- After a return or reopening, the redraft receives the comment or reason (with business name, tax code and account number masked) so that the draft follows the RM's request. The engine's conclusion does not change, the redraft must still pass O01–O08, O10 and O11, and the log records that this draft received a comment (`rm_comment: true`).
- When an approved case is reopened, the customer no longer sees the previous advice.

**US-07 (UC-07).** As an RM, I want to ask "what if the supplier extends by 60 days?", so that I can discuss an option cheaper than a loan with the customer.

- The engine reruns N01 or N02 on the same document it selected, with assumptions inside the ranges in `params.py`; outside the range it refuses and gives the reason.
- The result goes to a separate ledger (`EV-<sme_id>-S<n>-N01`); the decision, the draft and the customer screen do not change.
- The answer is shown to the RM only after it passes O01, O02, O04, O06, O08 and O09; the customer never sees it.

**US-08 (UC-08).** As an SME owner, I want to read the approved advice with the list of missing documents, so that I know what to do next.

- Customers see only their own case, and only when it is in state `da_gui` (sent): the RM has approved the content and then sent it. The advice shows a version number.
- The screen carries a notice: this is advice, not a credit decision.

**US-09 (UC-09).** As a credit appraisal officer, I want to read the evidence ledger and log and record an opinion on the draft, so that I see the data and calculation behind each figure and can alert the RM before approval.

- The `tham_dinh` role has one event, `record_opinion`, when the case is in `cho_duyet` (awaiting approval); the opinion does not block approval and the customer does not see it.
- Each evidence entry records its inputs (data columns, parameters) and result.

**US-10 (UC-10).** As an RM, I want the follow-up conclusions to be recomputed as soon as I record a new fact, with the earlier conclusions kept, so that I know what the fact changed.

- Recording a response ETA reruns H01; recording a verification result reruns H02; recording a partner's reply reruns H03. Each rerun has its own evidence ledger (`EV-<sme_id>-F<n>-H01`, `-H02`, `-H03`); earlier evidence is not overwritten.
- The Overview tab lists each review with the conclusion before and after.
- The figures and conclusions of C to V and the advice already sent do not change.

**US-11 (UC-11).** As an RM, I want a queue of open cases ordered by processing deadline, so that I handle the most urgent case first.

- Each case shows its next task (draft, approve, send, verify, enter ETA, hand off, review again) and the processing deadline from H01. Cases without a deadline come last.
- The top of the queue counts tasks by type.
- Cases whose log was written under another rule set and cannot be rebuilt are counted separately and do not break the queue.

**US-12 (UC-12).** As an RM, I want an overview page for each case, so that I know where the case stands without reading the log.

- The page shows the D conclusion, the H02 intake level, the H01 processing deadline, the tasks, the lifecycle by state and the reviews; each figure has an evidence code that can be opened.
- Every figure and conclusion on the page comes from the engine; the interface computes nothing.

**US-13 (UC-13).** As an RM, I want to ask the customer for documents and record verification results, so that the file is complete before the handoff to appraisal.

- The RM selects documents from the P09 list; each requested document becomes a task on the customer screen.
- The RM records `dat` (passed) or `khong_dat` (failed) for a document or for the repayment source; `khong_dat` requires a note saying what is wrong. Free-text notes are masked for business name, tax code and account number before they reach the log (O06).
- Every request, every customer mark and every verification result is an event in the log.

**US-14 (UC-14).** As an RM, I want to know the date by which the credit contact must reply for the money to arrive before the payment date, so that I can decide whether to verify first or prepare a fallback in parallel.

- When nobody has entered a response ETA, H01 records `chua_xac_dinh` (not determined) and the queue shows the task "enter ETA".
- The RM enters the response ETA and the next update date; H01 compares the ETA with the latest response date and records `xac_minh_truoc` (verify first) or `du_phong_song_song` (prepare a fallback in parallel). An option that is already late under P05 is recorded as `tre_han` (late) whatever the ETA is.
- The usable-funds ETA is read from the P02 disbursement date. The next update date appears on the customer screen.

**US-15 (UC-15).** As an RM, I want to hand a case to appraisal only when three conditions are met, so that appraisal does not receive incomplete files.

- The handoff button is available only when the case is in `da_gui` and the latest H02 run gives level 3; the API refuses in every other case.
- The handoff package contains the rule set version, who handed off and when, the intake level, the conclusion, the chosen option, the funding need, the ETA (H01), the three conditions (H02), the documents and verification results, and the evidence codes. It contains no business name, tax code or account number.
- One H02 run can be handed off once. If a verification result recorded after the handoff breaks a condition, the queue shows the task "review again".

**SU-09, SU-02: create an account and consent to data use.** As an SME owner, I want to create an account for my business and choose which data the bank may use, so that I can start receiving advice without waiting for an RM.

- The SME owner enters the tax code; the system finds the business's case and issues a verification code. The tax code is not stored, logged or sent to the model. If no case matches the tax code, no account is created and the customer is told to contact an RM.
- The verification code works once, expires after 10 minutes and is voided after 5 wrong attempts. Signing in again for the same case reuses the existing account and creates no duplicate.
- Consent is chosen by data type: the CIC check and customer data are mandatory; tax returns and e-invoices are optional and only recorded. Each consent or withdrawal is logged with its time.
- Without consent the case stays in `moi_tao` and the engine does not run. On withdrawal the case moves to `da_thu_hoi`, the customer no longer sees the advice, and the log is kept. If the customer consents again, the engine runs again, and facts recorded in the previous round (partner replies, verification results, ETA, documents) expire and must be recorded again.
- The screen states that this is not a loan application.

**SU-10, SU-11: submit and complete the file.** As an SME owner, I want to know which documents are needed and say which I have and which I will submit later, so that the RM can start before I have gathered everything.

- The document list follows the chosen option (P09); it is not one common list.
- Each document has a status: available at the bank, already have, will submit (with a date), waiting for RM verification, verified. Marks can be sent to the RM even when documents are missing.
- The MVP accepts no uploaded files (decision of 19/12/2026); the customer gives documents to the RM through existing channels.
- Each mark is written to the append-only log and does not overwrite the previous one; the customer can view the history of each document.
- While a document is missing or has failed verification, H02 stays at level 2.

**SU-03, SU-06, SU-07: read the advice and follow tasks.** As an SME owner, I want to read the advice the RM has sent and know which tasks are waiting for me, so that I understand why the business is short of cash and what to do first.

- Only advice the RM has sent is shown, with its version number. Drafts, O check results, appraisal opinions and internal tables are not shown.
- Costs are labelled as illustrative; the advice carries a fixed notice and does not imply loan approval (O04).
- When borrowing is paused (D02), the advice gives the reason and the operating measures to take first, and does not imply a rejection.
- Tasks are grouped by status: the customer's own tasks, scheduled, being processed by the bank, done; there is a progress bar and the next update date. When the ETA is unknown, the screen says "not determined".

### 6.3 Four demo situations

The figures below come from `evaluate_case` and were checked on 22/12/2026 with rule set 0.7.0; they match the test `test_demo_cases_match_expected_results`. Amounts are in VND. These are results on simulated data.

| | SME0009 | SME1091 | SME0007 | SME0071 |
|---|---|---|---|---|
| Situation in the brief | Short of cash, several options | Advice within VPBank products | Should not borrow | Chosen by the team: an action without a loan covers the need |
| Scope, type, industry | Market; company; consumer goods distribution | VPBank only; company; mechanical manufacturing | Market; company; logistics | Market; company; mechanical manufacturing |
| CIC, assets | Group 1; inventory | Group 2; none | Group 1; real estate | Group 1; real estate |
| Need (cause) | Buys stock before orders | Large receivable not yet collected | Gross margin 15.24% < operating costs 25.14% of revenue | Supplier invoice due before cash comes in |
| Actual deficit / lowest week | 4,959,512,000 / week 4 | 3,157,704,000 / week 4 | 3,076,525,000 / week 26 | 1,433,614,000 / week 4 |
| Safety buffer / need | 345,848,000 / 5,306,000,000 | 877,044,000 / 4,035,000,000 | 271,922,000 / 3,349,000,000 | 285,256,000 / 1,719,000,000 |
| Recovery week | 21 | 11 | Does not recover | 7 |
| Decision rule | D05 `tai_tro_thieu_hut` | D05 `tai_tro_thieu_hut` | **D02 `khong_nen_vay_thieu_hut_co_cau`** | D05 `tai_tro_thieu_hut` |
| Product, cost | P-MB-WC, 5,306,000,000, cost 247,268,322 | P-VPB-FACT, 4,035,000,000, 66 days, cost 116,097,452 | None | P-VCB-OD, 1,719,000,000, 41 days, cost 27,518,129 |
| Repayment source | Cash flow recovers in week 21 (28/04/2027) | Confirmed invoice of 5,519,000,000, due 11/02/2027 | None | Cash flow recovers in week 7 (20/01/2027) |
| VPBank alternative (V01) | P-VPB-REV, costs 38,499,755 more | Not applicable (already VPBank) | Not applicable | P-VPB-REV, costs 11,524,364 more |
| Actions without a loan | N01: need falls to 4,806,000,000 | N02 early collection, cost 50,805,041, need falls to 0; N01: need falls to 3,498,000,000 | N03: close an excess of costs over income of 229,490,000 a month | N01: need falls to 0 |

**UC-D1, SME0009.** Acceptance criteria: five eligible products are compared; `tu_van_vpbank` products are excluded at E01a; P-MB-WC ranks first because it is the cheapest option that is on time and covers the full need; P-VPB-REV appears as the VPBank alternative with its cost difference; N01 is shown but does not replace the loan because the remaining need is still large.

**UC-D2, SME1091.** Acceptance criteria: only VPBank products appear; P-VPB-FACT covers the full need based on a confirmed invoice (the repayment source has a document number and a date); other VPBank products cover only part (P-VPB-OD-HDDT and P-VPB-GROW 500,000,000 each, P-VPB-LIMIT 134,259,000); the draft must state both N02 and N01 (O07) so that the RM discusses the cheaper option first, because N actions depend on the partner's agreement.

**UC-D3, SME0007, the "do not borrow" case.** Acceptance criteria: the conclusion is D02 although six products are eligible and P-VCB-OD covers the full need; the D02 evidence states two negative blocks (weeks 1–4: −108,768,000 after the week 4 one-off outflow is cut to the median; weeks 5–8: −40,567,000) and no repayment source; the draft advises closing the gap of 229,490,000 a month by cutting costs or raising the margin (N03) and does not advise a loan.

**UC-D4, SME0071.** Acceptance criteria: N01 (asking the supplier to extend the invoice due 21/12/2026 by 30 days) brings the need to 0, and the draft must state it; the engine still prepares the cheapest secured overdraft that is on time, in case the supplier does not agree; P-EXIST is excluded because it is below the minimum amount (P07); supply chain products are blocked at E07; the documents for the secured overdraft include a collateral file.

## 7. MVP scope, exclusions, assumptions and risks

### 7.1 In MVP scope

- Steps 2–5 of Appendix C, one case at a time: analysis, forecast (using the dataset's 26-week forecast), assessment, advice.
- Both advisory scopes (market, VPBank only) and household businesses.
- Rule engine C/E/P/N/D/V/H with an evidence ledger; O rules; drafting agent; fallback template; Q&A assistant and what-if for the RM.
- A workflow with consent and withdrawal, RM approval then sending, documents and verification, ETA, handoff to appraisal, an append-only audit log, and cases rebuilt from the log.
- Interfaces for the RM (queue, case overview), the SME owner (account, consent, tasks) and appraisal. RMs and appraisal officers use a demo sign-in without a password; SME owners sign in with a tax code and a verification code.

### 7.2 Exclusions

| Exclusion | Reason | Plan |
|---|---|---|
| Shortfall at the exact payment time within a week | The engine uses week-end balances, as Appendix A defines | Phase 1 (BR-21) |
| Levels 2 and 3 of the credit file | The MVP only marks documents as available or missing from `credit_file_items` | Phase 1 (BR-22) |
| Real CIC, core banking and e-invoices | The brief allows simulation (section 6.1) | Deployment phase (BR-24) |
| Real interest rates and fees | Rates are illustrative, except those with `co_so_lai_suat = cong_khai` (published); P10 sets the flag `lai_suat_minh_hoa` | Use the bank's internal fee schedule at deployment |
| Confirmed document table by product (P09) | Team assumption based on Circular 39/2016, awaiting confirmation | Ask through the Q&A channel and confirm with the product division |
| Forecasting cash flow from bank statements | The MVP uses the dataset's forecast | Phase 2 |
| Appraisal, approval, disbursement, monitoring | Outside the brief; the MVP only exports the handoff package | Not planned |
| Customer file upload | Storage, size limits and masking must be settled first, because files contain business names and tax codes. Decision of 19/12/2026: customers only mark "already have" or "will submit" | After the MVP |
| Verification codes by SMS or email | The sandbox has no sending channel; the demo shows the code on screen | Deployment phase |
| Rerunning C to V when source data changes | The dataset is read-only; the MVP reruns only H01, H02 and H03 when the RM records a fact | Together with real data connections (BR-24) |
| Real staff sign-in, several API processes | Demo | Deployment phase |

### 7.3 Assumptions

| Code | Assumption |
|---|---|
| A1 | The dataset's 26-week forecast is a reliable input for cash flow; at deployment it must be compared with the limit method based on the working-capital cycle (Appendix C) |
| A2 | Consent to the CIC check and data use is an event in the workflow (given by the customer, or recorded by the RM with the channel); in the sandbox this consent is treated as a sufficient legal basis (section 6.4 of the brief) |
| A3 | N actions depend on the partner's agreement; the engine does not treat them as certain and still decides on the forecast as it stands |
| A4 | The P09 document table by funding source is a team assumption |
| A5 | Parameters in section 5.1 without a source are the team's method and have not been calibrated on real data |
| A6 | Financial model: 8 RM hours per case today, savings of 2/3/4 hours, and all CapEx and OpEx are assumptions (see section 9 of `market-sources.md`) |
| A7 | The 20.5% share of SMEs with a loan (FiinGroup) is used as a proxy for the share of VPBank SME customers who need working-capital advice each year |
| A8 | The response ETA is given by the credit contact and entered by the RM; the dataset does not contain it |

### 7.4 Risks

| Risk | Level | Mitigation |
|---|---|---|
| The model writes a wrong or invented figure | High | The model writes no figures; O01 blocks every digit outside a placeholder |
| Wording that implies loan approval | High | O04; notice on the customer screen; RM approval |
| Customer data is leaked or read across cases | High | Masking before data reaches the model; O06; one `sme_id` per query; the log contains no names |
| Advice to borrow to cover losses | High | D02, D04; O03 requires a repayment source; O08 |
| Ranking favours VPBank | Medium | The same P rules apply to every product; V01 appears only when VPBank does not rank first, with the cost difference |
| Uncalibrated parameters give wrong conclusions on real data | Medium | A pilot in which RMs cross-check results; every parameter is versioned; a change requires a new `RULE_SET_VERSION` |
| P09 documents differ from real product rules | Medium | Stated as an assumption; documents that cannot be checked are shown as "not checked", not as "available" |
| Data remains visible after the customer withdraws consent | High | `withdraw_consent` removes the results, draft and approved advice from the case; the customer and the RM see only the log |
| A case is handed off before it is ready | Medium | `hand_off` is accepted only when the latest H02 run gives level 3; a failed verification after the handoff creates a "review again" task |
| The model is unreachable or keeps failing the checks | Low | Unreachable: the case keeps the engine results in `da_tinh` and the RM asks for a redraft. Two consecutive drafts fail the O rules: deterministic template, then engine tables |
| RMs rely too much on the tool | Medium | The draft is placed beside the tables and evidence; the RM is responsible; the output is not an appraisal conclusion |
| RM hours saved are lower than assumed | Medium | The Low scenario gives an NPV of −VND 530 million; actual hours are measured from the start of the pilot |

## 8. Success metrics and expected benefits

### 8.1 Success metrics

| Metric | Target | Current result (MVP) | How it is measured |
|---|---|---|---|
| Share of first drafts that pass all ten O rules | ≥ 90% | **12/12** on the four demo cases on 22/12/2026, model `or-deepseek-v4.1-flash-1214`; none needed self-correction (`prompt-engineering.md`, section 2.3) | Run `write_draft` then `check_draft`, 3 times per case; in operation, read `check_passed` in the log |
| Match with the practice set on Appendix A conditions | 100% | 684/684 rows of `practice_t1_eligibility.csv` | `test_engine.py` |
| Match with reference balances (lowest, its week, first negative week) | 100% | Matches `practice_t1_cashflow.csv` | `test_engine.py` |
| Figures in the advice that can be traced to evidence | 100% | 100% (O01 blocks any other figure) | O01; traceability test |
| Advice that reaches the customer without RM approval | 0 | 0 (the customer reads only cases in `da_gui`, after the RM's `approve` and `send`) | Workflow and API tests |
| Wording that implies approval; data leaks | 0 | 0 in tests | O04, O06; API tests on prompts and log |
| Automated tests | All pass | 249 pass on the submitted code: 188 engine, 61 API | `bun run test` |
| RM hours per case (pilot) | Reduce by ≥ 3 hours (37.5%) | Not measured | Time RMs before and after on real cases |
| Share of drafts the RM approves without edits (pilot) | ≥ 70% [AS] | Not measured | Field `edited_by_rm` of the `approve` event |
| Share of advice that states an action without a loan when the engine finds one | 100% | 100% (O07) | O07 |

### 8.2 Expected benefits

**For the bank** (financial model, in VND million; details in `financial-model.xlsx` and `financial-model.md`):

| | Low | Base | High |
|---|---:|---:|---:|
| CapEx, year 0 | 6,200 | 4,960 | 4,464 |
| OpEx, years 1–3 | 4,025 – 4,250 | 3,242 – 3,488 | 2,934 – 3,204 |
| RM hours saved over 3 years | 90,000 | 184,500 | 300,000 |
| FTE equivalent in year 3 | 27.3 | 55.9 | 90.9 |
| **NPV (12%, 3 years)** | **−530** | **18,933** | **40,146** |
| **ROI (NPV / PV of costs)** | **−3.3%** | **145.4%** | **339.9%** |

Main inputs: 200,000 VPBank SME customers **[ME M8]**; share needing advice 15% / 20.5% / 25% (Base from **[ME M1]**, Low and High **[AS]**); adoption 20/50/80% (Appendix B); savings of 2 / 3 / 4 hours per case **[AS]**, compared with DBS's target of at least 30% **[ME M12]**; hourly cost of VND 0.2266 million from an average income of VND 33.23 million a month **[ME M8]** and 1,760 hours per FTE. Additional interest or fee income is not counted because the team has no dated source.

Qualitative benefits for the bank: proposals are consistent and can be explained to appraisal; fewer files go back and forth because the document list follows the option; less risk of lending to cover losses (D02, D04); the approach follows the State Bank's direction towards assessment based on cash flow **[ME M6]** and VPBank's direction on AI **[ME M8]**.

**For SME customers**: they learn early whether they will be short of cash, by how much and when; they see the real cost and the repayment source; they are told about an option cheaper than a loan when one exists (N01, N02); they are advised not to borrow when a loan would only cover losses. The model does not convert these benefits into money.

## 9. Next steps

1. Confirm the document table by funding source (P09, assumption A4) with the bank's product division before the pilot.
2. Measure real RM hours per case, before and after using Finpal, to replace assumption A6 (8 hours per case, 3 hours saved in the Base scenario). This figure decides the NPV, so it should be measured first.
3. Calibrate the parameters based on M13–M15 (unsecured limit, early payment discount) against the bank's product schedule.

## Appendix: market sources used in the BRD

Full details (exact figures, reading dates) are in `market-sources.md`. Titles of Vietnamese sources are translated.

| Code | Source | Date |
|---|---|---|
| M1 | FiinGroup, SMEs in Vietnam: Business Maturity & Access to Credit (Issue #03) | 08/2026 |
| M2 | Báo Đầu tư (Investment Newspaper), citing the Ministry of Planning and Investment | 27/02/2025 |
| M3 | State Management Review, Financial support needs of Vietnamese SMEs | 25/02/2025 |
| M4 | VTV, SMEs, the "backbone" of the private economy | 16/09/2025 |
| M5 | VnEconomy, Difficulties in closing the USD 24 billion finance gap (IFC and FiinGroup data) | 24/07/2024 |
| M6 | Thời báo Ngân hàng (Banking Times), SME credit outstanding exceeds VND 4.1 million billion | 18/09/2026 |
| M7 | World Bank, Enterprise Surveys, Viet Nam 2023 Country Profile | 2023 |
| M8 | VPBank, Annual Report 2025 | 05/05/2026 |
| M9 | VPBank, press release on a 1.5% cut in lending rates | 21/10/2026 |
| M10 | VPBank, invoice-based overdraft on Hilo | No end date given |
| M11 | VPBank, VND 10,000 billion preferential credit package for SMEs | 17/08/2026–31/12/2026 |
| M12 | DBS newsroom, agentic AI for credit memos | 19/08/2026 |
| M13–M15 | VPBank unsecured SME loans; Techcombank BusinessOne; C2FO (used in `params.py`) | Read by the team 10–15/12/2026, read again 22/12/2026 |
