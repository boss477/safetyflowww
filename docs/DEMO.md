# SafetyFlow: demo video script and pitch

## Before recording

- Run `python -m http.server 8080` and open [http://localhost:8080/demo.html](http://localhost:8080/demo.html) in Chrome at 1440×900 or larger.
- Have Wispr Flow running. As a backup, the mic button and the prompt chips do the same thing.
- Start on **My accounts** with nothing selected. To reset, reload the page.

## Demo video (about 2 minutes)

| Time | On screen | Say |
|---|---|---|
| 0:00 | Dashboard | "Every day, people in India get messages like this: *your account will be blocked today, update KYC now.* SafetyFlow helps you pause and check before you act." |
| 0:12 | Point at the statement and the "Balance check: passed" note | "This is a public synthetic bank statement. Twenty real-looking UPI, NEFT, card and SIP entries. We added one transaction for the demo, and it's labelled." |
| 0:25 | Point at the SMS | "Here's the scare SMS. The link is shown but can't be clicked." |
| 0:32 | Tap the ₹9,800 *KYC Update Services* row; the "Asking about" chip appears | "I don't recognise this ₹9,800 payment, so I select it…" |
| 0:38 | Click the question box and **dictate with Wispr Flow**: "Is this message real? I don't recognise this transaction." Press **Ask SafetyFlow** | "…and just ask, in my own words." |
| 0:48 | Result: *This message and this payment look linked*, and a red thread draws from the payment to the SMS, labelled "44 minutes later" | "It's clear this is a warning, not a fraud verdict. Here's exactly what triggered it." |
| 0:55 | Scroll the signals | "Pressure and an unverified link in the SMS. A payee literally called *KYC Update Services*. Paid **44 minutes after the SMS**. A UPI ID that never appears anywhere else in two months, and ten times the usual UPI payment in this statement." |
| 1:10 | Click **Show the link** next to Timing | "One tap shows the evidence on the statement and the SMS." |
| 1:15 | Pause box, next steps, reporting cards | "Then a pause moment and safe next steps: don't tap the link, call the bank on the number on your card, report this payment with its UTR, and in India, 1930 and cybercrime.gov.in. Chakshu for the SMS." |
| 1:30 | Clear, select **Salary from Skyline Health Systems** (2 Mar), tap **Ask about this payment** | "It doesn't cry wolf. A salary credit seen every month comes back with no warning signs." |
| 1:42 | Suggestion "I already clicked the link", then Ask | "And if you've already clicked the link and shared an OTP, it switches to Act now, with the urgent steps first." |
| 1:52 | Sidebar → **Statement** page | "Everything comes from the statement file, and the source is credited right here." |
| 2:00 | End on dashboard | "SafetyFlow: your money, your call. Pause, check, then act." |

### Backup lines if voice fails
Use the prompt chips. They fill the same questions.

## Main scenarios (all tested)

| Ask | Selected | Expected |
|---|---|---|
| "Is this message real? I don't recognise this transaction." | none or ₹9,800 | "look linked" + evidence thread, 7 signals, 1930 + cybercrime + Chakshu |
| "This SMS says my account will be blocked… Is it real?" | none | "This message looks suspicious", Chakshu |
| "I don't recognise this transaction" | Salary 2 Mar | "No warning signs", no 1930 |
| "Is the 28500 rent payment normal?" | none | Auto-selects Apartment Rent → "worth a second look" (new payee, large) |
| "I clicked the KYC link and entered my OTP" | none | "Act now to protect your account" |

## Pitch (60 seconds)

**Problem.** Fake KYC and account-block messages are one of the most common ways people in India lose money. The moment of risk is short and stressful: a scary SMS, an unfamiliar debit, and no one to ask.

**What SafetyFlow does.** You speak your worry in your own words, with Wispr Flow or the mic. SafetyFlow lines the message up against your statement and shows you, field by field, why something looks wrong: the pressure wording, the look-alike link, a payee named "KYC Update Services", a payment 44 minutes after the SMS to a UPI ID you've never paid before. Then it slows you down, with a pause moment, safe next steps and the right Indian reporting channels: your bank, 1930, cybercrime.gov.in, Chakshu.

**Why it's trustworthy.** It explains, it doesn't decide. Every answer is labelled a warning, not a verdict, and normal activity like salary and SIPs comes back clean. It never asks for OTPs or PINs and never opens links. The demo runs on a public synthetic statement that we verify on load.

**What's next.** Hindi and regional-language dictation, read-aloud answers, letting a user share a real SMS on-device with consent, and working with banks on official verification.
