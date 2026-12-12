# SafetyFlow

SafetyFlow is a voice-first prototype for checking banking messages and activity in India. A user sees a simulated suspicious bank SMS next to a sample bank statement, picks a transaction, and asks about it by voice or text. SafetyFlow shows **which details of the SMS and the transaction triggered a warning**, then walks the user through a "pause and verify" moment, safe next steps and official Indian reporting channels.

It gives **warnings, not fraud verdicts**. Everything is fictional, and nothing connects to a real bank, phone inbox or payment network.

## The data

- **Statement:** a public, synthetic sample statement for "Meridian Urban Bank" (account holder "Ananya Kapoor", Feb–Mar 2026, 20 rows of UPI, NEFT, IMPS, card, ATM and SIP activity). It comes from [AyonPal/bank-statement-pdf-parser](https://github.com/AyonPal/bank-statement-pdf-parser) under the MIT license. The files are copied **unmodified** into [`data/source/`](data/source/), with provenance and checksums in [`data/source/SOURCE.md`](data/source/SOURCE.md).
- **Scenario:** [`data/demo-scenario.json`](data/demo-scenario.json) adds the simulated KYC SMS and **one** clearly labelled demo transaction: a ₹9,800 UPI debit to `kycupdate.desk@ybl`, 44 minutes after the SMS. It's shown as "Added for demo" everywhere.
- The app checks the running balance on every load ("Balance check: passed ✓"). The tests also confirm that the source totals match the source PDF (opening ₹31,842.10 → closing ₹1,05,412.10).

## Demo journey

1. **Statement:** 21 transactions, newest first. Tap any one to select it.
2. **SMS:** "Your Meridian Urban Bank a/c XX1067 will be BLOCKED today due to pending KYC. Update now: meridian-kyc-update.help". The link is plain text and can't be clicked.
3. **Ask:** dictate with Wispr Flow into the question box, tap the mic, or use a prompt chip.
4. **Evidence:** each warning sign names the exact field that triggered it (payee name, UPI ID, time gap, amount compared with typical spending, SMS link and sender) and has a **Show in SMS / Show in statement / Show both** button that highlights it.
5. **Pause and verify:** numbered safe next steps, plus reporting through your bank, **1930**, **cybercrime.gov.in** and **Chakshu (Sanchar Saathi)**.

Regular transactions (salary, SIP, rent, card spends) come back with **no warning signs**, so the tool doesn't flag everything. If the user says they clicked the link or shared an OTP, the answer switches to **Act now**.

The script for the demo video and the pitch are in [`docs/DEMO.md`](docs/DEMO.md).

## Voice input

- **Wispr Flow (primary):** an external speech-to-text app that types into the focused field. Click the question box, dictate, check the words, then press **Ask SafetyFlow**. The app needs no setup for this.
- **Browser mic (fallback):** the mic button uses the browser's built-in Web Speech API (`en-IN`). It works best in Chrome or Edge. The browser asks for microphone permission, and speech is processed by the browser vendor's service.

Answers are shown as text.

## Run locally

No build step, dependencies or API keys. The app loads its data with `fetch`, so serve it over HTTP. Opening `demo.html` directly from disk won't work.

```bash
python -m http.server 8080
# open http://localhost:8080/demo.html
```

## Tests

Node 18+:

```bash
node --test tests/statement.test.js tests/safety-check.test.js
```

The tests cover: the source files are unchanged (checksums), the CSV and JSON agree, totals match the PDF, the balance chain is consistent, only the demo debit gets a warning, the main demo line links SMS and payment, selection and amount matching work, the act-now escalation works, and answers are never verdicts and never ask for secrets.

## Project structure

| Path | Purpose |
|---|---|
| `index.html` | Project overview with a link to the interactive demo |
| `demo.html` | Interactive walkthrough: statement, SMS, question box, shortcuts |
| `safety-check.js` | Pure logic: parses the statement, checks the balance chain, finds warning signs per transaction, builds the answer |
| `app.js` | Loads data, renders the dashboard and pages, handles selection, voice and highlighting |
| `data/source/` | Unmodified public sample statement (JSON, CSV, PDF) + MIT license + provenance |
| `data/demo-scenario.json` | Simulated SMS, the one added demo transaction, account header |
| `ui.css` | The whole design system: passbook-and-phone layout, tokens, evidence thread, responsive and reduced-motion rules |
| `fonts/` | Mukta (Ek Type, SIL OFL), self-hosted so the demo works offline; covers Latin and Devanagari |
| `tests/` | Node tests |
| `docs/DEMO.md` | Demo video script and pitch |

## Demo boundaries

- All names, balances, messages and transactions are fictional. "Meridian Urban Bank" is not a real bank.
- No real bank, SMS inbox, account or transfer is accessed or changed. Links in the simulated SMS are never opened.
- The app doesn't decide whether a transaction is fraud. It points out visible warning signs and recommends checking with the bank through independently verified official channels.
- The app never asks for, and you should never enter, real account numbers, passwords, PINs or OTPs.
- The only external links are official government portals (cybercrime.gov.in, sancharsaathi.gov.in) and the data source on GitHub.
