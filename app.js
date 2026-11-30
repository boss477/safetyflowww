const questionInput = document.querySelector('#question');
const askForm = document.querySelector('#ask-form');
const result = document.querySelector('#result');
const reviewSms = document.querySelector('#review-sms');
const chips = document.querySelectorAll('[data-prompt]');
const routeView = document.querySelector('#route-view');
const dashboardParts = [...document.querySelectorAll('.welcome,.balance-grid,.content-grid,.dashboard-lower,.voice-panel')];
const routePages = {
  transfer: ['Pay & transfer', '<p>Choose a demo action. Nothing here connects to a bank or moves money.</p><div class="route-cards"><article><b>UPI transfer</b><p>Simulate checking a recipient before a transfer.</p><button data-route-action="Transfer simulation opened. No payment will be sent.">Start a demo transfer →</button></article><article><b>Pay a bill</b><p>Bill payments are not connected in this demo.</p><button data-route-action="Bill payment is not connected.">View demo bills →</button></article><article><b>Mobile recharge</b><p>Recharge actions are placeholders only.</p><button data-route-action="Recharge is not connected.">Start recharge →</button></article></div>'],
  trusted: ['Trusted contact', '<p>A trusted person can help you think through a suspicious message. This demo does not contact anyone or share account data.</p><article class="route-card"><b>Demo contact · Priya</b><p>Relationship: Family · Access: No account access</p><button data-route-action="No message was sent. Trusted-contact sharing is simulated.">Ask for a second opinion →</button></article>'],
  scam: ['Scam safety', '<p>Review the sample KYC SMS and check it with a voice or typed question.</p><article class="route-card"><b>Sample alert: account-block threat + unfamiliar KYC link</b><p>Warning signs: urgency, a link outside a verified bank domain, and an unverified sender name.</p><button data-route="messages">Review sample SMS →</button></article><p>Never share your OTP, PIN, or password. Verify using your bank’s official app or the number printed on your card.</p>'],
  guide: ['Safety guide', '<div class="route-cards"><article><b>Pause before tapping</b><p>Urgency and account-block threats are common pressure tactics.</p></article><article><b>Verify independently</b><p>Open your bank app yourself or use a number from your card or official website.</p></article><article><b>Protect your secrets</b><p>Never tell anyone your OTP, PIN, CVV, or banking password.</p></article><article><b>Report quickly</b><p>If you lost money to cyber fraud in India, call 1930 and contact your bank immediately.</p></article></div>'],
  settings: ['Privacy & settings', '<article class="route-card"><b>Demo privacy controls</b><p>Sample data only · No bank connection · No SMS inbox access · Microphone starts only when you tap Speak.</p><label class="demo-setting"><input type="checkbox" checked disabled> Keep this session in demo mode</label></article><p>Do not enter real account details, passwords, PINs, or OTPs.</p>']
};

function navigate(page) {
  const isDashboard = page === 'accounts' || !routePages[page];
  dashboardParts.forEach((part) => { part.hidden = !isDashboard; });
  routeView.hidden = isDashboard;
  if (!isDashboard) {
    const [title, body] = routePages[page];
    routeView.innerHTML = `<div class="route-kicker">NILA BANK · FICTIONAL DEMO</div><h1>${title}</h1>${body}<div id="route-feedback" class="route-feedback" aria-live="polite"></div>`;
  }
  document.querySelectorAll('.nav-item[data-page]').forEach((item) => item.classList.toggle('active', item.dataset.page === page));
  history.replaceState(null, '', `#${page}`);
  document.querySelector('.main-content').scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('.nav-item').forEach((item) => {
  const href = item.getAttribute('href') || '';
  const page = href.includes('quick-actions') ? 'transfer' : href.includes('trusted-contact') ? 'trusted' : href.includes('messages') ? 'scam' : href.includes('safety') ? 'guide' : href.includes('settings') ? 'settings' : 'accounts';
  item.dataset.page = page;
  item.addEventListener('click', (event) => { event.preventDefault(); navigate(page); });
});
routeView.addEventListener('click', (event) => {
  const target = event.target.closest('[data-route],[data-route-action]');
  if (!target) return;
  if (target.dataset.route) navigate(target.dataset.route === 'messages' ? 'scam' : target.dataset.route);
  else document.querySelector('#route-feedback').textContent = target.dataset.routeAction;
});
const initialPage = location.hash.slice(1);
if (routePages[initialPage]) navigate(initialPage);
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
