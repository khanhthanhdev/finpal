# Business Flow Diagram: As-Is and To-Be

Product: Finpal, a working-capital advisory assistant for relationship managers (RMs). This is Deliverable 3, and it is embedded in section 3 of the BRD. Updated: 23/12/2026. Rule set: `RULE_SET_VERSION 0.7.0`.

The first line of each step names its lane, meaning who does the work, and the colour shows the same lane: Customer, RM, AI agent, Rule engine or Credit appraisal. The colours show where AI works and where people review.

| Colour | Lane | Meaning |
|---|---|---|
| White | Customer | SME owner or accountant |
| Orange, thick border | RM, Credit appraisal | A person reviews or decides |
| Purple | AI agent | A language model writes the wording and sees masked data only |
| Blue | Rule engine | Deterministic rules compute every figure and record the evidence |
| Light red | (As-Is) | Pain point listed in Appendix C |
| Grey, dashed | | Outside the MVP, on the roadmap |

Rendered images: [business-flow-as-is.png](business-flow-as-is.png) and [business-flow-to-be.png](business-flow-to-be.png), each with an `.svg` file of the same name. To render again, run `bunx @mermaid-js/mermaid-cli -i <file>.mmd -o <file>.png -s 2 -b white`. On Windows, add `-p` with a puppeteer configuration that points to Edge.

## 1. As-Is: the journey today (Appendix C of the brief)

There is no AI and no rule engine. The RM looks up by hand the data the bank already holds.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
---
flowchart TB
    classDef pain fill:#fde8e8,stroke:#c0392b,stroke-width:2px,color:#000
    classDef human fill:#fff4e0,stroke:#e67e22,stroke-width:3px,color:#000
    classDef cust fill:#ffffff,stroke:#555,stroke-width:1px,color:#000
    classDef sys fill:#eeeeee,stroke:#777,color:#000

    A1["<b>Customer</b><br/>1. Trigger: an order is won, a supplier<br/>asks for a deposit, peak season starts"]:::cust
    A2["<b>Customer</b><br/>2. Estimates the shortfall by hand<br/>⚠ no cash flow forecast, gap seen late"]:::pain
    A3["<b>Customer</b><br/>3. Looks for options: branch, website,<br/>contacts, informal loans, supplier credit<br/>⚠ cost, speed and conditions are hard to compare"]:::pain
    R4["<b>RM</b><br/>4. Proposes an available product<br/>⚠ leans towards secured loans"]:::pain
    SYS["<b>Existing systems</b><br/>bank statements, e-invoices, CIC<br/>RM looks up each source separately"]:::sys
    A5["<b>Customer + RM</b><br/>5. Gather documents, write the proposal by hand<br/>⚠ requirements differ by product, files go back and forth"]:::pain
    T6{"<b>Credit appraisal</b><br/>6. Appraisal, CIC check,<br/>site visit, approval<br/>⚠ long wait, no view of progress"}:::human
    A7["<b>Customer + Credit appraisal</b><br/>7. Sign contract, submit documents, disburse<br/>⚠ money may arrive after the critical payment date"]:::pain
    R8["<b>RM</b><br/>8. Monitors and sends reminders by hand"]:::pain
    R9["<b>RM</b><br/>9. Annual limit review<br/>⚠ redone almost from the start"]:::pain

    A1 --> A2 --> A3 --> R4 --> A5 --> T6
    SYS -. "manual lookup" .-> A5
    T6 -- "documents missing: go back" --> A5
    T6 -- "approved" --> A7 --> R8 --> R9
    R9 -. "next year" .-> A2
```

| Step | Difficulty today (Appendix C) |
|---|---|
| 1. Trigger | The cash gap is usually noticed late, close to the payment date. |
| 2. Estimate the need | There is no cash flow forecast; the amount and timing are estimated by hand. |
| 3. Look for options | Options are scattered, and their cost, speed and conditions are hard to compare. |
| 4. Proposal | The RM proposes an available product and leans towards secured loans; a better-suited product may not be mentioned. |
| 5. Application file | Requirements differ by product, files go back and forth because documents are missing, and the customer visits the branch several times. |
| 6. Appraisal | The wait is long and the customer cannot see progress. |
| 7. Disbursement | Money may arrive after the critical payment date. |
| 8–9. Monitoring and renewal | Monitoring is manual, and the limit review starts again from the beginning. |

## 2. To-Be: the journey with Finpal (the MVP covers steps 2–5)

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
---
flowchart TB
    classDef ai fill:#efe3fb,stroke:#7d3c98,stroke-width:2px,color:#000
    classDef human fill:#fff4e0,stroke:#e67e22,stroke-width:3px,color:#000
    classDef engine fill:#e3f1fb,stroke:#2471a3,stroke-width:2px,color:#000
    classDef out fill:#f4f4f4,stroke:#999,stroke-dasharray:5 5,color:#555
    classDef cust fill:#ffffff,stroke:#555,stroke-width:1px,color:#000

    K1["<b>Customer</b><br/>Trigger: order, supplier deposit, season"]:::cust
    R1["<b>Customer or RM</b><br/>Customer consents to the CIC check and data use (give_consent),<br/>or RM records consent given outside the system (record_consent)"]:::human
    E1["<b>Rule engine</b><br/>C01–C04: 26-week balance, actual deficit,<br/>safety buffer, funding need"]:::engine
    E2["<b>Rule engine</b><br/>E01a–E10: the 10 conditions of Appendix A<br/>P01–P10: amount, cost, timing, documents, risks"]:::engine
    E3["<b>Rule engine</b><br/>N01–N03: actions that need no loan<br/>D01–D07: conclusion · V01: VPBank alternative<br/>H01–H03: processing deadline, handoff, main plan<br/>each rule records one evidence entry"]:::engine
    G1["<b>AI agent: drafting</b><br/>explains the engine's results;<br/>every figure is a {{evidence_id.field}} placeholder"]:::ai
    O1{"<b>Rule engine</b><br/>O01–O08, O10, O11 check the draft"}:::engine
    G2["<b>Rule engine: template</b><br/>deterministic text after 2 failed drafts;<br/>if the template fails, the RM gets the tables"]:::engine
    R2["<b>RM: human reviewer</b><br/>Reads the draft beside the tables and evidence ledger"]:::human
    QA["<b>AI agent: Q&A assistant</b><br/>explains; asks the engine to run N01/N02 what-ifs<br/>seen by RM and appraisal only, conclusion unchanged"]:::ai
    R3{"<b>RM decides</b>"}:::human
    T0["<b>Credit appraisal</b><br/>Records an opinion on the draft (record_opinion);<br/>does not block approval, hidden from the customer"]:::human
    R4["<b>RM</b><br/>Sends the approved advice (send) with a version number"]:::human
    K2["<b>Customer</b><br/>Reads the advice the RM sent, marks documents,<br/>notice: this is not a credit decision"]:::cust
    R5["<b>RM</b><br/>Verifies documents, records the response ETA and partner replies;<br/>H01, H02, H03 rerun in separate evidence ledgers<br/>(possible once the engine has run)"]:::human
    T1["<b>RM → Credit appraisal</b><br/>All three H02 conditions met: export the handoff package (hand_off)"]:::human
    T2["<b>Credit appraisal: outside the MVP</b><br/>Appraisal, real CIC check, approval, disbursement"]:::out

    K1 --> R1
    R1 -- "both consents given" --> E1 --> E2 --> E3 --> G1 --> O1
    O1 -- "first failure: redraft" --> G1
    O1 -- "second failure" --> G2
    G2 --> R2
    O1 -- "all ten rules passed" --> R2
    R2 <--> QA
    R2 --> R3
    T0 -. "opinion" .-> R3
    R3 -- "approve (an RM edit must also pass the O rules)" --> R4 --> K2
    R3 -- "return with a comment" --> G1
    R3 -- "close the case with a reason" --> X(("Closed"))
    K2 --> R5 --> T1 -.-> T2
    R5 -- "main plan changed: RM returns or reopens for a redraft" --> G1
```

### Who does what in the To-Be flow

| Step | Lane | Work | Control |
|---|---|---|---|
| Consent | Customer or RM (person) | The customer consents to the CIC check and data use, or the RM records consent given outside the system together with its channel | Without consent the engine and the agent do not run; a refused attempt is still logged |
| Calculation | Rule engine | C → E → P → N → D → V → H; each rule records one evidence entry | The same data and rule version give the same result; changing a parameter requires a new `RULE_SET_VERSION` |
| Drafting | AI agent | Writes the explanation; the engine decides the conclusion and the product | Sees masked data only; every figure is a placeholder |
| Checking | Rule engine | O01–O08, O10 and O11 run on every draft | A failed draft is written again; after 2 failures the template writes it; if the template fails, the RM gets the engine's tables |
| Review | RM (person) | Approves, edits, returns with a comment, or closes; sending to the customer is a separate step after approval | Only the RM role can approve and send; an RM edit must also pass all ten rules; each send has a version number |
| Q&A and what-if | RM, AI agent, Rule engine | The RM asks; the engine reruns N01/N02 with the RM's assumptions in a separate ledger | The answer must pass O01, O02, O04, O06, O08 and O09; the decision, the draft and the customer's screen do not change |
| Customer view | Customer | Sees only their own case, after the RM approves and sends | Notice: this is advice, not a credit decision |
| Follow-up and handoff | RM (person), Rule engine | The RM verifies documents, records the ETA and partner replies, and exports the handoff package | H01, H02 and H03 rerun in separate ledgers; handoff is possible only when H02 finds all three conditions met |
| Appraisal | Credit appraisal | In the MVP: reads the case, the audit log and the handoff package, and records an opinion before the RM approves. Real appraisal belongs to a later phase | The agent's output is not an appraisal conclusion |
