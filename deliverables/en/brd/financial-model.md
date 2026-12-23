# Financial model: summary of three scenarios

File: [financial-model.xlsx](financial-model.xlsx). Prepared: 15/12/2026. Unit: **VND million**. The figures below were read from the file after LibreOffice recalculated every formula (264 formulas, 0 errors).

## Method

- **Benefit** = cases handled with the tool × RM hours saved per case × cost of one RM hour.
  - Cases handled with the tool in year t = 200,000 VPBank SME customers × share with a working-capital case × 1 case a year × adoption rate in year t.
  - Cost of one RM hour = VND 33.23 million a month × 12 / 1,760 hours = **VND 0.2266 million an hour** (about VND 226,600).
  - Hours saved are RM capacity released to serve more customers, valued at the hourly cost; they are not staff cuts.
- **CapEx** in year 0: the team that builds the production version, integration with real systems, model validation and RM training.
- **OpEx** each year: operations team, infrastructure, model calls by number of cases, governance of rules and parameters.
- **NPV** = −CapEx + Σ (benefit − OpEx)ₜ / 1.12ᵗ, t = 1..3.
- **ROI** = NPV / present value of total costs (CapEx + OpEx). The `NPV_ROI` sheet also gives a simple ROI without discounting.
- **Additional income** for the bank is not counted (set to 0), because the team has no dated public source for the loan conversion rate.

## Parameters by scenario

| Parameter | Low | Base | High | Source |
|---|---|---|---|---|
| VPBank SME customers | 200,000 | 200,000 | 200,000 | VPBank Annual Report 2025 (M8) |
| Share with a working-capital case each year | 15% | 20.5% | 25% | Base: FiinGroup 08/2026, 20.5% of SMEs have a loan (M1, proxy). Low/High: Assumption |
| Target cases a year | 30,000 | 41,000 | 50,000 | Computed |
| Adoption in year 1 / 2 / 3 | 20% / 50% / 80% | 20% / 50% / 80% | 20% / 50% / 80% | Appendix B |
| As-Is RM hours per case | 8 | 8 | 8 | Assumption |
| RM hours saved per case | 2 | 3 | 4 | Assumption (Base 37.5%, compared with DBS ≥ 30%, M12) |
| Average monthly income per employee | 33.23 | 33.23 | 33.23 | VPBank Annual Report 2025, notes to the financial statements (M8) |
| Hours per FTE, discount rate, period | 1,760; 12%; 3 years | same as Low | same as Low | Appendix B |
| Cost overrun factor (CapEx, OpEx) | 1.25 | 1.00 | 0.90 | Assumption |

## Results

| Item | Low | Base | High |
|---|---:|---:|---:|
| CapEx (year 0) | 6,200 | 4,960 | 4,464 |
| OpEx in year 1 / 2 / 3 | 4,025 / 4,138 / 4,250 | 3,242 / 3,365 / 3,488 | 2,934 / 3,069 / 3,204 |
| Benefit in year 1 / 2 / 3 | 2,719 / 6,797 / 10,875 | 5,574 / 13,934 / 22,294 | 9,063 / 22,657 / 36,251 |
| Total RM hours saved over 3 years | 90,000 | 184,500 | 300,000 |
| FTE equivalent in year 3 | 27.3 | 55.9 | 90.9 |
| **NPV (12%, 3 years)** | **−530** | **18,933** | **40,146** |
| **ROI (NPV / PV of costs)** | **−3.3%** | **145.4%** | **339.9%** |
| Simple ROI, undiscounted | 9.6% | 177.7% | 397.2% |
| Year cumulative cash flow (undiscounted) turns positive | 3 | 2 | 1 |

## Reading the results

- **Base**: the project pays back in year 2 and gives an NPV of about VND 18.9 billion after 3 years, equivalent to releasing about 56 RM FTEs in year 3.
- **Low**: with only 2 hours saved per case, a 15% target share and costs 25% over plan, the NPV is slightly negative (−VND 0.53 billion). The project depends mainly on the RM hours actually saved; this is the first figure to measure in a pilot.
- **High**: the project pays back in year 1.
- The model is conservative in two respects: the hourly cost uses the average income across the whole bank (RMs usually earn more) without costs beyond income, and interest or fees from additional loans are not counted.
- Benefits for customers (revenue kept, lower funding costs when a cheaper option or no loan is chosen) are not converted into money in this model.

## Checks performed

- The workbook was built with openpyxl and every result is a formula that refers to the `Assumptions` sheet. It was recalculated in LibreOffice and read back with openpyxl `data_only=True`: 264 formulas, 0 errors, 0 empty cells.
- Manual check of the Base scenario in year 1: 41,000 × 20% × 3 hours = 24,600 hours; × 0.226568 = 5,573.6 million, which matches cell `Benefits!F12`.
