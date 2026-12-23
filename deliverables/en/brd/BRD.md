# Business Requirements Document (BRD): Finpal, a working-capital advisory assistant for RMs

| Item | Content |
|---|---|
| Project | Finpal, AI Working Capital Financing Agent (Round 2, Topic 1) |
| Version | 1.3, English edition, 23/12/2026 |
| Rule set described | `RULE_SET_VERSION = 0.7.0` |
| Companion documents | Business flow, market sources, financial model, wireframes, sequence diagrams, API specification and Prompt Engineering Document. `SOURCE_OF_TRUTH.md` in the repository issues every requirement, use case and rule code cited here |
| Data labels | **[ME]** market evidence with a source and date, listed in Appendix 1; **[AS]** an assumption made by the team. Results on the four demo cases come from the organisers' simulated dataset and are not market evidence |

In this document, **RM** is the bank's relationship manager, **CIC** is Vietnam's Credit Information Center, and **ETA** is an expected date. The brief is the Round 2 case document; Appendix A, B and C always refer to its appendices, while Appendix 1 and 2 belong to this document. Cases are named by code only, and no business name, tax code or account number appears.

## 1. Market context, target segment and problem

### 1.1 Market context

Nearly 98% of the 940,078 businesses operating in Vietnam at the end of 2024 were SMEs **[ME M2]**. They employ 38.6% of the labour force **[ME M1]**, yet only 20.5% of them have a loan, compared with 61.4% of large businesses **[ME M1]**. IFC estimates that 32.18% of credit demand from micro, small and medium-sized enterprises is met, which leaves a gap of nearly USD 24 billion **[ME M5]**. Access to finance is the second-largest obstacle that Vietnamese businesses report (21%), and the largest for medium-sized ones (31%). Many fill part of the gap themselves: 32.8% use supplier or customer credit to finance working capital **[ME M7]**.

The market is already large. SME loans outstanding exceeded VND 4.1 quadrillion at the end of August 2026, about 20% of all credit in the economy **[ME M6]**. Lenders are also being asked to look at these businesses differently. The State Bank of Vietnam wants SME credit assessment to rely more on business plans, cash flow and value chains, and less on collateral **[ME M6]**. VPBank, which serves about 200,000 SMEs, grew its SME lending by 38% in 2025. It names flexible working capital as a main growth driver and plans to use transaction data and AI to anticipate customer needs **[ME M8]**. Its 2026 programmes also cut interest rates on working-capital loans **[ME M9, M11]**.

The work of advising those customers still falls on the RM. DBS reports that credit memos and related tasks take up to 40% of an RM's time, and aims to cut this by at least 30% with AI drafts that people review **[ME M12]**. Those figures describe large and mid-sized corporate customers in Singapore. The team found no equivalent for Vietnamese SMEs, so the RM hours used in the financial model are assumptions **[AS]**.

### 1.2 Target segment

**The primary user is the SME relationship manager at VPBank**, when advising SMEs and household businesses that hold accounts at the bank on working capital for less than 12 months. **The end beneficiary is the business owner**, who reads the advice once the RM has approved and sent it.

The team chose the RM for three reasons. First, the RM carries out most of today's journey by hand, from looking up data to writing the proposal, so one tool for RMs reaches every customer they serve. Second, the bank already holds the statements, invoices and repayment schedules that the analysis needs, and can use them with the customer's consent. Third, a person who knows the customer remains responsible for the advice.

The brief asks for two scopes: neutral advice across the market (1,000 cases) and advice limited to VPBank products (350 cases, including 50 household businesses). Finpal handles both with the same process. Large corporations, long-term loans for fixed assets and general financial management are outside the segment.

### 1.3 Problem statement

A business can be profitable on its contracts and still be short of cash in the week it must pay suppliers or wages. Owners rarely have a cash flow forecast, so they notice the gap late, struggle to compare ways of closing it, and do not know whether borrowing is the right answer.

The RM who helps them estimates the need, checks product conditions, compares costs and lists documents by hand. Under that pressure, the RM tends to propose a familiar secured loan, even when another product or no loan at all would serve the customer better.

The requirements in section 4 trace back to eight specific problems:

| Code | Problem | Source in the brief |
|---|---|---|
| PB1 | The cash gap is noticed late, and its size and timing are estimated by hand | Appendix C, steps 1–2 |
| PB2 | Options are scattered and hard to compare on conditions, cost, speed and risk | Appendix C, step 3 |
| PB3 | Proposals lean towards secured loans; a better-suited product or a way to avoid borrowing may not be mentioned | Appendix C, step 4 |
| PB4 | A loan may finance continuing losses, or have no specific repayment source | Sections 6.2 and 7 |
| PB5 | Files go back and forth because document requirements differ by product | Appendix C, step 5 |
| PB6 | Each advisory case takes an RM many hours | Section 1; DBS **[ME M12]** |
| PB7 | AI may invent figures, imply that a loan is approved, leak data, or leave nobody accountable | Section 6.4 and Part C |
| PB8 | Money arrives after the date it was needed | Appendix C, step 7 |

## 2. Stakeholders and needs

| Stakeholder | What they need | How Finpal responds |
|---|---|---|
| SME relationship manager | To know quickly whether a customer is short of cash, by how much and when; to compare options fairly; to start from a sound draft; to explain every figure; to see which case comes first | A calculated analysis with evidence behind each figure, a comparison of every eligible option, a checked draft to edit and approve, an assistant for questions, and a work queue ordered by deadline |
| Business owner or accountant | To know whether to borrow, what it really costs, how it will be repaid and which documents are missing; not to be pushed into a loan | Their own account, where they control consent, follow their tasks and documents, and read the advice the RM has sent |
| Household business | To be assessed fairly without financial statements, and to see only products it can use | An assessment based on bank statements and cash flow, with company-only products removed |
| Credit appraisal officer | To see the data, calculations and reasoning; to receive a file only when it is ready | Read access to the evidence and the case log, a place to record an opinion before approval, and a handoff package once three conditions are met |
| SME division management | Higher RM productivity, consistent proposals and evidence that the investment pays back | Success metrics and a financial model (section 8) |
| Risk, compliance and legal | No commitment to lend, protection of customer data, and a trail that can be audited | Consent before any data is read, masking before data reaches the AI model, wording checks, and a log that cannot be edited |

## 3. As-Is and To-Be processes

### 3.1 As-Is

The current process follows Appendix C of the brief. It uses no AI and no rule engine. Red text marks the pain points.

![As-Is diagram](business-flow-as-is-wide.png)

### 3.2 To-Be

Finpal covers steps 2 to 5 of Appendix C: analysis, forecast, assessment and advice. AI works in the purple boxes, people decide in the orange boxes, and the rule engine calculates in the blue boxes. Grey boxes are outside the MVP. The first part runs from the trigger to a checked draft, and the second from the RM's review to the handoff.

![To-Be diagram, part 1](business-flow-to-be-1.png)

![To-Be diagram, part 2](business-flow-to-be-2.png)

### 3.3 Main changes from As-Is to To-Be

| Step in the brief | Today | With Finpal |
|---|---|---|
| 1. Trigger | The customer notices the gap, usually late | The RM opens the case and sees the first week in which cash runs out. Automatic alerts are planned for a later phase |
| 2. Estimate the need | By hand | The engine reads the 26-week forecast and reports the actual deficit, the safety buffer, the funding need and the week cash recovers |
| 3. Look for options | Scattered | Every product in scope is checked against the brief's conditions, then compared on amount, cost, timing, documents and risk, alongside ways to avoid borrowing |
| 4. Proposal | A familiar product, often secured | The engine reaches a conclusion, which may be not to borrow. AI writes the explanation, automatic rules check it, and the RM approves it |
| 5. Application file | Several rounds | The document list follows the chosen option. The customer marks what is ready or gives a date, and the RM verifies it |
| Handoff to appraisal | The RM tracks deadlines alone | Finpal shows the latest date the credit team can reply for money to arrive on time, and allows a handoff only when three conditions are met |
| 6–9. Appraisal to review | By hand | Outside the MVP |

### 3.4 The RM's workspace

The RM works in two places. The case list shows every open case with its next task, deadline and urgency. Opening a case leads to its own workspace, which has an overview, the analysis, the advice, the documents, and the follow-up and handoff. Follow-up is kept apart from the analysis because it concerns what happens after a conclusion has been reached.

The two screens below come from the running product and show the step where the RM decides. Finpal works in Vietnamese and English, and these screens use the English interface. Product names stay in Vietnamese, as in the organisers' catalogue.

![Draft for SME0009](screen-loan-draft.png)

**SME0009, a loan is recommended.** The draft explains why cash runs short, which loan fits, what it costs, what repays it, and what the supplier could do instead. Each blue figure opens the evidence behind it. On the right are the buttons to approve, edit or return the draft, above the result of the ten checks.

![Draft for SME0007](screen-no-loan-draft.png)

**SME0007, borrowing is not advised.** The middle section now explains why a loan would prolong the shortfall. The last one turns to the VND 229,490,000 by which monthly spending exceeds gross profit, and to the largest regular expense to review.

### 3.5 The business owner's journey

Owners can work through the RM, in person or by phone, or use their own account. The account covers the journey below, and each step links to the RM use case it depends on (section 6.1). Codes keep the order in which they were issued, so they do not run in sequence.

| Code | Step for the business owner | RM use case | In the MVP |
|---|---|---|---|
| SU-01 | Notice an upcoming payment and contact the RM | UC-01 | Takes place outside the system |
| SU-09 | Create an account | UC-01 | Yes, with a tax code and a one-time code |
| SU-02 | Provide information and consent to data use | UC-01 | Yes, by type of data; consent can be withdrawn |
| SU-10 | Submit the first documents | UC-13 | Yes, by marking them; no file upload |
| SU-03 | Read the advice the RM has sent | UC-02, UC-05, UC-06 | Yes |
| SU-04 | Ask a supplier or buyer to agree to new terms | UC-03, UC-07 | Outside the system; the advice suggests it |
| SU-05 | Add documents for the repayment source | UC-13 | Yes; the RM verifies them |
| SU-11 | Complete the file when documents are missing | UC-13 | Yes, by marking them; no file upload |
| SU-06 | Follow open tasks and the next update date | UC-13, UC-14 | Yes |
| SU-07 | Receive advice not to borrow, or to wait | UC-04, UC-06 | Yes |
| SU-08 | Move to the bank's credit appraisal | UC-15 | Partly: the RM hands the file over |

The owner sees only the advice the RM has sent, together with a notice that it is not a credit decision. Drafts, check results, appraisal opinions and internal tables stay with the bank's staff.

### 3.6 Who may do what

Apart from consent, the workflow accepts each of these actions from one role only. An action from the wrong role, or at the wrong stage, is refused and still written to the log.

| Action | Who | Condition |
|---|---|---|
| Give consent | Business owner, or the RM on the owner's behalf | The RM must state whether consent came on paper or by phone |
| Withdraw consent | Business owner | At any time; the case stops |
| Record an opinion | Credit appraisal | The draft is awaiting approval |
| Approve, return or close | RM | The draft has passed every check |
| Send to the customer | RM | The advice has been approved, as a separate step |
| Mark documents as ready | Business owner | The case is open |
| Request and verify documents, record a reply date or a partner's answer | RM | The case is open |
| Hand off to appraisal | RM | The advice has been sent and the three conditions are met |

## 4. Business requirements, priority and status

Priorities follow MoSCoW: **M** must have, **S** should have, **C** could have, **W** will not have this time. **Unranked** marks a requirement that was built before the team settled its priority. **Done** means that working code and tests exist. Rule codes such as C02 are explained in section 5.

| Code | Requirement | Problem | Priority, status | How the MVP meets it |
|---|---|---|---|---|
| BR-01 | Record the customer's consent to the CIC check and data use before reading any data | PB7 | M, Done | The engine cannot run until both consents are on record |
| BR-02 | Show the financial position: inflows, outflows, 26-week balance, receivables, payables, unused limits and causes of liquidity risk | PB1 | M, Done | C01, C02 and the cash flow screen |
| BR-03 | Estimate whether there is a shortfall, when, how much and for how long, keeping the actual deficit apart from the safety buffer | PB1 | M, Done | C02 to C04; results match the organisers' practice set |
| BR-04 | Apply the ten mandatory conditions of Appendix A to every product in scope and show each condition that blocks a product | PB2 | M, Done | E01a to E10; all 684 practice results match |
| BR-05 | Respect the advisory scope, market-wide or VPBank only | PB2 | M, Done | E01a filters products; O02 blocks a draft that names a product code outside the scope |
| BR-06 | Compare options on amount, total cost, disbursement date, time in use, tenor, collateral, documents and risks | PB2, PB8 | M, Done | P01 to P10 and the comparison table |
| BR-07 | Present actions that need no loan and do not let a loan hide a cheaper way | PB3 | M, Done | N01 to N03; O07 blocks a draft that leaves one out |
| BR-08 | Conclude whether the customer should borrow and, if not, explain why and what to do instead | PB4 | M, Done | D01 to D04; demonstrated by SME0007 |
| BR-09 | Name a dated repayment source for any recommended loan | PB4 | M, Done | P02, D04 and O03 |
| BR-10 | For market cases led by another bank's product, show the best VPBank alternative or the condition that blocks it | PB2 | M, Done | V01 and O05 |
| BR-11 | List the documents each option needs and show which are available, missing or not checkable | PB5 | S, Partial | P09; the list by funding source awaits confirmation |
| BR-12 | Trace every figure in the advice to data or a calculation | PB7 | M, Done | Evidence ledger and O01 |
| BR-13 | Never say or imply that a loan is approved; never disburse, transact or sign | PB7 | M, Done | O04 and the notice on the customer's screen |
| BR-14 | Let the customer see nothing until the RM approves; let the RM edit, return, close and reopen | PB7 | M, Done | Only the RM can approve and send; an edited draft is checked again, and a comment or reason reaches the next draft |
| BR-15 | Keep personal data out of prompts, logs and traces, and never read across customers | PB7 | M, Done | Masking before the model is called, one case per query, and O06 |
| BR-16 | Never suggest a loan to repay or roll over existing debt | PB4 | M, Done | O08 |
| BR-17 | Explain the result in plain language, and keep a safe output when the model fails | PB6, PB7 | M, Done | Drafting agent, then a fixed template, then the engine's tables |
| BR-18 | Keep an audit log that can only be added to and from which a case can be rebuilt | PB7 | M, Done | Edits and deletions are blocked in the database; a case logged under another rule set version is not silently recalculated |
| BR-19 | Let the RM question the results and test "what if" assumptions without changing the conclusion | PB6 | S, Done | RM assistant and scenarios on N01 and N02 |
| BR-20 | Assess household businesses that have no financial statements | PB2 | S, Done | The analysis relies on the weekly forecast |
| BR-21 | Detect a shortfall on the exact payment day within a week | PB8 | S, Roadmap | Phase 1 |
| BR-22 | Retrieve statements, invoices and CIC data automatically (levels 2 and 3 of the credit file) | PB5 | S, Roadmap | Phase 1 |
| BR-23 | Alert the RM to a need before the customer asks | PB1 | C, Roadmap | Phase 2 |
| BR-24 | Connect to real CIC, core banking and e-invoice systems | PB5 | C, Roadmap | Simulated in the MVP, as the brief allows |
| BR-25 | Combine two products in one recommendation | PB2 | C, Roadmap | D06 currently proposes one product plus equity |
| BR-26 | Appraise, approve, disburse and monitor loans | — | W, Not planned | Outside the brief |
| BR-27 | Let credit appraisal comment on a draft before the RM approves | PB7 | S, Done | The opinion is visible to staff and does not block approval |
| BR-28 | Let business owners create and verify their own account | PB6, PB7 | M, Done | The tax code finds the case and is not stored; the verification code works once and expires after 10 minutes |
| BR-29 | Let owners consent by type of data and withdraw consent | PB7 | Unranked, Done | After withdrawal the advice disappears from the customer's view and the log is kept |
| BR-30 | Let owners mark a document as ready or give a date, and keep every submission | PB5 | Unranked, Done | The history of each document stays in the log |
| BR-31 | Show owners the status of each task and overall progress | PB5 | Unranked, Done | Task list and progress bar |
| BR-32 | Give the RM a queue with task counts, next task and deadline | PB6, PB8 | M, Done | Ordered by the H01 deadline; can be searched, filtered and sorted |
| BR-33 | Give each case an overview of its stage, tasks and conclusion | PB6 | M, Done | Overview screen |
| BR-34 | Let the RM request documents and record whether they are valid | PB5 | Unranked, Done | A request becomes a task for the customer |
| BR-35 | Compare the credit team's expected reply with the payment deadline | PB8 | Unranked, Done | H01; shown as "not determined" until a date is entered |
| BR-36 | Hand a case to appraisal through three intake levels and three conditions | PB5, PB6 | Unranked, Done | H02 and the handoff package |
| BR-37 | Separate approving from sending, and number each version sent | PB7 | M, Done | Two steps for the RM |
| BR-38 | Review the case when important facts change, keeping the earlier conclusion | PB7 | M, Partial | New facts rerun H01 to H03; source data is fixed in the MVP, so C to V do not rerun |
| BR-39 | Let the customer state an estimated need for reference | PB5 | C, Done | Shown to the RM; no rule reads it |

### 4.1 From problem to evidence

This table follows each problem in section 1.3 to the requirements that answer it, the rules that carry them out, and what the team can show today.

| Problem | Requirements | Main rules | Use cases | What shows it today |
|---|---|---|---|---|
| PB1 Gap noticed late | BR-02, BR-03, BR-23 | C01–C04 | UC-01, UC-02 | Balances match the practice set. Alerts before the customer asks are on the roadmap |
| PB2 Options hard to compare | BR-04 – BR-06, BR-10, BR-20, BR-25 | E01a–E10, P01–P10, V01 | UC-03 | All 684 eligibility results match |
| PB3 Leaning towards loans | BR-07 | N01–N03, O07 | UC-03 | In SME1091 and SME0071, an action without a loan could cover the whole need, and the draft must say so |
| PB4 Loans that cover losses | BR-08, BR-09, BR-16 | D02, D04, O03, O08 | UC-04 | SME0007: six products are eligible, and the advice is still not to borrow |
| PB5 Files going back and forth | BR-11, BR-22, BR-24, BR-30, BR-31, BR-34, BR-36, BR-39 | P09, H02 | UC-13, UC-15 | The document list follows the chosen option. The bank has yet to confirm its content |
| PB6 Hours per case | BR-17, BR-19, BR-28, BR-32, BR-33, BR-36 | H01 | UC-05, UC-07, UC-11, UC-12 | All 24 first drafts in the test run passed every check. Hours saved have not been measured |
| PB7 Unsafe use of AI | BR-01, BR-12 – BR-15, BR-17, BR-18, BR-27 – BR-29, BR-37, BR-38 | O01, O04, O06 | UC-01, UC-05, UC-06, UC-08 – UC-10 | Tests confirm that a customer sees nothing before the RM sends it |
| PB8 Money arriving late | BR-06, BR-21, BR-32, BR-35 | P02, P05, P06, H01 | UC-14 | For SME0009, the credit team must reply by 15/12/2026 for a payment due on 25/12/2026 |

## 5. Business rules and parameters

The engine applies its rules in a fixed order: cash flow (C), eligibility (E), pricing (P), actions without a loan (N), decision (D), VPBank alternative (V), then deadline and handoff (H). Each rule records its inputs and result as one evidence entry. The AI model calculates nothing. When a parameter changes, the rule set receives a new version, and a case logged under an earlier version cannot be reopened as if nothing had changed.

The C, P and N rules produce the figures that the rest of this section relies on. The other groups are described in sections 5.2 to 5.4.

| Rule | What it works out |
|---|---|
| C01, C02 | The week-end balance over 26 weeks; the lowest balance, the first negative week, each negative period and the actual deficit, as Appendix A defines it |
| C03, C04 | The safety buffer; the funding need, and the week cash returns above the buffer |
| P01, P02 | The amount available and the share of the need it covers; the disbursement date, days in use, and the named repayment source with its date |
| P03, P04 | The interest rate within the product's range; the total cost, including fees |
| P05, P06 | Whether money arrives before the critical payment date; the ranking of options |
| P07, P08 | Removal of options that are too small, or used far beyond their tenor |
| P09, P10 | The documents each option needs; its risk flags, such as a repayment source that is only a forecast |
| N01 | The need that remains if a supplier extends the invoice behind the shortfall |
| N02 | The need that remains, and the discount paid, if a buyer settles a confirmed invoice early |
| N03 | The monthly gap between operating costs and gross profit that has to be closed |

### 5.1 Method parameters

These values are the team's method under section 5.3 of the brief, not mandatory conditions. Most start from the organisers' reference rules, which are guidance only. The table covers the values that can change a conclusion; Appendix 2 lists the rest.

| Parameter | Value | Rule | Why this value |
|---|---|---|---|
| Safety buffer | 14 days of operating costs, at least VND 30 million | C03 | Two weeks of wages and fixed costs covers one collection that arrives a week late plus a weekly forecast error. The floor keeps the buffer meaningful for very small businesses **[AS]**, from guidance |
| Interest rate position by CIC group | Group 1: 0.15; group 2: 0.55; group 3: 0.85; groups 4–5: 1.00 of the product's rate range | P03 | Weaker credit groups pay closer to the ceiling. Rates remain illustrative unless published **[AS]**, from guidance |
| Unsecured cap for P-VPB-REV | VND 5 billion | P01 | VPBank and Techcombank both publish unsecured SME limits of up to VND 5 billion **[ME M13, M14]**. The reference rules use VND 2 billion |
| Ranking of options | No weights. On time with full coverage first, then on time, then late. Within a tier: coverage, total cost, speed, remaining limit | P06 | Money that arrives after the payment date does not solve the problem, and costs can be compared only for the same amount. The weights in the reference rules (34/36/16/14) could place a cheap but late option first **[AS]** |
| Maximum time in use | 1.5 times the product's tenor | P08 | Beyond this, a short-term product is financing a long-term need **[AS]**, from guidance |
| Documents by funding source | A common file plus documents specific to the funding source | P09 | Follows the credit file in Circular 39/2016/TT-NHNN. The dataset holds only the common documents, so the specific list awaits confirmation **[AS]** |
| Full coverage | 70% of the need | D05 | The remainder is small enough for equity or an action without a loan **[AS]**, from guidance |
| Partial coverage | 45% of the need | D06 | Below this, the loan does not resolve the shortfall **[AS]**, from guidance |
| Structural shortfall test | Two adjacent blocks of 4 weeks with negative cash flow | D02 | Two consecutive months of cash losses. Weekly outflows above twice the median are cut to the median for this test only, so that one large purchase is not mistaken for a continuing loss **[AS]** |
| Supplier extension | 30 days | N01 | One ordinary payment term. It depends on the supplier's agreement **[AS]** |
| Early payment discount | 6% a year | N02 | The upper end of the 3–6% range published by C2FO **[ME M15]** |

Two choices differ from the reference rules in ways that affect conclusions. The unsecured cap for P-VPB-REV is higher because published limits support it. The structural test looks at actual cash losses and the absence of a repayment source, where the reference rules compare gross margin with the operating cost ratio. The engine still records both ratios as background.

### 5.2 Mandatory conditions of Appendix A

Every condition is checked for every product, so the RM sees all the reasons a product is blocked, not only the first. The results match all 684 rows of the organisers' practice set.

| Condition in Appendix A | Rule | A product is excluded when |
|---|---|---|
| 1. Scope and customer type | E01a, E01b | It lies outside the advisory scope, or it is meant for companies and the customer is a household business, or the reverse |
| 2. Debt status | E02a, E02b | The customer has overdue debt, or its CIC group is worse than the product allows |
| 3. Time in operation | E03 | The business is younger than the minimum |
| 4. Revenue | E04 | Revenue over 12 months is below the floor |
| 5. Industry | E05 | The product does not serve the customer's industry |
| 6. E-invoices, main bank | E06a, E06b | P-VPB-OD-HDDT without e-invoices; P-VPB-LIMIT when VPBank is not the main bank |
| 7. Supply chain programme | E07 | The product needs a programme the customer has not joined |
| 8. Collateral | E08a, E08b, E08c | The required hard assets, inventory or agricultural assets are not available |
| 9. Funding source | E09a, E09b | There is no source of the right type, such as an unused limit or a confirmed receivable; or an unsecured product is considered while marketplace revenue is pending |
| 10. P-VPB-REV | E10 | There are no hard assets or inventory, and the case does not combine CIC group 1 with revenue of at least VND 20 billion |

### 5.3 Decision, alternative and follow-up rules

The first matching D rule gives the conclusion. The V and H rules then run for every case and never change that conclusion.

| Rule | Conclusion | When it applies |
|---|---|---|
| D01 | No funding needed | The need is zero |
| D02 | Should not borrow: structural shortfall | Two adjacent 4-week blocks lose cash, cash does not return to the safety buffer within 26 weeks, and no dated invoice, order or harvest can repay a loan |
| D03 | Resolve conditions before borrowing | No product passes every condition |
| D04 | Should not borrow: no repayment source | Options exist, but none has a repayment source |
| D05 | Finance the shortfall | The best option with a repayment source covers at least 70% of the need |
| D06 | Partial financing plus equity | The best option covers from 45% to under 70% |
| D07 | Not enough credit available | No option covers 45% |
| V01 | VPBank alternative | In a market case led by another bank's product: the best VPBank option with its cost difference, or the nearest one with the condition that blocks it |
| H01 | Verify first, or prepare a fallback in parallel | Compares the credit team's expected reply with the latest date that still allows money to arrive on time: the payment date, plus the days the customer can bridge, minus the days the product needs to disburse. Without a reply date, the result is "not determined"; an option that is already too late is marked "late" |
| H02 | Intake level 2 or 3 | Level 3 requires an option chosen by D, a documented repayment source verified by the RM, and a complete set of documents none of which failed verification. Otherwise the case stays at level 2. Level 1 is a case without results |
| H03 | Main plan | An action without a loan becomes the main plan once the partner agrees, provided it meets the deadline and covers the full need. The loan then becomes the fallback, and any earlier draft must be rewritten |

### 5.4 Checks on every draft

A draft reaches the RM only after passing ten rules, and the same rules apply to an RM's edits. O02 recognises products by code, so when a sentence uses only a product's name, the RM is the one who checks it. Answers from the RM assistant pass O01, O02, O04, O06, O08 and a rule of their own, O09, which blocks a rule code that was never run for the case and internal field names. Wording that is not allowed is searched for in both Vietnamese and English.

| Rule | A draft is blocked when it |
|---|---|
| O01 | Contains a figure that is not linked to this case's evidence |
| O02 | Differs from the engine's conclusion or chosen product, names a product outside the scope, or names an ineligible product without the condition that blocks it |
| O03 | Recommends a loan without its dated repayment source, a risk, or the need for collateral where it applies |
| O04 | Says or implies that a loan is approved, committed or about to be disbursed |
| O05 | Leaves out the VPBank alternative when one is required |
| O06 | Reveals a business name, tax code or account number, or mentions another case |
| O07 | Leaves out an action without a loan that the engine found, or describes monthly losses without mentioning ways to raise the margin |
| O08 | Suggests using the loan to repay existing debt |
| O10 | Does not follow the sections set for its conclusion |
| O11 | Presents the loan as the main plan after a partner has agreed to an action that replaces it |

### 5.5 What AI does, and what keeps it in check

The engine can calculate a case without AI, but its output is a set of tables and rule codes. AI is used where the work depends on language:

- **Drafting.** The agent turns the engine's evidence into a short explanation that a business owner can follow: why cash runs short, what to do, what it costs and what repays it. It writes in Vietnamese or English, following the interface language of the person who starts the draft. When the RM returns a draft, the agent rewrites it to answer the comment.
- **Answering the RM.** The assistant works out what a question in everyday words refers to, finds the relevant evidence, and chooses which scenario the engine should run. "What if the supplier gives us 60 days?" becomes a new calculation, and the assistant explains its result.

AI does not calculate, choose a product, change a conclusion or contact a customer. Four controls hold it to that role:

| Control | How it works | When it fails |
|---|---|---|
| No typed figures | The agent points to an evidence entry, and the software inserts the figure | O01 blocks the draft |
| Masked data | Business name, tax code and account number are removed before anything reaches the model | O06 blocks a draft that reveals one |
| Checks outside the model | The O rules are ordinary code, so the model does not judge its own work | A second draft, then the template, then the engine's tables. An assistant's answer that fails is withheld |
| A person decides | The RM reads every draft beside its evidence before approving and sending it | The RM edits, returns or closes, and the log records who did so |

### 5.6 Financial parameters

The financial model keeps every default in Appendix B of the brief: 3 years after go-live, a 12% discount rate, 1,760 hours per FTE a year, and adoption of 20%, 50% and 80%. Section 8.2 gives the other inputs.

## 6. Use cases and user stories

### 6.1 Use cases

| Code | Use case | Actor | Requirements |
|---|---|---|---|
| UC-01 | Record consent and run the engine | RM, rule engine | BR-01 – BR-03, BR-29 |
| UC-02 | View the cash position and funding need | RM | BR-02, BR-03 |
| UC-03 | Compare options and actions that need no loan | RM | BR-04 – BR-07, BR-10, BR-11 |
| UC-04 | Receive a conclusion not to borrow | RM, customer | BR-08, BR-09 |
| UC-05 | Write and check the draft | AI agent, rule engine | BR-12, BR-13, BR-15 – BR-17 |
| UC-06 | Review, edit, approve, return, close, reopen | RM | BR-14, BR-18 |
| UC-07 | Ask the assistant and run what-if scenarios | RM, AI agent, rule engine | BR-19 |
| UC-08 | Read the approved advice | Customer | BR-13, BR-14 |
| UC-09 | Read the case and record an opinion | Credit appraisal | BR-12, BR-18, BR-27 |
| UC-10 | Review again when important facts change | RM, rule engine | BR-38 |
| UC-11 | View the queue and open a case | RM | BR-32 |
| UC-12 | View the overview of one case | RM, credit appraisal | BR-33 |
| UC-13 | Request documents and record verification | RM | BR-34 |
| UC-14 | Check timing against the payment deadline | RM, rule engine | BR-35 |
| UC-15 | Hand off to appraisal | RM, credit appraisal | BR-36 |

### 6.2 User stories and acceptance criteria

**US-01 (UC-01).** As an RM, I want to record consent a customer gives on paper or by phone, so that customers without an account can still be advised.

- When the RM records both mandatory consents and the channel, the engine runs and the results appear. Consent for tax returns and e-invoices is optional.
- When a mandatory consent or the channel is missing, or someone other than an RM records consent for the customer, the request is refused, no data is read, and the attempt is logged.

**US-02 (UC-02).** As an RM, I want to see when cash runs out, how large the deficit is and how much funding is needed, so that I can explain the customer's situation.

- The lowest balance, its week and the first negative week match the reference results for every practice case.
- The actual deficit and the safety buffer appear as separate figures. The need is the buffer minus the lowest balance, rounded up to the next VND million.
- Each period of negative balance is reported separately, including one still open in week 26.

**US-03 (UC-03).** As an RM, I want to compare every eligible option with the others and with actions that need no loan, so that I propose what suits the customer and not only what I know.

- Each option shows its amount, coverage, disbursement date, time in use, interest rate, total cost, repayment source, documents and risks, and whether it meets the payment date.
- Each ineligible product shows every condition that blocks it.
- A market case led by another bank's product also shows the VPBank alternative.

**US-04 (UC-04), the "do not borrow" case.** As an RM, I want to be told when a loan would only cover operating losses, so that I do not advise the customer to borrow even if a bank would lend.

- Given two adjacent 4-week blocks of negative cash flow and no proven repayment source, the conclusion is D02 and no product is chosen, even when some products are eligible and cover the full need.
- The advice explains the losses and states the monthly gap to close (N03).
- A draft that recommends a product by its code for such a case is blocked, although that product may be eligible.

**US-05 (UC-05).** As an RM, I want a draft that uses only the engine's figures, so that I do not have to check each number again.

- Every figure links to its evidence, and a figure typed by the model blocks the draft.
- After two failed drafts, a fixed template writes the advice. If the template also fails, the RM receives the engine's tables.
- The model never receives a business name, tax code or account number.

**US-06 (UC-06).** As an RM, I want to approve, edit, return or close a case, so that I am responsible for the advice before the customer sees it.

- Only an RM can approve, and an edited draft must pass every check again.
- Returning a draft requires a comment; closing or reopening a case requires a reason. The next draft takes that comment into account, but the engine's conclusion does not change.
- When a case is reopened, the customer no longer sees the previous advice.

**US-07 (UC-07).** As an RM, I want to ask "what if the supplier extends by 60 days?", so that I can discuss an option cheaper than a loan.

- The engine recalculates with the RM's assumption, within set limits, and explains any refusal.
- The scenario is for reference. It changes neither the conclusion nor the draft, and the customer never sees it.

**US-08 (UC-08).** As a business owner, I want to read the approved advice and see which documents are missing, so that I know what to do next.

- Customers see only their own case, and see advice only after the RM has approved and sent it. Each version is numbered.
- The screen states that this is advice, not a credit decision.

**US-09 (UC-09).** As a credit appraisal officer, I want to read the evidence behind each figure and record an opinion, so that I can alert the RM before approval.

- The opinion can be recorded while the draft awaits approval. It does not block the RM, and the customer does not see it.

**US-10 (UC-10).** As an RM, I want follow-up results to update when I record a new fact, so that I know what the fact changed.

- A reply date, a verification result or a partner's answer reruns only the rule that depends on it.
- The overview shows the result before and after. Earlier evidence and advice already sent stay as they were.

**US-11 (UC-11).** As an RM, I want open cases ordered by deadline, so that I handle the most urgent one first.

- Each case shows its next task, deadline and urgency; cases without a deadline come last.

**US-12 (UC-12).** As an RM, I want an overview of each case, so that I know where it stands without reading the log.

- The page shows the conclusion, intake level, deadline, open tasks and history, and each figure opens its evidence.

**US-13 (UC-13).** As an RM, I want to request documents and record whether they are valid, so that the file is complete before the handoff.

- Each requested document becomes a task for the customer.
- A failed verification requires a note that says what is wrong.

**US-14 (UC-14).** As an RM, I want to know the latest date the credit team can reply, so that I can decide whether to wait or prepare a fallback.

- When the expected reply falls on or before that date, the case is marked "verify first". When it falls later, the case is marked "prepare a fallback in parallel".
- Until a reply date is entered, the result is "not determined" and the queue reminds the RM to enter it.

**US-15 (UC-15).** As an RM, I want to hand over a case only when it is ready, so that appraisal does not receive incomplete files.

- The handoff is available only after the advice has been sent and the case has reached level 3.
- The package contains the conclusion, chosen option, need, dates, documents, verification results and evidence codes, without any business name, tax code or account number.
- If a later verification breaks a condition, the case returns to the queue for review.

**SU-09, SU-02.** As a business owner, I want to create an account and choose which data the bank may use, so that I can start without waiting for an RM.

- The tax code is used only to find the case and is not stored. Without a matching case, no account is created and the owner is asked to contact an RM.
- The verification code works once, expires after 10 minutes and is cancelled after 5 wrong attempts.
- Consent can be withdrawn at any time. If the owner consents again later, the analysis runs again and facts recorded earlier must be confirmed anew.

**SU-10, SU-11.** As a business owner, I want to know which documents are needed and say which are ready, so that the RM can start before I have gathered everything.

- The list follows the option chosen for the case. Marks can be sent while other documents are still missing.
- Every mark is kept, and the owner can see the history of each document.

**SU-03, SU-06, SU-07.** As a business owner, I want to understand why the business is short of cash and which tasks are waiting for me, so that I know what to do first.

- When the advice is not to borrow, it gives the reason and the operating measures to take first.
- Tasks are grouped by status, with overall progress and the next update date.

### 6.3 Four demo situations

These results come from the engine on the organisers' simulated data and were checked with rule set 0.7.0. An automated test fixes each conclusion, lowest balance and funding need. Amounts are in VND.

| | SME0009 | SME1091 | SME0007 | SME0071 |
|---|---|---|---|---|
| Situation | Short of cash, several options | VPBank products only | Should not borrow | Team's choice: a loan may not be needed |
| Business | Consumer goods distributor, market scope | Mechanical manufacturer, VPBank scope | Logistics company, market scope | Mechanical manufacturer, market scope |
| CIC group, assets | 1; inventory | 2; none | 1; real estate | 1; real estate |
| Cause | Buys stock before orders | A large receivable is not yet collected | Gross margin 15.24%, operating costs 25.14% of revenue | A supplier invoice falls due before cash comes in |
| Actual deficit, lowest week | 4,959,512,000, week 4 | 3,157,704,000, week 4 | 3,076,525,000, week 26 | 1,433,614,000, week 4 |
| Safety buffer | 345,848,000 | 877,044,000 | 271,922,000 | 285,256,000 |
| Funding need | 5,306,000,000 | 4,035,000,000 | 3,349,000,000 | 1,719,000,000 |
| Conclusion | D05, finance | D05, finance | **D02, do not borrow** | D05, finance |
| Chosen option, cost | P-MB-WC, 247,268,322 | P-VPB-FACT, 116,097,452 | None | P-VCB-OD, 27,518,129 |
| Repayment source | Cash recovers in week 21 (28/04/2027) | Confirmed invoice of 5,519,000,000 due 11/02/2027 | None | Cash recovers in week 7 (20/01/2027) |
| VPBank alternative | P-VPB-REV, 38,499,755 more | Already VPBank | Not applicable | P-VPB-REV, 11,524,364 more |
| Actions without a loan | Supplier extension: need falls to 4,806,000,000 | Early collection, cost 50,805,041: need falls to 0. Supplier extension: 3,498,000,000 | Close a monthly gap of 229,490,000 | Supplier extension: need falls to 0 |

**SME0009.** Five products are eligible. P-MB-WC ranks first because it is the cheapest that covers the full need on time. The supplier extension helps but leaves most of the need, so the loan remains the recommendation.

**SME1091.** Factoring covers the full need and is repaid by a specific confirmed invoice, while the other VPBank products cover only part: 500,000,000 each for P-VPB-OD-HDDT and P-VPB-GROW, and 134,259,000 for P-VPB-LIMIT. Early collection costs less than factoring but depends on the buyer, so the draft must present it for the RM to discuss first.

**SME0007.** Six products are eligible and P-VCB-OD could cover the full need. The engine still advises against borrowing: the business lost 108,768,000 of cash in weeks 1–4, after a one-off outflow was adjusted, and 40,567,000 in weeks 5–8, with nothing to repay a loan from. The advice turns to costs and margin.

**SME0071.** If the supplier extends one invoice by 30 days, the business does not need to borrow, and the draft must say so. The engine still prepares the cheapest overdraft that arrives on time, in case the supplier declines. P-EXIST is left out because the amount falls below the minimum.

### 6.4 What the method does across the whole dataset

The team ran the engine on all 1,350 cases to see how the rules behave beyond the four demo situations. These are observations on simulated data. They describe the method and say nothing about the real market.

| Conclusion | Market scope | VPBank scope | Total |
|---|---:|---:|---:|
| D01, no funding needed | 100 | 20 | 120 |
| D02, do not borrow: structural shortfall | 20 | 22 | 42 |
| D03, resolve conditions first | 40 | 10 | 50 |
| D04, do not borrow: no repayment source | 0 | 3 | 3 |
| D05, finance the shortfall | 840 | 295 | 1,135 |
| **All cases** | **1,000** | **350** | **1,350** |

No case reached D06 or D07, because every case with a repayable option had one that covered at least 70% of the need. Three observations matter for the advice:

- **Eligibility alone is not enough.** All 42 cases in D02 have at least one eligible product. A tool that stopped at the conditions of Appendix A would have offered each of them a loan.
- **A loan is often not the only way.** Of the 1,135 cases where a loan is proposed, 1,032 also have a supplier extension or an early collection to discuss. In 695 of them, one such action would close the whole need if the partner agreed.
- **The ranking does not favour VPBank.** In all 840 market cases that lead to a loan, the engine recommends another bank's product. The VPBank alternative is an eligible option with its cost difference in 539 cases, and the nearest product with the condition that blocks it in 301.

## 7. MVP scope, exclusions, assumptions and risks

### 7.1 In scope

The MVP takes one case at a time through steps 2 to 5 of the brief, for market and VPBank scopes and for household businesses. It includes the rule engine with its evidence, the drafting agent and its checks, the RM assistant, and a workflow that runs from consent to handoff with a complete log. RMs, business owners and appraisal officers each have their own screens, in Vietnamese or English. RMs and appraisal officers use a demo sign-in without a password.

### 7.2 Exclusions

| Not in the MVP | Reason | Plan |
|---|---|---|
| Shortfall on the exact payment day within a week | The engine uses week-end balances, as Appendix A of the brief defines | Phase 1 (BR-21) |
| Automatic retrieval of credit file documents | The dataset only shows whether common documents exist | Phase 1 (BR-22) |
| Forecasting from bank statements | The MVP uses the forecast supplied in the dataset | Phase 2 |
| Real CIC, core banking and e-invoice connections, and updates when source data changes | The brief allows simulation, and the dataset is read-only | Deployment (BR-24) |
| Real rates and fees | Rates are illustrative unless the dataset marks them as published | The bank's own fee schedule at deployment |
| File upload | Files contain business names and tax codes, so storage and masking must be settled first | After the MVP |
| Codes by SMS or email, real staff sign-in, several servers | The demo shows the code on screen and runs as a single process | Deployment |
| Appraisal, approval, disbursement and monitoring | These decisions belong to the bank's credit process | Not planned |

### 7.3 Assumptions

| Code | Assumption |
|---|---|
| A1 | The 26-week forecast in the dataset is reliable. At deployment, it must be compared with the working-capital cycle method in Appendix C of the brief |
| A2 | Consent recorded in the workflow is a sufficient legal basis in the sandbox |
| A3 | Actions that depend on a supplier or buyer are uncertain, so the engine does not count on them until the partner agrees |
| A4 | The list of documents by funding source (P09) reflects what the bank would ask for |
| A5 | Parameters without a published source are the team's judgement and have not been calibrated on real data |
| A6 | An advisory case takes an RM 8 hours today, and Finpal saves 2, 3 or 4 of them. All CapEx and OpEx figures are also assumptions |
| A7 | The 20.5% of SMEs that have a loan is a proxy for the share of VPBank customers who need advice each year |
| A8 | The credit team gives the RM an expected reply date, because the dataset has none |

### 7.4 Risks

| Risk | Level | Mitigation |
|---|---|---|
| The AI model writes a wrong or invented figure | High | The model writes no figures, and O01 blocks any that appear |
| Wording implies that a loan is approved | High | O04, RM approval, and a notice on the customer's screen |
| Customer data leaks or is read across cases, or stays visible after consent is withdrawn | High | Data is masked before it reaches the model, each query reads one case, and withdrawal removes the results from view |
| The advice leads a customer to borrow to cover losses | High | D02, D04, O03 and O08 |
| Parameters or document lists prove wrong on real cases | Medium | A pilot in which RMs cross-check results; every change creates a new rule set version |
| The ranking appears to favour VPBank | Medium | The same rules rank every product, and the VPBank alternative is shown with its cost difference |
| RMs rely too much on the tool | Medium | Each draft sits beside its evidence, and the RM remains responsible |
| RM hours saved fall short of the assumption | Medium | In the Low scenario, NPV is −VND 530 million. The pilot measures hours from the start |
| The model is unavailable or keeps failing the checks | Low | When it is unavailable, results are kept and the RM can request a new draft. After repeated failures, the template takes over, then the tables |

## 8. Success metrics and expected benefits

### 8.1 Success metrics

| Metric | Target | Result so far | How it is measured |
|---|---|---|---|
| First drafts that pass all ten checks | ≥ 90% | **24 of 24**: four demo cases, three times each in Vietnamese and in English, DeepSeek V4.1 Flash, 23/12/2026 | Test runs now; the audit log in operation |
| Match with the practice set on eligibility and balances | 100% | 684 of 684 eligibility rows; all reference balances | Automated tests |
| Figures in the advice that trace to evidence | 100% | 100% | O01 and automated tests |
| Drafts that state an action without a loan when one exists | 100% | 100% | O07 |
| Advice that reaches a customer without RM approval | 0 | 0 | Workflow tests |
| Implied approvals or data leaks | 0 | 0 in tests | O04, O06 and automated tests |
| Automated tests | All pass | 303 pass: 239 engine, 64 API | Test suite in the repository |
| RM hours per case | At least 3 fewer (37.5%) | Not yet measured | Timed before and after, in the pilot |
| Drafts approved without edits | ≥ 70% **[AS]** | Not yet measured | Audit log, in the pilot |

### 8.2 Expected benefits

**For the bank**, the financial model values the RM hours released to serve more customers. Figures are in VND million.

| | Low | Base | High |
|---|---:|---:|---:|
| CapEx, year 0 | 6,200 | 4,960 | 4,464 |
| OpEx a year, year 1 to year 3 | 4,025 – 4,250 | 3,242 – 3,488 | 2,934 – 3,204 |
| RM hours saved over 3 years | 90,000 | 184,500 | 300,000 |
| FTE equivalent in year 3 | 27.3 | 55.9 | 90.9 |
| **NPV (12%, 3 years)** | **−530** | **18,933** | **40,146** |
| **ROI (NPV / present value of costs)** | **−3.3%** | **145.4%** | **339.9%** |

The model starts from VPBank's 200,000 SME customers **[ME M8]** and assumes that 15%, 20.5% or 25% of them need advice each year; the Base value comes from FiinGroup **[ME M1]**, the others are assumptions **[AS]**. It assumes savings of 2, 3 or 4 hours per case **[AS]**, valued at VND 226,600 an hour from the average income at VPBank **[ME M8]**. Interest and fee income from additional loans is left out because the team has no dated source for it.

Finpal should also make proposals more consistent, reduce the back and forth over documents, and lower the risk of lending to cover losses. This fits the State Bank's direction on cash flow assessment **[ME M6]**.

**For business owners**, the benefit is earlier and clearer information: when cash will run short, what a loan really costs, whether a cheaper way exists, and when it is better not to borrow. The model does not put a value on this.

## 9. Next steps

The work after Round 2 falls into four stages. Each one depends on what the previous stage shows, so the team has not set dates.

| Stage | What it adds | What it has to show |
|---|---|---|
| Pilot | RMs use Finpal on real cases beside their current process and cross-check its results | RM hours before and after, and the share of drafts approved without edits |
| Phase 1 | Shortfalls on the exact payment day (BR-21); automatic retrieval of statements, invoices and CIC data (BR-22) | Fewer documents requested by hand |
| Phase 2 | Alerts before the customer asks (BR-23); forecasts built from bank statements | Cash gaps noticed earlier than today |
| Deployment | Connections to CIC, core banking and e-invoices (BR-24); the bank's own fee schedule; real staff sign-in | The bank's security and compliance requirements are met |

Before the pilot, the team needs the bank's product division to confirm the document list by funding source, and to compare the unsecured limit and the early payment discount with its own products. During the pilot, RM hours are the first thing to measure, because they decide whether the investment pays back.

## Appendix 1: market sources

Exact figures, links and reading dates are in `market-sources.md`. Titles of Vietnamese sources are translated.

| Code | Source | Date |
|---|---|---|
| M1 | FiinGroup, SMEs in Vietnam: Business Maturity & Access to Credit (Issue #03) | 08/2026 |
| M2 | Báo Đầu tư (Investment Newspaper), citing the Ministry of Planning and Investment | 27/02/2025 |
| M5 | VnEconomy, Difficulties in closing the USD 24 billion finance gap (IFC and FiinGroup data) | 24/07/2024 |
| M6 | Thời báo Ngân hàng (Banking Times), SME credit outstanding exceeds VND 4.1 million billion | 18/09/2026 |
| M7 | World Bank, Enterprise Surveys, Viet Nam 2023 Country Profile | 2023 |
| M8 | VPBank, Annual Report 2025 | 05/05/2026 |
| M9 | VPBank, press release on a 1.5% cut in lending rates | 21/10/2026 |
| M11 | VPBank, VND 10,000 billion preferential credit package for SMEs | 17/08/2026–31/12/2026 |
| M12 | DBS newsroom, agentic AI for credit memos | 19/08/2026 |
| M13–M15 | VPBank unsecured SME loans; Techcombank BusinessOne; C2FO | Read by the team 10–15/12/2026, read again 22/12/2026 |

## Appendix 2: other method parameters

All parameters are defined in `packages/engine/engine/params.py` with their reasons.

| Parameter | Value | Rule | Why this value |
|---|---|---|---|
| Rounding of the need | Up to the next VND million | C04 | Real loan amounts are rounded **[AS]** |
| Minimum time in use | 7 days | P02 | One week is the smallest unit of the forecast **[AS]**, from guidance |
| Young business | Under 3 years: 0.10 added to the rate position, up to 1 | P03 | A shorter history carries more risk **[AS]**, from guidance |
| Shortfall in week 1 | At most 4 days for the money to arrive | P05 | The payment falls within the first week **[AS]**, from guidance |
| Minimum loan amount | VND 50 million | P07 | A smaller loan does not justify the paperwork **[AS]**, from guidance |
| Limits on what-if scenarios | Extension of 1–90 days; 10–100% of the document; discount of 0–36% a year | N01, N02 | 90 days is the longest common trade credit term, and 36% is close to "2/10 net 30" expressed as an annual rate **[AS]** |
| Model drafts before the template | 2 | Workflow | Keeps the RM from waiting on a model that keeps failing **[AS]** |
