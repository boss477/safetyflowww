const questionInput = document.querySelector('#question');
const askForm = document.querySelector('#ask-form');
const result = document.querySelector('#result');
const reviewSms = document.querySelector('#review-sms');
const chips = document.querySelectorAll('[data-prompt]');
const voiceButton = document.querySelector('#voice-input');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer;
let listening = false;

if (SpeechRecognition) {
  recognizer = new SpeechRecognition();
  recognizer.lang = 'en-IN';
  recognizer.interimResults = true;
  recognizer.continuous = false;
  recognizer.onstart = () => {
    listening = true;
    voiceButton.classList.add('listening');
    voiceButton.setAttribute('aria-label', 'Stop speaking');
    questionInput.placeholder = 'Listening…';
  };
  recognizer.onresult = (event) => {
    questionInput.value = Array.from(event.results).map((entry) => entry[0].transcript).join('');
  };
  recognizer.onerror = (event) => {
    document.querySelector('#action-feedback').textContent = event.error === 'not-allowed'
      ? 'Microphone permission was blocked. Allow it in browser settings or dictate with Wispr Flow.'
      : 'Voice input did not finish. Try again or use Wispr Flow in the question box.';
  };
  recognizer.onend = () => {
    listening = false;
    voiceButton.classList.remove('listening');
    voiceButton.setAttribute('aria-label', 'Speak your question');
    questionInput.placeholder = 'Type a question or dictate with Wispr Flow…';
  };
}

voiceButton.addEventListener('click', () => {
  if (!recognizer) {
    document.querySelector('#action-feedback').textContent = 'Browser voice input is unavailable. Use Wispr Flow to dictate into this field.';
    questionInput.focus();
    return;
  }
  if (listening) recognizer.stop();
  else {
    try { recognizer.start(); }
    catch { document.querySelector('#action-feedback').textContent = 'Voice input is starting. Wait a moment, then try again.'; }
  }
});

function showCheck(question) {
  const text = question.toLowerCase();
  const asksAboutSms = /sms|message|kyc|blocked|link|text/.test(text);
  const asksAboutPayment = /payment|transaction|transfer|9800|9,800|upi|recogn|debit/.test(text);
  const signals = [];
  if (asksAboutSms || !asksAboutPayment) {
    signals.push('The message creates urgency by threatening to block the account today.');
    signals.push('It asks you to use a link on a domain that does not establish it belongs to a bank.');
    signals.push('The sender label “IND-BANK” alone does not prove who sent the SMS.');
  }
  if (asksAboutPayment) {
    signals.push('The sample statement shows a ₹9,800 UPI debit to rk-payments@upi yesterday evening.');
    signals.push('This demo cannot tell whether you authorized it; only you and your bank can confirm that.');
  }
  if (!asksAboutSms && !asksAboutPayment) {
    signals.push('I can compare your question with the sample KYC SMS and the fictional transactions shown above.');
  }
  result.innerHTML = '';
  const title = document.createElement('strong');
  title.textContent = asksAboutSms ? 'PAUSE AND VERIFY · MESSAGE LOOKS SUSPICIOUS' : asksAboutPayment ? 'TRANSACTION TO CHECK · NOT A FRAUD VERDICT' : 'SAFETY CHECK · REVIEW BEFORE YOU ACT';
  const intro = document.createElement('div');
  intro.textContent = asksAboutSms
    ? 'Treat this sample SMS as suspicious. A threat plus an unfamiliar KYC link is a reason to pause.'
    : asksAboutPayment
      ? 'The sample statement has a matching ₹9,800 debit. If you do not recognize it, contact your bank promptly using its official app, card, or website.'
      : 'I can help you review the sample data. I cannot verify a sender or decide whether a transaction is fraud.';
  const list = document.createElement('ul');
  signals.forEach((signal) => { const item = document.createElement('li'); item.textContent = signal; list.append(item); });
  const action = document.createElement('div');
  action.className = 'action';
  action.textContent = asksAboutSms
    ? 'Next: don’t tap the link or reply. Open your bank’s official app or call the number printed on your card. Never share an OTP, PIN, or password.'
    : asksAboutPayment
      ? 'Next: report an unrecognized transaction to your bank using an official channel. If money has been lost to cyber fraud, call India’s 1930 helpline.'
      : 'Next: verify through your bank’s official channel. Never use contact details or links supplied in a suspicious message.';
  result.append(title, intro, list, action);
  result.hidden = false;
  result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

askForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = questionInput.value.trim();
  if (!question) {
    questionInput.focus();
    questionInput.placeholder = 'Speak with Wispr Flow or type a question first…';
    return;
  }
  showCheck(question);
});

chips.forEach((chip) => chip.addEventListener('click', () => {
  questionInput.value = chip.dataset.prompt;
  questionInput.focus();
}));

reviewSms.addEventListener('click', () => {
  questionInput.value = 'This SMS says my account will be blocked unless I update KYC. Is it safe?';
  questionInput.focus();
  document.querySelector('.voice-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

document.querySelector('#all-transactions').addEventListener('click', () => {
  document.querySelector('#statement').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

document.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => {
  const feedback = document.querySelector('#action-feedback');
  if (feedback) feedback.textContent = button.dataset.action;
  if (button.textContent.toLowerCase().includes('scam safety')) {
    document.querySelector('#messages').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}));
