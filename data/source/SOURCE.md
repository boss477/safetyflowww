# Statement data source

The files in this folder are **unmodified copies** of a public, synthetic sample statement:

- Repository: https://github.com/AyonPal/bank-statement-pdf-parser
- Commit: `c781b5fd41126dedc124dd9e5bc80016038bea5b`
- Files: `samples/parsed/meridian-salary-account-feb-2026.{json,csv}` and `samples/pdfs/meridian-salary-account-feb-2026.pdf`
- License: MIT (see `LICENSE` in this folder)
- The source PDF says: *"This page is synthetic demo data for parser validation. It mimics a real statement layout while containing no real account holder data."* "Meridian Urban Bank" and "Ananya Kapoor" are fictional.

## Verified on 30 Nov 2026

| Check | Result |
|---|---|
| Rows | 20 (JSON and CSV match) |
| Period | 01-02-2026 to 31-03-2026 |
| Opening balance | ₹31,842.10 (matches PDF) |
| Total debits / credits | ₹1,18,860.00 / ₹1,92,430.00 |
| Closing balance | ₹1,05,412.10 (matches PDF) |
| Running balance chain | All 20 rows consistent |

SHA-256:

- `meridian-salary-account-feb-2026.json`: `6ad200088539569d49433f1f841970646c18231ecbea7508a2d11f4b90230a45`
- `meridian-salary-account-feb-2026.csv`: `474690fbd790e899b66d764ebf085f5b09fda1fa559ba482aac0ec48ba042478`

The account details (holder, account number, branch, opening/closing balance) come from the header of the source PDF.

## What SafetyFlow adds

The source statement has no suspicious activity, so the scam scenario lives in a separate file, `../demo-scenario.json`. It contains:

- the simulated SMS, and
- **one added transaction** (a ₹9,800 UPI debit on 30-03-2026), marked `"addedForDemo": true` and labelled "Added for demo" in the UI.

The source files are never edited. `tests/statement.test.js` checks the source totals and the balance chain, including the added row.
