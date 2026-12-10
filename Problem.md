 ROUND 2 CASE STUDY

## Topic 1: AI Working Capital Financing Agent

### PART A. THE CASE

# 1. Context

Many Vietnamese SMEs are profitable on paper but still run short of cash. Customers pay late, demand is seasonal, inventory must be bought ahead of orders, and supplier bills fall due first. Without early warning and the right financing, a business can miss orders, delay payments or stop growing. Financing products exist, but SMEs find it hard to know whether they need one, which one fits, what it really costs and how to prepare an application. For banks, understanding each customer’s working capital need and advising them well takes relationship managers (RMs) significant manual effort.

# 2. The challenge

##### How might we use AI to help Vietnamese SMEs anticipate working capital needs,

**evaluate suitable financing alternatives and make informed financial decisions, while creating sustainable value for both businesses and banks?**

Your solution should help answer:

- Does the business need additional working capital?
- When, how much and for how long?
- Which alternatives are suitable, and what are their costs, benefits and risks?
- Should the business borrow at all, or take another course of action?
- If financing is appropriate, how should it prepare the application?
This is not a full financial management platform. Build a focused, practical solution for the working capital financing journey that helps SMEs and shows how it could support a bank’s advisory work.

||3. Target users|||
|---|---|---|---|
||User||Potential needs|
||SME owners and managers||Understand their financial position, anticipate cash shortages, make financing decisions.|
||CFOs and finance staff|capital.|Analyse cash flows, compare financing costs, manage working|
||Household business owners|resources.|Access suitable financing with limited financial management|
||Bank relationship managers|support applications.|Understand customer needs, compare suitable products,|
||Credit assessment staff||Review relevant financial information and documents.|
||4. Provided dataset|You may focus on one user group, segment or industry. Justify the choice in your BRD. (VPBank scope) and 50 household businesses (VPBank scope) is provided.|A synthetic dataset of 1,350 business profiles: 1,000 SMEs (market-wide scope), 300 enterprises|
||Data||What it contains|
||Business profiles|critical payment date.|Industry, operating history, financial summary, advisory scope,|
||Bank accounts and transactions||Balances, banking relationships, historical cash movements.|
||Receivables and payables|and due dates.|Customer invoices with expected collection; supplier obligations|
||Expenses, sales orders, monthly records|expenses.|Recurring costs, orders needing financing, historical revenue and|
||Cash-flow projections||Reference weekly projections over 26 weeks.|
|points Field|Financing products Credit information Documentation and pain definitions|are in eligibility results is included so you can check your logic.|Market and VPBank products with their conditions. CIC group, overdue status, existing limits, collateral. Which application documents each business has; a shared catalogue of common pain points. docs/DATA_DICTIONARY.md, worked examples in samples/vi_du_tinh_huong.md, and a practice set of 50 cases with reference cash positions and All data is synthetic. Unless marked as publicly sourced (docs/vpbank-public-snapshot.md), rates, fees and conditions are illustrative and are not VPBank’s real offerings or lending policy. The Page 2|

dataset is not evidence of market size or customer behaviour: research the market yourself. You may add external data or simulated scenarios if you document the source and purpose.

# 5. Business rules

## 5.1. Advisory scope:

Each case has an advisory scope in pham_vi_tu_van.

- **Market cases** (thi_truong): act as a neutral adviser and compare the market catalogue (pham_vi = thi_truong in financing_products.csv), which includes one VPBank product. The VPBank-only products (pham_vi = tu_van_vpbank) are not offered in market cases.
- **VPBank cases** (chi_vpbank): act as a VPBank relationship manager and recommend only VPBank products (nha_cung_cap = VPBank), from either catalogue.
- In both, you may recommend non-financing actions, such as owner funds, supplier terms or faster collection.
## 5.2. Product conditions (binding):

Eligibility, business type, collateral and credit conditions are binding and listed in Appendix A. If you want to change one, label it as a business assumption or a hypothetical product proposal.

## 5.3. Your own method:

You choose and justify your forecasting approach, safety buffer, thresholds, ranking, risk assessment, recommendation logic and AI approach. No formula or algorithm is mandated, and docs/recommendation-logic.md is guidance only. Different conclusions are acceptable if they are financially reasonable, evidence-based and consistent with the binding conditions and your own documented method.

### PART B. SUBMISSION REQUIREMENTS

Every item in this part is required. A missing item loses marks directly.

# 6. The MVP

## 6.1. Scope:

Build an AI Agent MVP with a UI that runs the whole workflow below end to end. A simple user interface is fine. External services (CIC, core banking, e-invoice) may be simulated.

## 6.2. Required capabilities: Capability The MVP must

Show the business’s position: inflows and outflows, receivables and Analyze obligations, costs, existing financing and unused limits, and the causes of liquidity risk. You choose the indicators. Estimate whether a shortage occurs, when, how much and for how long, with Forecast assumptions. Show the factual cash deficit separately from your buffer. Compare alternatives on eligibility, amount, total cost, disbursement time, Evaluate tenor, collateral, documents and risk, including non-credit options. State whether to borrow; amount and timing; the product or other action; the **repayment source** (a named receivable, order or harvest and its date); risks; Recommend rationale; required documents; expected benefits. Conditional advice is allowed (“eligible for P-X if document Y is provided”).

## 6.3. VPBank alternative:

In market cases, if your top-ranked financing product is not a VPBank product, also show the closest eligible VPBank option, how it compares with your top choice, and what would make it the better choice. If no VPBank product is eligible, name the condition that blocks the closest one. Keep your ranking honest: a VPBank product ranked first needs the same evidence as any other.

## 6.4. Required user protections:

- A visible human review and approval step before any recommendation reaches the customer.
- Nothing states or implies that a loan is approved. The product never disburses, transacts or signs anything.
- A point in the flow where consent for CIC and customer data is recorded (assumed given in the sandbox).
- Personal data masked in prompts, logs and the video.
- Every figure in a recommendation is traceable to the input data or calculation behind it.
Page 4

# 7. Demonstration situations

Show these four situations in your video and in the Testing section of your README. Three use fixed profiles so all teams are compared on the same ground; the fourth is your choice.

##### Situation What to show

||Profile|Scope||
|---|---|---|---|
||||Trading company building inventory ahead of|
|Shortage with|SME0009|Market|orders. Size and time the need, compare at|
|several alternatives|||least two alternatives, recommend and justify. Show the VPBank alternative if relevant.|
|VPBank-scope|||Large customer balances outstanding. Stay|
|advisory|SME1091|VPBank|within VPBank products and compare them with each other and with non-credit options.|
|Borrowing not|||Thin margin against operating costs. Show|
|appropriate|SME0007|Market|whether borrowing would fund continuing losses and what you recommend instead.|
||Your||A situation that shows your target segment or|
|Team-selected||Any|what makes your solution different, e.g.|

choice conflicting records or a household business.

For each one, connect the problem, the data used, your method, the financial assessment and the recommended action. You are not expected to match a predetermined answer.

# 8. Deliverables

##### Deliverables Required content

|No.|||
|---|---|---|
|1|Project Overview (.pptx, ≤ 10 slides)|Problem, solution, workflow, system architecture, business value and the financial metrics in 8.2.|
|2|BRD (.docx)|Refer to section 8.1.|
|3|Business Flow Diagram|As-Is and To-Be, showing where AI acts and where humans review.|
|4|Use Cases & User Stories|Key interactions with acceptance criteria, including at least one “do not borrow” case. May sit inside the BRD.|
|5|Wireframe / UI Mockup|Key screens of the working journey.|
|6|Sequence Diagram|Interactions among user, application, AI, rules, data and mocked systems. May sit in the slides. Interfaces used in the MVP: inputs, outputs, errors. One|

7 API Specification page is acceptable.

##### Deliverables Required content

|No.|||
|---|---|---|
||Prompt Engineering|Model and parameters, system prompt, examples,|
|8|Document|guardrails, edge cases. Must match the code; it is checked against the agent at the Hackathon.|
|9|Source code (GitHub)|The runnable MVP, with the commit hash of your submission. Setup and run steps, assumptions, limitations, and a|
|10|README (inside GitHub)|Testing section covering the four situations (input, output, why it is right) and edge cases.|
|11|Video Demo (3–5 min)|The real product running from the submitted commit|

(state the hash), covering the four situations.

## 8.1. BRD contents:

- Market context, target segment and problem statement.
- Stakeholders and user needs.
- As-Is and To-Be process.
- Business requirements and their priority.
- Business rules and parameters: your buffer, thresholds and weights, each with its value and rationale or source.
- MVP scope, exclusions, assumptions and risks.
- Success metrics and expected benefits.
## 8.2 Financial metrics in the Project Overview:

Show the business case on one or two slides: CapEx, OpEx, expected benefits (e.g. FTE hours saved, additional income), and ROI with a low / base / high scenario. Bank income and risk values (e.g. cost of funds, PD, LGD) are optional; if you use them, cite a dated public source.

# 9. Submission

- **Deadline:** 23:59, 23 December 2026. Submit every item through the official submission form.
- **No live demo in Round 2.** Judges assess the video, repository, slides and documents. The Organizing Committee does not deploy or run your product.
- The **Top 4** (two per topic) advance to the Hackathon, where they demo live and extend this same codebase.
Page 6

- **Binding sources, in order:** the published clarifications log, this case, then the data package. Ask questions in the official Q&A channel; answers are published to all teams. If something is unclear, state a consistent assumption and raise it there.
### PART C. ASSESSMENT CRITERIA

|Area|Weight|What judges look for|
|---|---|---|
|Business Analysis|30%|- Credible, dated market research kept apart from dataset observations and assumptions. - A clear problem and segment. - Requirements traced from problems to what the MVP implements. - Justified rules, parameters and method.|
|Solution Design Quality|25%|- Creativity, relevance and feasibility. - Good UX and system design. - Meaningful AI: value beyond data retrieval, static reports or rephrasing fixed results, with reliable, transparent outputs and handling of wrong or harmful ones. - Responsible financing: customer interest first, human oversight built in, data protected.|
|MVP / Feature Quality|25%|- The full workflow running on the four situations. - The VPBank alternative where required. - Correct business logic and eligibility under Appendix A. - Consistency with your own method, and handling of edge and no-action cases, shown in video, code and README.|
|Technical Documentation & Presentation|20%|- Clear, consistent and complete documents. - Reproducible setup with clear instructions. - A convincing demo and business case (Section 8.2).|

Technical complexity, model size and the number of agents do not by themselves earn marks. Unsafe financial claims, implied loan approval, unauthorized transactions or data leaking between customers materially reduce marks.

### APPENDICES

# Appendix A. Binding product conditions

A product is not eligible for a case if any condition below holds. Amount and tenor limits (for example a minimum loan amount or a maximum period of use) depend on your own need calculation and are judged, not fixed here. The practice set follows exactly these ten conditions.

|No.|Condition|
|---|---|
|1|Product outside the case’s advisory scope (see 5.1): - For market cases: any product with pham_vi = tu_van_vpbank-For VPBank cases, any product whose nha_cung_cap is not VPBank. Mismatch segmentation (i.e., a business-only product (doi_tuong = doanh_nghiep) for a household business, or a household-only product (doi_tuong = ho_kinh_doanh) for an enterprise.)|
|2|CIC group above cic_toi_da, or overdue debt (no_qua_han = 1).|
|3|Time in operation below so_thang_hoat_dong_toi_thieu or so_nam_hoat_dong_toi_thieu.|
|4|12-month revenue below doanh_thu_toi_thieu_vnd.|
|5|Industry not in nganh_ap_dung (all, or codes separated by |).|
|6|P-VPB-OD-HDDT without e-invoicing (co_hoa_don_dien_tu = 0); P-VPB-LIMIT when the main bank (ngan_hang_chinh) is not VPBank.|
|7|Supply-chain programme required (yeu_cau_chuong_trinh_scf = 1) but co_chuong_trinh_chuoi = 0.|
|8|Hard collateral, inventory or agricultural assets required but not held.|
|9|No matching funding source: unused limit, confirmed receivables, order cost, export documents, marketplace revenue or asset value. Bank factoring does not accept marketplace receivables; unsecured products are not considered while marketplace revenue is pending.|
|10|P-VPB-REV (unsecured revolving) unless the business holds hard collateral or inventory or has CIC group 1 and 12-month revenue ≥ VND 20 billion.|

## Reference cash position

## Use this definition when you report the factual cash deficit, so that every team's numbers can be compared.

-Week 1 = 3–9 Dec 2026 -Opening balance B(0) = tien_kha_dung_vnd -B(k): balance at the end of week k. The shortage starts in the first week where B(k) < 0. Page 8

𝐵(𝑘)= 𝐵(𝑘−1)+ 𝑖𝑛𝑓𝑙𝑜𝑤(𝑘)− 𝑜𝑢𝑡𝑓𝑙𝑜𝑤(𝑘) Where (both from weekly_cashflow_forecast.csv): k: Week number from 1 to 26 inflow = thu_ky_vong_vnd outflow = chi_ky_vong_vnd

# Appendix B. Financial-model parameters

All values are illustrative and feed only the business case in your Project Overview. List any value you change, with its source, in the BRD parameters section.

## <u>Defaults (use unless you cite a dated source)</u>

##### Parameter Default

|Horizon|3 years after go-live|
|---|---|
|Discount rate|12% per year|
|Productive hours per FTE|1,760 per year|
|Adoption, share of the target base|Year 1: 20%, year 2: 50%, year 3: 80%|

# Appendix C. Current customer journey (As-Is reference)

How an SME gets working capital. Use it as a starting point: Check it against your own research and draw your own As-Is and To-Be business flows (deliverable 3). It is not a required design. Your MVP mainly covers stages 2 to 5 (Analyze, Forecast, Evaluate, Recommend); stage 1 events are inputs, and stages 6 to 9 may appear in your roadmap.

|Stage|What the customer does|Difficulties today|
|---|---|---|
|1. Trigger|Wins an order or tender; a supplier asks for a deposit; peak season approaches.|The cash gap is often noticed late, close to the payment date.|
|2. Need sizing|Estimates the amount by hand, then asks the RM or an in-house accountant.|No cash-flow forecast; amount and timing are estimated by hand.|
|3. Option search|Branch visits, websites, friends, informal lenders, supplier credit.|Options are scattered and hard to compare on cost, speed and eligibility.|
|4. Recommendatio n|The RM proposes the products at hand.|Proposals lean towards collateral- based loans, mainly because of the bank’s risk appetite and capital rules (losses are lower when a loan is secured). Better-fitting products may not be offered.|

|Stage|What the customer does|Difficulties today|
|---|---|---|
|5. Credit file|Collects legal documents, financial statements, tax filings, contracts, e-invoices and collateral papers.|Requirements differ by product; files go back and forth for missing documents; several branch trips.|
|6. Appraisal and approval|RM and credit appraisal, CIC check, site visit.|Waiting time and little visibility of progress.|
|7. Disbursement|Signs contracts; provides proof of use (invoices, supplier contracts).|Funds may arrive after the critical payment date.|
|8. Monitoring and repayment|Reminders and use-of-funds checks.|Manual follow-up.|
|9. Renewal and growth|Annual limit review.|The review restarts much of the process.|

## Banking practice notes

- The bank already sees account cash flows, e-invoices, contracts and existing repayment schedules. An agent can flag a coming need from these signals instead of waiting for the customer to ask.
- Banks usually set a working-capital limit from the business plan: need = operating costs ÷ working-capital turnover, minus the owner’s contribution and other funding. A weekly cash- flow forecast is more convincing to appraisers when it is reconciled with this method.
- Repayments of principal and interest on current loans are cash outflows. Check that your cash view includes them, or the need and repayment capacity will be wrong.
- A working-capital loan should match the cash conversion cycle (from paying out to collecting cash) and name its repayment source: which receivable, order or harvest, and when.
- Alternatives to hard collateral: pledged receivables, assets formed from the loan, the buyer’s confirmation of receivables, a guarantee from the SME Credit Guarantee Fund, or assignment of receivables.
- The credit file under Circular 39/2016/TT-NHNN: legal documents, plan for using the funds, financial position, repayment source and collateral, plus KYC and anti-money-laundering checks. Separating what the bank can fetch itself (statements, e-invoices, CIC) from what the customer must supply cuts the back-and-forth.
Page 10

- Before appraisal, check the CIC debt group, debt at other lenders, overdue debt and compliance with covenants on existing loans. Debt group 2 or worse rules out many products.
- Loans are normally paid straight to the beneficiary (for example the supplier) against documents. Preparing proof of use and beneficiary details shortens this step.
- After disbursement, early warning (falling account inflows, overdue receivables, buyers paying late) helps the bank control credit quality.
- The bank values a loan on risk-adjusted profit: net interest income and fees, minus cost of funds, operating cost and expected loss (PD × LGD × EAD), not on loan growth alone.
- Household businesses often have no financial statements. Alternative data such as account flows, e-invoices and tax declarations based on actual revenue can support the assessment; explain how your agent judges a business without statements.
- Say at which steps the agent helps the RM (credit proposal, business plan, document checklist). The RM stays responsible for the advice, and the agent’s output is not a credit appraisal conclusion.
