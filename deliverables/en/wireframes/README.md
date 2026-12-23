# Wireframe / UI mockup: main screens of the advisory journey

Deliverable 5 (section 8 of `Problem.md`). Every image below was captured on 23/12/2026 from the running Finpal build; none is a drawing. The build is commit `e41e437`, rule set 0.7.0, in Edge at a width of 1440 pixels. The drafting agent and the assistant run in mock mode (`H4B_LLM=mock`) so that a new capture gives the same content; the live version uses DeepSeek V4.1 Flash. Business names are hidden with `H4B_HIDE_NAMES=true`, so the screens show "Doanh nghiệp SME0009" (Business SME0009) instead of a simulated name. [wireframes.pdf](wireframes.pdf) contains all images with their captions.

The interface is in Vietnamese because its users are Vietnamese RMs and business owners. The captions give the English meaning of the labels they quote.

Screens 03 to 12 and 16 to 18 follow one working session on case SME0009: record consent, view the engine's results, read and edit the draft, ask the assistant, approve, send, and the customer reads the advice. Three other cases are shown for comparison: SME0007 (D02, should not borrow now), SME1091 (VPBank products only) and SME0071 (the customer consents on their own portal).

**The work is divided among three parties:**

- **The rule engine** (Python, deterministic) computes every figure, threshold and conclusion. Each result is an evidence entry `EV-…` that records the rule, rule set version and inputs.
- **AI** (the drafting agent and the Q&A assistant) only explains the engine's results in words. AI writes placeholders `{{EV-….field}}` and the software replaces them with engine figures. Every draft must pass 10 check rules: O01 to O08, O10 and O11.
- **People** decide. The customer consents to data use, or the RM records consent signed outside the system. The RM edits, returns, approves and then sends. The customer sees only what the RM has sent. Approval here means approval of the advice, not a credit decision.

---

## 01. Sign in with an access code

![Sign in](01-dang-nhap.png)

- **User:** RM, credit appraisal officer, customer (demo version).
- **What the user does:** enters the shared demo access code, then chooses a simulated user. A business without an account creates one with its tax code.
- **AI and people:** no AI. The API returns the role and the interface does not decide permissions; every later step is logged under the right person and role.

## 02. The RM's case list

![Case list](02-danh-sach-ho-so.png)

- **User:** RM.
- **What the user does:** sees how many cases need urgent handling, how many are not advised to borrow, and how many tasks wait by type (advice awaiting approval, buyer's reply, credit response date, supplier's reply). The table lists each case with its conclusion, state, next task and processing deadline, and can be searched, filtered and sorted. The RM also opens a new case by its code. The image was captured at the end of the session, so there are 14 cases, including 10 sample cases. Many deadlines are marked "Quá hạn" (overdue) because the data date is 03/12/2026 while urgency is counted from the real date of capture.
- **AI and people:** no AI. The next task is assembled from fixed patterns using engine results; the RM chooses which case to handle.

## 03. The RM records consent signed outside the system

![Recording consent](03-sme0009-dong-y.png)

- **User:** RM.
- **What the user does:** ticks two mandatory items (CIC check; use of account, receivable, payable and invoice data) and one optional item (tax returns and e-invoices), then selects the channel through which the customer consented: paper or phone. A customer with an account consents on screen 19.
- **AI and people:** a person decides. Without consent the engine does not run and AI receives no data.

## 04. SME0009: overview and 26-week cash flow

Overview (Tổng quan), the first screen the RM sees in a case:

![Case overview](04-sme0009-tong-quan.png)

Analysis (Phân tích), Cash flow forecast (Dự báo dòng tiền):

![26-week cash flow](04b-sme0009-dong-tien.png)

- **User:** RM.
- **What the user does:** reads the conclusion (a funding option is proposed: P-MB-WC, VND 5,306,000,000), three tasks with deadlines, and four indicators: largest expected shortfall, cash buffer, expected funding need, first week of shortfall. The chart shows a negative balance from week 4 to week 20; the dashed line is the balance if the supplier extends payment. "Xem căn cứ" (view evidence) opens the evidence of a figure.
- **AI and people:** the engine computes all figures, the chart and the conclusion. AI takes no part in these two screens.

## 05. Comparison of all funding options

![Option comparison](05-so-sanh-phuong-an.png)

- **User:** RM.
- **What the user does:** opens "Xem tất cả phương án" (view all options) at the bottom of screen 06 to compare five eligible products. Each card shows the amount and coverage of the need, cost, estimated disbursement date and whether it meets the payment deadline, time in use, collateral, repayment source, risk flags and documents (✓ on file, ✗ needed, ? no information). The nearest VPBank option follows, which costs VND 38,499,755 more than the proposed one, and then nine products that do not meet the conditions.
- **AI and people:** the engine filters products under Appendix A (E rules), computes costs and ranks options (P rules), and selects the VPBank option (V01). AI does not choose products.

## 06. Actions without a loan and the first two options

![Actions without a loan](06-phi-tin-dung-vpbank.png)

- **User:** RM.
- **What the user does:** considers actions that reduce the funding need before borrowing. For SME0009, if the supplier extends invoice AP-SME0009-0037 to 24/01/2027, the need falls to VND 4,806,000,000. The RM contacts the partner and records whether it agrees or declines. Below is a table that compares the proposed option with the nearest VPBank option; the right column names the payment the loan is used for.
- **AI and people:** the engine computes the effect of each action (N rules). An action counts only after the partner agrees, and the RM records that agreement.

## 07. Case documents

![Documents](07-ho-so-giay-to.png)

- **User:** RM.
- **What the user does:** views the seven documents of the proposed option: three on file, two needed (tax returns and 12-month account statements) and two not verified. The RM requests missing documents and records whether each one is valid. The demo does not accept uploaded files.
- **AI and people:** no AI. Statuses come from the data and the log; the RM decides what to request.

## 08. The agent's draft and the 10 check rules

![Draft and O checks](08-ban-nhap-kiem-tra-O.png)

- **User:** RM.
- **What the user does:** reads the draft in four sections: why the business is short of cash, the recommended loan, cost and repayment source, and what to do. Coloured figures open their evidence. The right column shows three steps, Soạn (draft), Duyệt (approve) and Gửi (send), with buttons to approve, edit, return the draft or close the case. The panel "Kiểm tra nội dung" (content check) lists each rule and its result.
- **AI and people:** the agent writes the wording. The software, not AI, runs the O rules. A failed draft is written again; after two failed drafts the system uses the template, and shows only the tables if the template also fails. The RM decides whether to approve, edit or return.

## 09. Evidence for a figure

![Evidence](09-bang-chung.png)

- **User:** RM.
- **What the user does:** clicks a figure in the draft to open entry `EV-SME0009-C02`: the result of rule C02 (lowest balance, its week, negative stretch, actual deficit), its inputs from C01, rule set 0.7.0 and data date 03/12/2026.
- **AI and people:** the engine records the evidence. The RM can trace every figure AI mentions to the rule and data that produced it.

## 10. The RM edits the draft

![Editing the draft](10-rm-sua-ban-nhap.png)

- **User:** RM.
- **What the user does:** clicks "Chỉnh sửa bản tư vấn" (edit advice) to open the raw draft with its `{{EV-…}}` codes, and adds a sentence asking the customer for a list of receivables and payables. The RM can approve the edited version or discard the edits; in this session the RM discarded them, so the log on screen 16 records approval of the original draft.
- **AI and people:** a person rewrites the wording, and the edited version must pass the same O rules as AI's version. A figure typed by hand without evidence is blocked at approval.

## 11. Asking the assistant, with a what-if scenario

![Asking the assistant](11-hoi-tro-ly-what-if.png)

- **User:** RM. Customers have no assistant.
- **What the user does:** asks "Nếu nhà cung cấp gia hạn 60 ngày thì sao?" (What if the supplier extends by 60 days?). The engine reruns N01 with 60 days: the need goes from VND 5,306,000,000 to VND 4,632,000,000. The scenario is labelled as reference only and does not change the conclusion. The RM can also select figures on the case screen and ask about them.
- **AI and people:** AI interprets the question and writes the answer; the engine computes the scenario's figures. Business name, tax code and account number are masked before the question reaches the model.

## 12. Approve, then send, and only then the customer sees it

The RM has approved but not yet sent:

![Approved, not sent](12a-sme0009-rm-da-duyet.png)

At that moment the customer does not see the advice:

![Customer before sending](12-khach-truoc-khi-gui.png)

After the RM clicks "Gửi bản tư vấn" (send advice):

![Customer after sending](12b-khach-hang-sme0009.png)

- **User:** RM (first image), customer SME0009 (other two).
- **What the user does:** the RM approves the content, then sends it in a separate step, or reopens the case. Before that, the customer sees only progress and tasks: report documents already held, set a date for others, and optionally state an estimated funding need. After the RM sends, the customer reads the conclusion, product, amount, expected funds date and explanation. The screen also states that the expected funds date, counted from the data date of 03/12/2026, has passed, and tells the customer to contact the RM for a new date.
- **AI and people:** the customer sees only content the RM has approved and sent, without internal evidence or the assistant. The screen states that this is advice, not a credit decision, and that the bank decides on lending after appraising the application.

## 13. SME0007: borrowing is not advised

Overview:

![SME0007 overview](13-sme0007-khong-vay.png)

Advice:

![SME0007 advice](13b-sme0007-ban-tu-van.png)

- **User:** RM.
- **What the user does:** reads the D02 conclusion: a prolonged shortfall with no repayment source identified. The draft states negative net cash flow from week 1 to week 8 and costs that exceed income by VND 229,490,000 a month, then suggests raising the margin and reducing operating costs.
- **AI and people:** the engine decides D02. Rule O02 blocks a draft whose conclusion differs from D02 or that advises a loan product named by code, for example "Nên vay P-VCB-OD" (should borrow P-VCB-OD). The RM reads the draft before approving.

## 14. SME1091: VPBank products only

![SME1091 VPBank only](14-sme1091-chi-vpbank.png)

- **User:** RM.
- **What the user does:** views the proposal for domestic factoring (P-VPB-FACT, VND 4,035,000,000), repaid from receivable AR-SME1091-0061. The case has two actions without a loan; if the buyer agrees to pay early, the need falls to VND 0. The comparison table contains VPBank products only.
- **AI and people:** the engine applies the advisory scope when filtering products; rule O02 blocks a draft that mentions a product code outside the scope.

## 15. SME0071: the customer reads the advice

![Customer SME0071](15-khach-hang-sme0071.png)

- **User:** customer SME0071.
- **What the user does:** reads the advice the RM has sent: a secured overdraft from Vietcombank for VND 1,719,000,000. The advice states that if the supplier agrees to extend the invoice, the business does not need to borrow and the loan is only a fallback.
- **AI and people:** AI writes, the RM approves and sends, the customer reads. The customer can withdraw consent to data use on this page.

## 16. Audit log

![Audit log](16-nhat-ky-kiem-toan.png)

- **User:** RM and credit appraisal officer.
- **What the user does:** views the nine events of SME0009 in order: consent recorded, engine run, AI draft submitted, draft passed the checks, two questions to the assistant and one what-if scenario, RM approval, RM sending. Each event has its time, actor and state before and after. The log can be filtered by user actions and automatic updates.
- **AI and people:** the log is append-only and separates who did what, so it shows that the RM approved and sent the advice.

## 17. Whether funds arrive before the payment deadline

![Payment deadline](17-han-thanh-toan.png)

- **User:** RM.
- **What the user does:** sees the latest date on which the credit department can respond for money to arrive by the payment deadline of 25/12/2026: 15/12/2026, because the product needs 10 days to disburse. The RM records the expected response date and the next follow-up date. While there is no response date, the screen shows "Chưa xác định được khả năng kịp hạn" (cannot yet determine whether the deadline will be met). The engine counts from the data date 03/12/2026; only the marker "Hôm nay" (today) is the real date of capture, and the screen warns that the expected funds date has passed.
- **AI and people:** the engine computes the dates (H01). The RM asks the credit department and records its answer.

## 18. Conditions for handoff to appraisal

![Handoff conditions](18-chuyen-tham-dinh.png)

- **User:** RM.
- **What the user does:** sees that the case is at the second of three intake steps and what is missing for the handoff. For SME0009, a suitable option exists; the repayment source has no supporting documents and the mandatory documents are incomplete.
- **AI and people:** the engine checks the three conditions (H02). A handoff sends an information package; the bank's appraisal department appraises the case and makes the credit decision.

## 19. The customer consents to data use

![Customer consent](19-khach-tu-dong-y.png)

- **User:** customer SME0071.
- **What the user does:** chooses which types of data the bank may use: two mandatory items and one optional item. The customer can also state an estimated funding need for the RM's reference; the engine does not use it.
- **AI and people:** the customer decides and can withdraw at any time. Each consent or withdrawal is logged with its time.
