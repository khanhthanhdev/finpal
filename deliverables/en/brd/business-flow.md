# Business Flow Diagram: As-Is and To-Be

| Item | Content |
|---|---|
| Product | Finpal, a working-capital advisory assistant for relationship managers (RMs) |
| Deliverable | 3, Business Flow Diagram. Section 3 of the BRD uses the same three diagrams |
| Updated | 23/12/2026, rule set 0.7.0 |
| Image files | `business-flow-as-is-wide.png`, `business-flow-to-be-1.png`, `business-flow-to-be-2.png` |

The first line of each box names who does the work. The colour shows whether that is a person, AI or the rule engine, so a reader can see where AI writes and where a person reviews.

| Colour | Who | Meaning |
|---|---|---|
| White | Customer | The SME owner or accountant |
| Orange | RM, credit appraisal | A person reviews or decides |
| Purple | AI agent | A language model writes the wording and sees masked data only |
| Blue | Rule engine | Fixed rules compute every figure and record the evidence |
| Red | As-Is only | A pain point listed in Appendix C of the brief |
| Grey, dashed | To-Be only | Outside the MVP |

## 1. As-Is: the journey today

The current process follows Appendix C of the brief. It uses no AI and no rule engine, and the RM looks up by hand the data the bank already holds.

![As-Is diagram](business-flow-as-is-wide.png)

| Step | Difficulty today |
|---|---|
| 1. Trigger | The cash gap is usually noticed late, close to the payment date |
| 2. Estimate the need | There is no cash flow forecast; the amount and timing are estimated by hand |
| 3. Look for options | Options are scattered, and their cost, speed and conditions are hard to compare |
| 4. Proposal | The RM proposes an available product and leans towards secured loans; a better-suited product may not be mentioned |
| 5. Application file | Requirements differ by product, files go back and forth because documents are missing, and the customer visits the branch several times |
| 6. Appraisal | The wait is long and the customer cannot see progress |
| 7. Disbursement | Money may arrive after the critical payment date |
| 8–9. Monitoring and renewal | Monitoring is manual, and the limit review starts again almost from the beginning |

## 2. To-Be: the journey with Finpal

Finpal covers steps 2 to 5: analysis, forecast, assessment and advice. The first diagram runs from the trigger to a checked draft, and the second from the RM's review to the handoff.

![To-Be diagram, part 1](business-flow-to-be-1.png)

![To-Be diagram, part 2](business-flow-to-be-2.png)

## 3. Who does what in the To-Be process

| Step | Who | Work | Control |
|---|---|---|---|
| Consent | Customer or RM | The customer consents to the CIC check and data use, or the RM records consent given on paper or by phone | Without consent the engine and the agent do not run; a refused attempt is still logged |
| Calculation | Rule engine | Works out the cash flow, eligible products, costs, actions without a loan and the conclusion | Every result keeps its inputs as evidence. The same data and rule set give the same result |
| Drafting | AI agent | Explains the engine's results in Vietnamese or English | Sees masked data only, and types no figure |
| Checking | Rule engine | Runs ten O rules on every draft | After two failed drafts a template writes the text; if that fails too, the RM gets the engine's tables |
| Review | RM | Approves, edits, returns with a comment, or closes the case; sending is a separate step | Only an RM can approve and send, and an edited draft is checked again |
| Questions and what-ifs | RM, AI agent, rule engine | The RM asks; the engine recalculates with the RM's assumptions and AI explains the result | The conclusion, the draft and the customer's screen do not change |
| Reading the advice | Customer | Reads the advice after the RM sends it, and marks which documents are ready | A notice says that this is advice, not a credit decision |
| Follow-up and handoff | RM, rule engine | The RM verifies documents, records the credit team's reply date and the partner's answer, then hands the file over | Handoff is possible only when all three conditions of rule H02 are met |
| Appraisal | Credit appraisal | Reads the case and may record an opinion before the RM approves. The real appraisal and decision take place outside the MVP | The opinion does not block approval, and the customer does not see it |
