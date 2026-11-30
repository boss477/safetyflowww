# SafetyFlow

SafetyFlow is a voice-first financial-safety prototype for reviewing suspicious messages and sample bank activity. It uses fictional Indian banking data and is not connected to a real bank, phone inbox, or payment network.

## Phase 1 demo

- A fictional INR account with sample transactions.
- A simulated bank-impersonation/KYC SMS.
- A question box intended for speech-to-text dictation with Wispr Flow. Focus the box, dictate, review the transcript, then choose **Ask SafetyFlow**.
- A transparent, rule-based explanation of warning signs and practical safety steps.

Wispr Flow is an external dictation tool. This app does not contain a microphone speech-recognition SDK or a voice-speaking AI agent. Responses are text. The sample checks run locally in the browser and do not make real fraud determinations.

## Run locally

Open `index.html` directly or serve this directory on localhost, for example:

```powershell
python -m http.server 8080
```

## Demo boundaries

- All names, balances, messages, and transactions are fictional.
- No real bank, SMS inbox, account, or transfer is accessed or changed.
- The app does not classify real transactions as fraud. It points out visible warning signals and recommends checking with the bank through independently verified official channels.
- Never enter real account information, passwords, PINs, or OTPs.
