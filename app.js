/* SafetyFlow UI: loads the sample statement + demo scenario, renders the passbook,
 * the phone with the SMS, the evidence thread, selection, voice input, answers and pages.
 * All data is rendered with textContent (never innerHTML with data). */
(() => {
  const { analyse, buildStatement, formatINR, REPORTING } = window.SafetyCheck;
  const $ = (sel) => document.querySelector(sel);
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_SHORT = MONTHS_LONG.map((m) => m.slice(0, 3));

  const state = { statement: null, scenario: null, selectedId: null, thread: null };
  const questionInput = $('#question');
  const result = $('#result');
  const routeView = $('#route-view');
  const dashboardParts = [...document.querySelectorAll('.greeting,.board,.ask,.extras')];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function bind(key, value) {
    document.querySelectorAll(`[data-bind="${key}"]`).forEach((node) => { node.textContent = value; });
  }
  const whenLabel = (t) => `${t.dateLabel}${t.timeLabel ? ` at ${t.timeLabel}` : ''}`;

  // ---------------- data loading ----------------
  async function load() {
    try {
      const scenario = await (await fetch('data/demo-scenario.json')).json();
      const rows = await (await fetch(scenario.statementSource)).json();
      state.scenario = scenario;
      state.statement = buildStatement(rows, scenario);
      renderDashboard();
      renderSelection();
      const initial = location.hash.slice(1);
      navigate(PAGES[initial] ? initial : 'accounts', false);
    } catch (error) {
      const box = $('#load-error');
      box.hidden = false;
      box.textContent = 'The statement didn’t load. Browsers block data files on pages opened from disk. Run “python -m http.server 8080” in this folder, then open http://localhost:8080.';
      console.error(error);
    }
  }

  // ---------------- dashboard ----------------
  function latestMonth(statement) {
    const last = statement.transactions[statement.transactions.length - 1].date;
    return { y: last.y, mo: last.mo };
  }

  function renderDashboard() {
    const { statement } = state;
    const a = statement.account;
    bind('holder', a.holder);
    bind('accountLine', `${a.product}, ending ${a.cardLast4}`);
    bind('firstName', a.firstName);
    bind('closing', formatINR(statement.closing));
    bind('accountShort', `your ${a.bank} salary account, as of ${statement.today.d} ${MONTHS_LONG[statement.today.mo - 1]} ${statement.today.y}`);
    bind('dataNote', `${statement.sourceTotals.rows} entries from a public sample statement, plus ${statement.addedCount} added for this demo`);
    bind('chainNote', statement.chainOk ? 'Balances add up' : 'Balances don’t add up');

    renderMeters();

    const sms = statement.sms;
    bind('smsSender', sms.sender);
    bind('smsTime', `Received ${sms.timeLabel.replace(', ', ' at ')}`);
    const smsText = $('#sample-sms');
    const [before, after] = sms.text.split(sms.link);
    smsText.replaceChildren(document.createTextNode(before), el('span', 'sms-link', sms.link), document.createTextNode(after || ''));

    renderTransactionList();
  }

  // Ranked horizontal bars, one hue; "Unrecognised" is the single emphasised bar (icon + label, not colour alone).
  function renderMeters() {
    const { statement } = state;
    const month = latestMonth(statement);
    const debits = statement.transactions.filter((t) => t.date.y === month.y && t.date.mo === month.mo && t.direction === 'debit');
    const out = debits.reduce((sum, t) => sum + t.amount, 0);
    bind('monthName', MONTHS_LONG[month.mo - 1]);
    bind('monthSub', `${formatINR(out)} across ${debits.length} payments`);
    const totals = {};
    debits.forEach((t) => { totals[t.category] = (totals[t.category] || 0) + t.amount; });
    const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    const max = rows[0][1];
    $('#meters').replaceChildren(...rows.map(([name, total]) => {
      const flagged = name === 'Unrecognised';
      const share = Math.round((total / out) * 100);
      const li = el('li', `meter${flagged ? ' flagged' : ''}`);
      li.setAttribute('aria-label', `${name}: ${formatINR(total)}, ${share}% of ${MONTHS_LONG[month.mo - 1]} spending`);
      li.title = `${name}: ${formatINR(total)} (${share}%)`;
      const label = el('span', 'meter-name');
      if (flagged) label.append(el('span', 'flag', '!'));
      label.append(document.createTextNode(name));
      const track = el('span', 'meter-track');
      const fill = el('span', 'meter-fill');
      fill.style.width = `${(total / max) * 100}%`;
      track.append(fill);
      const value = el('span', 'meter-value', formatINR(Math.round(total)));
      value.append(el('small', '', `${share}%`));
      li.append(label, track, value);
      return li;
    }));
  }

  function transactionRow(t) {
    const row = el('button', 'transaction');
    row.type = 'button';
    row.id = `row-${t.id}`;
    row.dataset.txn = t.id;
    row.setAttribute('role', 'listitem');
    row.setAttribute('aria-pressed', String(state.selectedId === t.id));
    row.setAttribute('aria-label', `${t.direction === 'debit' ? 'Paid' : 'Received'} ${t.amountLabel}, ${t.name}, ${whenLabel(t)}${t.addedForDemo ? ', added for demo' : ''}`);
    if (t.addedForDemo) row.classList.add('flagged');
    const date = el('span', 't-date');
    date.append(el('b', '', String(t.date.d)), el('small', '', MONTHS_SHORT[t.date.mo - 1]));
    const what = el('span', 't-what');
    const meta = el('small', '', `${t.channel}${t.timeLabel ? `, ${t.timeLabel}` : ''}${t.vpa ? `, ${t.vpa}` : ''}`);
    what.append(el('strong', '', t.name), meta);
    if (t.addedForDemo) { meta.textContent = ''; meta.append(el('span', 't-added', 'Added for demo'), document.createTextNode(`, ${t.channel}, ${t.timeLabel}`)); }
    row.append(date, what, el('span', `t-amount ${t.direction}`, `${t.direction === 'debit' ? '−' : '+'}${t.amountLabel}`));
    row.addEventListener('click', () => selectTransaction(state.selectedId === t.id ? null : t.id));
    return row;
  }

  function renderTransactionList() {
    const list = $('#transaction-list');
    const rows = [...state.statement.transactions].sort((a, b) => b.sortKey - a.sortKey);
    list.replaceChildren(...rows.map(transactionRow));
    list.addEventListener('scroll', () => drawThread(), { passive: true });
  }

  // ---------------- selection ----------------
  function selectTransaction(id) {
    state.selectedId = id;
    document.querySelectorAll('[data-txn]').forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.txn === id)));
    if (!id || (state.thread && state.thread.txnId !== id)) clearThread();
    renderSelection();
    if (id) questionInput.focus({ preventScroll: true });
  }

  function renderSelection() {
    const box = $('#selection');
    box.replaceChildren();
    const t = state.selectedId && state.statement.transactions.find((x) => x.id === state.selectedId);
    if (!t) {
      box.append(el('span', 'selection-empty', 'Nothing selected. Tap a payment in your statement, or ask about the message.'));
      return;
    }
    const chip = el('span', 'selection-chip');
    chip.append(el('span', 'selection-label', 'Asking about'), el('b', '', `${t.direction === 'debit' ? '−' : '+'}${t.amountLabel}, ${t.name}`), el('small', '', `${t.channel}, ${whenLabel(t)}`));
    const ask = el('button', 'primary', 'Ask about this payment');
    ask.type = 'button';
    ask.addEventListener('click', () => {
      questionInput.value = t.direction === 'debit' ? 'I don’t recognize this transaction. Is it safe?' : 'Is this credit genuine?';
      runCheck();
    });
    const clear = el('button', 'secondary', 'Clear');
    clear.type = 'button';
    clear.addEventListener('click', () => selectTransaction(null));
    box.append(chip, ask, clear);
  }

  // ---------------- evidence thread ----------------
  const SVG = 'http://www.w3.org/2000/svg';
  function clearThread() {
    state.thread = null;
    $('#thread').replaceChildren();
    document.querySelectorAll('.thread-label').forEach((n) => n.remove());
  }
  function showThread(txnId, label) {
    state.thread = { txnId, label, fresh: true };
    const row = document.getElementById(`row-${txnId}`);
    const list = $('#transaction-list');
    if (row) list.scrollTop = row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2;
    drawThread();
  }
  function drawThread() {
    const svg = $('#thread');
    svg.replaceChildren();
    document.querySelectorAll('.thread-label').forEach((n) => n.remove());
    if (!state.thread || $('.board').hidden) return;
    const board = $('#board');
    const row = document.getElementById(`row-${state.thread.txnId}`);
    const link = $('#sample-sms .sms-link');
    const bubble = $('#sample-sms');
    const list = $('#transaction-list');
    if (!row || !link || getComputedStyle(svg).display === 'none') return;
    const b = board.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    const bb = bubble.getBoundingClientRect();
    const lr = list.getBoundingClientRect();
    if (r.bottom < lr.top + 8 || r.top > lr.bottom - 8) return; // row scrolled out of view
    const x1 = r.right - b.left, y1 = r.top + r.height / 2 - b.top;
    const x2 = bb.left - b.left, y2 = l.top + l.height / 2 - b.top;
    const dx = Math.max(40, (x2 - x1) / 2);
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
    const a = document.createElementNS(SVG, 'circle');
    a.setAttribute('cx', x1); a.setAttribute('cy', y1); a.setAttribute('r', 4.5);
    const z = document.createElementNS(SVG, 'circle');
    z.setAttribute('cx', x2); z.setAttribute('cy', y2); z.setAttribute('r', 4.5);
    svg.append(path, a, z);
    if (state.thread.fresh) {
      const len = path.getTotalLength();
      path.style.setProperty('--len', len);
      path.classList.add('draw');
      state.thread.fresh = false;
    }
    const tag = el('span', 'thread-label', state.thread.label);
    tag.style.left = `${(x1 + x2) / 2}px`;
    tag.style.top = `${Math.min(y1, y2)}px`;
    board.append(tag);
  }
  window.addEventListener('resize', () => drawThread());

  // ---------------- evidence highlighting ----------------
  function evidenceNode(target, txnId) {
    if (target === 'sms' || target === 'sms-link') return $('#sample-sms');
    const id = target.startsWith('txn:') ? target.slice(4) : txnId;
    return id ? document.getElementById(`row-${id}`) : null;
  }
  function clearHighlights() {
    document.querySelectorAll('.evidence-focus').forEach((node) => node.classList.remove('evidence-focus'));
  }
  function focusEvidence(target, txnId) {
    const node = evidenceNode(target, txnId);
    if (!node) return;
    clearHighlights();
    node.classList.add('evidence-focus');
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------------- safety check ----------------
  const LEVEL_BADGE = { 'act-now': '!', warning: '!', caution: '?', ok: '✓', review: 'i' };
  const SEV_ICON = { warning: '!', caution: '?', ok: '✓', info: 'i' };
  const SEV_NAME = { warning: 'Warning', caution: 'Worth checking', ok: 'Reassuring', info: 'For context' };

  function runCheck() {
    const question = questionInput.value.trim();
    if (!question) {
      questionInput.focus();
      $('#voice-status').textContent = 'Type a question, speak with Wispr Flow, or press the microphone first.';
      return;
    }
    if (!state.statement) return;
    const check = analyse(question, { statement: state.statement, selectedId: state.selectedId });
    if (check.transaction && check.transaction.id !== state.selectedId) selectTransaction(check.transaction.id);
    renderResult(check);
  }

  function showBoth(txnId, label) {
    clearHighlights();
    $('#sample-sms').classList.add('evidence-focus');
    const row = document.getElementById(`row-${txnId}`);
    if (row) row.classList.add('evidence-focus');
    $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => showThread(txnId, label), 350);
  }

  function renderResult(check) {
    result.replaceChildren();
    result.dataset.level = check.level;

    const head = el('div', 'result-head');
    const titles = el('div');
    titles.append(
      el('strong', 'result-title', check.headline),
      el('p', 'verdict-note', check.level === 'ok' ? 'Based only on this sample statement, so it isn’t a guarantee.' : 'This is a warning, not a fraud verdict. Only your bank can confirm what happened.')
    );
    head.append(el('span', 'result-badge', LEVEL_BADGE[check.level] || 'i'), titles);
    const asked = el('p', 'result-asked');
    asked.append(document.createTextNode('You asked '), el('q', '', check.question));
    const nodes = [head, asked];
    if (check.pickNote) nodes.push(el('p', 'pick-note', check.pickNote));
    nodes.push(el('p', 'result-summary', check.summary));

    const timing = check.signals.find((s) => s.target === 'both' && s.severity === 'warning');
    if (check.signals.length) {
      nodes.push(el('h3', 'result-section', 'What this is based on'));
      const list = el('ul', 'signal-list');
      check.signals.forEach((signal) => {
        const item = el('li', `signal sev-${signal.severity}`);
        const sev = el('span', 'sev', SEV_ICON[signal.severity] || 'i');
        sev.setAttribute('role', 'img');
        sev.setAttribute('aria-label', SEV_NAME[signal.severity] || 'Note');
        const body = el('span', 'signal-text');
        if (signal.field) body.append(el('span', 'signal-field', signal.field));
        body.append(document.createTextNode(signal.text));
        item.append(sev, el('span', 'signal-label', signal.label), body);
        if (signal.target !== 'none') {
          const isTxn = signal.target.startsWith('txn:');
          const show = el('button', 'signal-show', signal.target === 'both' ? 'Show the link' : isTxn ? 'Show in statement' : 'Show in message');
          show.type = 'button';
          show.addEventListener('click', () => {
            if (signal.target === 'both') showBoth(signal.txnId, signal.gap ? `${signal.gap} later` : 'Same day');
            else focusEvidence(signal.target, signal.txnId);
          });
          item.append(show);
        }
        list.append(item);
      });
      nodes.push(list);
    }

    if (check.level !== 'ok') {
      const pause = el('div', 'pause-moment');
      if (check.level === 'act-now') pause.append(el('strong', '', 'Take a breath, then act. '), document.createTextNode('Don’t reply to the message or use the link again. Use only official numbers.'));
      else pause.append(el('strong', '', 'Pause before you do anything. '), document.createTextNode('Nothing here has to be done in the next five minutes. Real banks give you time to check.'));
      nodes.push(pause);
    }

    nodes.push(el('h3', 'result-section', 'What to do next'));
    const steps = el('ol', 'step-list');
    check.steps.forEach((step) => steps.append(el('li', '', step)));
    nodes.push(steps);

    nodes.push(el('h3', 'result-section', 'Where to report in India'));
    const reports = el('div', 'report-grid');
    check.reporting.forEach((item) => {
      const card = el('div', 'report-card');
      const title = item.url ? el('a', '', item.title) : el('b', '', item.title);
      if (item.url) { title.href = item.url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
      card.append(title, el('span', '', item.detail));
      reports.append(card);
    });
    nodes.push(reports);
    nodes.push(el('p', 'result-note', 'SafetyFlow compares your question with a public synthetic statement using fixed rules. It can’t see real accounts, confirm who sent a message, or decide whether a payment is fraud.'));

    result.append(...nodes);
    result.hidden = false;
    clearHighlights();
    clearThread();
    check.highlight.forEach((key) => {
      const node = key === 'sms' ? $('#sample-sms') : document.getElementById(`row-${key.slice(4)}`);
      if (node) node.classList.add('evidence-focus');
    });
    if (timing) {
      // The one orchestrated moment: show the board, draw the thread, then bring the answer up.
      $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => showThread(timing.txnId, `${timing.gap} later`), 400);
      setTimeout(() => result.scrollIntoView({ behavior: 'smooth', block: 'start' }), 1700);
    } else {
      result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  $('#ask-form').addEventListener('submit', (event) => { event.preventDefault(); runCheck(); });
  document.querySelectorAll('[data-prompt]').forEach((chip) => chip.addEventListener('click', () => {
    questionInput.value = chip.dataset.prompt;
    questionInput.focus();
  }));
  $('#review-sms').addEventListener('click', () => {
    selectTransaction(null);
    questionInput.value = 'This SMS says my account will be blocked unless I update KYC. Is it real?';
    questionInput.focus();
    $('#safety').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // ---------------- voice input (browser mic; Wispr Flow types directly) ----------------
  const voiceButton = $('#voice-input');
  const voiceStatus = $('#voice-status');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognizer = null;
  let listening = false;
  if (SpeechRecognition) {
    recognizer = new SpeechRecognition();
    recognizer.lang = 'en-IN';
    recognizer.interimResults = true;
    recognizer.continuous = false;
    recognizer.onstart = () => { listening = true; voiceButton.classList.add('listening'); voiceButton.setAttribute('aria-label', 'Stop listening'); voiceStatus.textContent = 'Listening… speak your question.'; };
    recognizer.onresult = (event) => { questionInput.value = Array.from(event.results).map((r) => r[0].transcript).join(''); };
    recognizer.onerror = (event) => {
      voiceStatus.textContent = event.error === 'not-allowed'
        ? 'Microphone permission was blocked. Allow it in the browser, or dictate with Wispr Flow.'
        : 'Voice input didn’t finish. Try again, or dictate with Wispr Flow.';
    };
    recognizer.onend = () => {
      listening = false;
      voiceButton.classList.remove('listening');
      voiceButton.setAttribute('aria-label', 'Speak your question');
      if (questionInput.value.trim()) voiceStatus.textContent = 'Check the words, then press Ask SafetyFlow.';
      else if (voiceStatus.textContent.startsWith('Listening')) voiceStatus.textContent = '';
    };
  }
  voiceButton.addEventListener('click', () => {
    if (!recognizer) { voiceStatus.textContent = 'This browser has no built-in voice input. Use Wispr Flow to dictate into the box.'; questionInput.focus(); return; }
    if (listening) recognizer.stop();
    else { try { recognizer.start(); } catch { voiceStatus.textContent = 'Voice input is starting. Wait a moment, then try again.'; } }
  });

  // ---------------- pages ----------------
  function card(title, text, extra) {
    const article = el('article');
    article.append(el('b', '', title), el('p', '', text));
    if (extra) article.append(extra);
    return article;
  }
  function pageButton(label, onClick) {
    const button = el('button', '', label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }
  function feedback(text) { const box = $('#route-feedback'); if (box) box.textContent = text; }
  function officialLink(label, href) {
    const a = el('a', '', label);
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }

  const PAGES = {
    accounts: { title: 'Overview' },
    statement: {
      title: 'Statement',
      render(view) {
        const { statement } = state;
        const a = statement.account;
        view.append(el('p', '', `${a.holder}, ${a.product} ${a.accountNumber} at ${a.bank}, ${a.branch} (IFSC ${a.ifsc}). 1 February to 31 March 2026. Choose a row to ask about it.`));
        const stats = el('div', 'statement-stats');
        [['Opening', formatINR(statement.opening)], ['Money in', formatINR(statement.totals.credits)], ['Money out', formatINR(statement.totals.debits)], ['Closing', formatINR(statement.closing)], ['Balance check', statement.chainOk ? 'Passed ✓' : 'Failed']].forEach(([k, v]) => {
          const s = el('div', 'stat'); s.append(el('small', '', k), el('b', '', v)); stats.append(s);
        });
        view.append(stats);
        const wrap = el('div', 'statement-table-wrap');
        const table = el('table', 'statement-table');
        const thead = el('thead'); const hr = el('tr');
        ['Date', 'Description (as in source)', 'Channel', 'Debit', 'Credit', 'Balance'].forEach((h) => hr.append(el('th', '', h)));
        thead.append(hr);
        const tbody = el('tbody');
        statement.transactions.forEach((t) => {
          const tr = el('tr', t.addedForDemo ? 'added' : '');
          tr.tabIndex = 0;
          const desc = el('td', 'desc', t.description);
          if (t.addedForDemo) desc.append(el('span', 'tag', 'Added for demo'));
          tr.append(el('td', '', t.dateLabelLong), desc, el('td', '', t.channel), el('td', 'num', t.direction === 'debit' ? t.amountLabel : ''), el('td', 'num', t.direction === 'credit' ? t.amountLabel : ''), el('td', 'num', formatINR(t.balance)));
          const open = () => { navigate('accounts'); selectTransaction(t.id); setTimeout(() => focusEvidence(`txn:${t.id}`), 50); };
          tr.addEventListener('click', open);
          tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
          tbody.append(tr);
        });
        table.append(thead, tbody); wrap.append(table); view.append(wrap);
        const src = el('p', 'source-note');
        src.append(document.createTextNode('Source: public synthetic sample statement from '), officialLink('AyonPal/bank-statement-pdf-parser', 'https://github.com/AyonPal/bank-statement-pdf-parser'), document.createTextNode(' (MIT), copied unmodified. One transaction is added for the demo and labelled. Files: '));
        [['CSV', 'data/source/meridian-salary-account-feb-2026.csv'], ['JSON', 'data/source/meridian-salary-account-feb-2026.json'], ['PDF', 'data/source/meridian-salary-account-feb-2026.pdf']].forEach(([label, href], i) => {
          const a = el('a', '', label); a.href = href; a.download = ''; src.append(a); if (i < 2) src.append(document.createTextNode(i === 1 ? ' and ' : ', '));
        });
        view.append(src);
      }
    },
    transfer: {
      title: 'Pay someone',
      render(view) {
        view.append(el('p', 'route-lede', 'Review a transfer in a safe demo flow. No payment is sent and no real recipient is checked.'));
        const layout = el('div', 'transfer-layout');
        const form = el('form', 'transfer-form'); form.id = 'demo-transfer-form';
        const head = el('div', 'transfer-form-head');
        head.append(el('span', 'route-kicker', 'UPI TRANSFER · SIMULATION'), el('span', 'demo-chip', 'NO MONEY MOVES'));
        form.append(head);
        const addField = (labelText, id, placeholder, type = 'text') => {
          const label = el('label', '', labelText); const input = el('input'); input.id = id; input.placeholder = placeholder; input.required = true;
          if (type === 'number') { input.type = 'number'; input.min = '1'; input.max = '100000'; }
          label.append(input); form.append(label);
        };
        const account = el('label', '', 'From account'); const select = el('select'); const option = el('option', '', `${state.statement.account.bank} · ${state.statement.account.product} · •• ${state.statement.account.cardLast4}`); select.append(option); account.append(select); form.append(account);
        addField('Recipient name', 'recipient-name', 'e.g. Riya Sharma');
        addField('UPI ID', 'recipient-upi', 'name@bank');
        addField('Amount in rupees', 'transfer-amount', '0.00', 'number');
        const purpose = el('label', '', 'What is this for?'); const reason = el('select');
        ['Choose a reason', 'Paying someone I know', 'Shopping or services', 'Investment or returns', 'Someone told me to transfer'].forEach((text) => reason.append(el('option', '', text)));
        purpose.append(reason); form.append(purpose);
        const submit = el('button', 'primary-transfer', 'Review this transfer →'); submit.type = 'submit'; form.append(submit);
        form.append(el('p', 'form-footnote', 'Demo only. Never enter a real PIN, password, or OTP.'));

        const aside = el('aside', 'transfer-side');
        aside.append(el('div', 'side-icon', '♡'), el('h2', '', 'Take a moment before you pay.'), el('p', '', 'Did someone contact you unexpectedly, promise guaranteed returns, ask for secrecy, or pressure you to act urgently?'));
        aside.append(pageButton('Check a suspicious message →', () => navigate('scam')));
        aside.append(el('div', 'side-safe', 'SafetyFlow cannot verify a recipient or stop a real payment.'));
        layout.append(form, aside); view.append(layout);
        const review = el('section', 'transfer-review'); review.id = 'transfer-review'; review.hidden = true; review.setAttribute('aria-live', 'polite'); view.append(review);
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const recipient = $('#recipient-name').value.trim(); const upi = $('#recipient-upi').value.trim(); const amount = Number($('#transfer-amount').value);
          if (!recipient || !upi || !Number.isFinite(amount) || amount <= 0) return;
          review.replaceChildren();
          const reviewHead = el('div', 'review-head'); reviewHead.append(el('span', 'route-kicker', 'TRANSFER REVIEW · SIMULATED'), el('span', 'demo-chip', 'NOT SENT'));
          review.append(reviewHead, el('h2', '', 'Pause and check the details'));
          const to = el('p'); to.append(el('b', '', 'To'), document.createTextNode(` ${recipient} (${upi})`));
          const value = el('p'); value.append(el('b', '', 'Amount'), document.createTextNode(` ₹ ${amount.toLocaleString('en-IN')}`));
          review.append(to, value, el('p', 'review-safety', 'Preview only. This UPI ID is not verified, and no transfer has been made. Verify the payee through a trusted channel before paying.'));
          review.append(pageButton('Clear review', () => { review.hidden = true; form.reset(); }));
          review.hidden = false; review.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
    },
    trusted: {
      title: 'Trusted contact',
      render(view) {
        view.append(el('p', '', 'A trusted person can help you think through a suspicious message. This demo does not contact anyone or share account data.'));
        const article = el('article', 'route-card');
        article.append(el('b', '', 'Priya (family)'), el('p', '', 'Priya can look at a worrying message with you. She has no access to your account.'), pageButton('Ask Priya for a second opinion', () => feedback('No message was sent. Trusted-contact sharing is simulated.')));
        view.append(article);
      }
    },
    scam: {
      title: 'Scam check',
      render(view) {
        const { sms } = state.statement;
        view.append(el('p', '', 'One simulated message and one related payment to review.'));
        const cards = el('div', 'route-cards');
        cards.append(
          card(`Message from ${sms.sender}, ${sms.timeLabel}`, sms.text, pageButton('Check this message', () => { navigate('accounts'); $('#review-sms').click(); })),
          card('₹9,800 to “KYC Update Services”, 30 Mar at 8:36 PM', 'Paid 44 minutes after the message, to a UPI ID that appears nowhere else in the statement.', pageButton('Check this payment', () => { navigate('accounts'); selectTransaction('demo-kyc-debit'); questionInput.value = 'Is this message real? I don’t recognize this transaction.'; runCheck(); }))
        );
        view.append(cards, el('p', '', 'Never share your OTP, PIN or password. Verify using your bank’s official app or the number printed on your card.'));
      }
    },
    guide: {
      title: 'Safety guide',
      render(view) {
        const tips = el('div', 'route-cards');
        tips.append(
          card('Pause before tapping', 'Urgency and account-block threats are common pressure tactics.'),
          card('Verify independently', 'Open your bank app yourself, or use a number from your card or the official website.'),
          card('Protect your secrets', 'Never tell anyone your OTP, PIN, CVV or banking password.'),
          card('Report quickly', 'If you lost money to cyber fraud, contact your bank immediately and call India’s 1930 helpline.')
        );
        view.append(tips, el('h2', 'route-subhead', 'Where to report in India'));
        const report = el('div', 'route-cards');
        REPORTING.filter((r) => r.id !== 'bank').forEach((r) => report.append(card(r.title, r.detail, r.url ? officialLink(`Open ${r.url.replace('https://', '')}`, r.url) : null)));
        view.append(report);
      }
    },
    settings: {
      title: 'Privacy',
      render(view) {
        const article = el('article', 'route-card');
        article.append(el('b', '', 'Demo privacy controls'), el('p', '', 'This demo uses sample data only. It has no bank connection and no access to your messages. The microphone starts only when you press it, and Wispr Flow runs outside this app.'));
        const label = el('label', 'demo-setting');
        const box = el('input'); box.type = 'checkbox'; box.checked = true; box.disabled = true;
        label.append(box, document.createTextNode(' Keep this session in demo mode'));
        article.append(label);
        const data = el('article', 'route-card');
        data.append(el('b', '', 'About the data'), el('p', '', `Statement: ${state.statement.account.bank}, a public synthetic sample (MIT). One transaction and the SMS are simulated for the demo. Nothing you type is stored or sent anywhere.`), pageButton('Open the statement', () => navigate('statement')));
        view.append(article, data, el('p', '', 'Do not enter real account details, passwords, PINs or OTPs.'));
      }
    }
  };

  function navigate(page, push = true) {
    if (!PAGES[page]) page = 'accounts';
    const isDashboard = page === 'accounts';
    dashboardParts.forEach((part) => { part.hidden = !isDashboard; });
    routeView.hidden = isDashboard;
    $('#crumb-page').textContent = PAGES[page].title;
    if (!isDashboard && state.statement) {
      routeView.replaceChildren(el('h1', '', PAGES[page].title));
      PAGES[page].render(routeView);
      const fb = el('div', 'route-feedback'); fb.id = 'route-feedback'; fb.setAttribute('aria-live', 'polite');
      routeView.append(fb);
    }
    document.querySelectorAll('.nav a[data-page]').forEach((item) => item.classList.toggle('active', item.dataset.page === page));
    if (push) history.replaceState(null, '', `#${page}`);
    $('.main').scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-page]');
    if (link) { event.preventDefault(); navigate(link.dataset.page); return; }
    const action = event.target.closest('[data-action]');
    if (action) $('#action-feedback').textContent = action.dataset.action;
  });
  window.addEventListener('hashchange', () => navigate(location.hash.slice(1), false));

  load();
})();
