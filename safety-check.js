/*
 * SafetyFlow safety check: pure, rule-based logic.
 *
 * - buildStatement(sourceRows, scenario) parses the public sample statement plus the
 *   demo scenario into structured transactions and verifies the running balance.
 * - analyse(question, { statement, selectedId }) compares a question, the selected
 *   transaction and the simulated SMS, and returns warning signs tied to evidence.
 *
 * It gives warnings, never fraud verdicts. Works in the browser (window.SafetyCheck)
 * and in Node (module.exports) for tests.
 */
(function (root) {
  // ---------- formatting ----------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatINR(value) {
    const n = Math.round(Number(value) * 100) / 100;
    const whole = Number.isInteger(n);
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  }

  function formatTime(hhmm) {
    if (!hhmm) return '';
    const [h, m] = hhmm.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }

  // ISO-like "2026-03-30T19:52:00+05:30" → parts, read literally (IST) to avoid timezone drift.
  function isoParts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso || '');
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], time: m[4] ? `${m[4]}:${m[5]}` : '' };
  }

  function minutesOf(parts) {
    // Minutes since epoch-ish (no timezone), good enough for comparing IST timestamps.
    const [h, mi] = (parts.time || '00:00').split(':').map(Number);
    return Date.UTC(parts.y, parts.mo - 1, parts.d, h, mi) / 60000;
  }

  function dateLabel(parts, withYear) {
    return `${parts.d} ${MONTHS[parts.mo - 1]}${withYear ? ' ' + parts.y : ''}`;
  }

  function titleCase(text) {
    return text.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\bUpi\b/g, 'UPI').replace(/\bKyc\b/g, 'KYC').replace(/\bAtm\b/g, 'ATM');
  }

  // ---------- statement parsing ----------
  const CHANNEL_NAMES = { UPI: 'UPI', NEFT: 'NEFT', IMPS: 'IMPS', POS: 'Card', ATM: 'ATM', ACH: 'Auto-debit', SIP: 'SIP' };
  const DETAIL_CUT = /\s+(VPA|UTR|RRN|CARD XX\d+|AUTH|CUSTOMER ID|REF|TXN|FOLIO|MOBILE)\b.*$/;
  const SCAM_WORDS = /\b(KYC|VERIFY|VERIFICATION|REFUND|REWARD|LOTTERY|PRIZE|CUSTOMS|PENALTY|UNBLOCK|REACTIVAT\w*|CASHBACK OFFER)\b/i;

  function parseRow(row, index) {
    const description = String(row.description || '').trim();
    const [dd, mm, yyyy] = String(row.date).split('-').map(Number);
    const parts = { y: yyyy, mo: mm, d: dd, time: row.time || '' };
    const withdrawal = row.withdrawal ? Number(row.withdrawal) : 0;
    const deposit = row.deposit ? Number(row.deposit) : 0;
    const channelKey = (description.match(/^[A-Z]+/) || ['OTHER'])[0];
    const vpa = (description.match(/\bVPA\s+(\S+)/) || [])[1] || '';
    const ref = (description.match(/\b(UTR|RRN|AUTH|TXN|REF(?: AUTOPAY| MANDATE)?)\s+(\S+)/) || []).slice(1).join(' ');
    let name = description
      .replace(/^[A-Z]+\/(DR|CR)\//, '')
      .replace(/^[A-Z]+\s+(DR|CR)\s+/, '')
      .replace(DETAIL_CUT, '')
      .trim();
    if (channelKey === 'ATM') name = 'Cash at ' + titleCase(name.replace(/^CASH WITHDRAWAL\s*/, ''));
    else if (/PAYROLL|SALARY/.test(name)) name = 'Salary from ' + titleCase(name.replace(/^.*?(PAYROLL|SALARY)( CREDIT)?( [A-Z]{3} \d{4})?\s*/, ''));
    else name = titleCase(name);

    // Counterparty key used to spot repeat payees: the VPA, or the employer/biller name.
    const employer = (description.match(/(SKYLINE HEALTH SYSTEMS|ACME ANALYTICS[A-Z ]*)/) || [])[1];
    const payeeKey = (vpa || employer || name).toLowerCase();

    const upper = description.toUpperCase();
    let category = 'Daily spend';
    if (row.addedForDemo) category = 'Unrecognised';
    else if (deposit) category = 'Income';
    else if (/RENT|BILLPAY|ELECTRICITY|CARD BILL/.test(upper)) category = 'Rent & bills';
    else if (channelKey === 'SIP') category = 'Investments';
    else if (channelKey === 'ATM') category = 'Cash';

    return {
      id: row.id || `txn-${String(index + 1).padStart(2, '0')}`,
      index,
      date: parts,
      dateLabel: dateLabel(parts, false),
      dateLabelLong: dateLabel(parts, true),
      time: parts.time,
      timeLabel: formatTime(parts.time),
      sortKey: minutesOf(parts) + index / 1000,
      channel: CHANNEL_NAMES[channelKey] || channelKey,
      channelKey,
      direction: deposit ? 'credit' : 'debit',
      amount: deposit || withdrawal,
      amountLabel: formatINR(deposit || withdrawal),
      balance: Number(row.balance),
      name,
      vpa,
      ref,
      payeeKey,
      category,
      description,
      addedForDemo: Boolean(row.addedForDemo)
    };
  }

  function buildStatement(sourceRows, scenario) {
    const rows = [...sourceRows, ...((scenario && scenario.addedTransactions) || [])];
    const transactions = rows.map(parseRow);
    const opening = scenario && scenario.account ? Number(scenario.account.openingBalance) : transactions[0].balance + (transactions[0].direction === 'debit' ? transactions[0].amount : -transactions[0].amount);

    let running = opening;
    let chainOk = true;
    transactions.forEach((t) => {
      running = Math.round((running + (t.direction === 'credit' ? t.amount : -t.amount)) * 100) / 100;
      if (Math.abs(running - t.balance) > 0.005) chainOk = false;
    });

    const sum = (list, dir) => Math.round(list.filter((t) => t.direction === dir).reduce((a, t) => a + t.amount, 0) * 100) / 100;
    const source = transactions.filter((t) => !t.addedForDemo);
    const sms = scenario && scenario.sms ? { ...scenario.sms, parts: isoParts(scenario.sms.receivedAt) } : null;
    if (sms) {
      sms.timeLabel = `${dateLabel(sms.parts, false)}, ${formatTime(sms.parts.time)}`;
      sms.minutes = minutesOf(sms.parts);
    }

    return {
      account: (scenario && scenario.account) || {},
      today: scenario && scenario.today ? isoParts(scenario.today) : null,
      sms,
      transactions,
      opening,
      closing: running,
      chainOk,
      totals: { debits: sum(transactions, 'debit'), credits: sum(transactions, 'credit') },
      sourceTotals: { rows: source.length, debits: sum(source, 'debit'), credits: sum(source, 'credit'), closing: source.length ? source[source.length - 1].balance : opening },
      addedCount: transactions.length - source.length
    };
  }

  function median(values) {
    if (!values.length) return 0;
    const s = [...values].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // ---------- per-transaction evidence ----------
  function transactionEvidence(t, statement) {
    const others = statement.transactions.filter((o) => o.id !== t.id);
    const samePayee = others.filter((o) => o.payeeKey === t.payeeKey);
    const sms = statement.sms;
    const signals = [];
    const target = `txn:${t.id}`;

    if (t.direction === 'credit') {
      if (samePayee.length) signals.push({ severity: 'ok', target, label: 'Known sender', field: t.name, text: `This sender also appears ${samePayee.length} other time${samePayee.length > 1 ? 's' : ''} in this statement (${samePayee.map((o) => o.dateLabel).join(', ')}).` });
      if (/PAYROLL|SALARY/.test(t.description)) signals.push({ severity: 'ok', target, label: 'Salary credit', field: t.ref, text: 'This is a NEFT salary credit with a bank reference number. Money coming in is rarely the risk; be wary only if someone asks you to send it back.' });
      return signals;
    }

    const scamWord = (t.description.match(SCAM_WORDS) || [])[0];
    if (scamWord) {
      const matchesSms = sms && sms.text.toUpperCase().includes(scamWord.toUpperCase());
      signals.push({ severity: 'warning', target, label: 'Payee name', field: t.name, text: `The payee is named “${t.name}”${matchesSms ? ', the same topic as the SMS' : ''}. Banks don’t collect ${scamWord.toUpperCase()} fees through a UPI payment to a third party.` });
    }

    if (sms && t.time) {
      const gap = t.sortKey - sms.minutes;
      if (gap >= 0 && gap <= 24 * 60) {
        const gapLabel = gap < 60 ? `${Math.round(gap)} minutes` : `${Math.round(gap / 60)} hours`;
        signals.push({ severity: 'warning', target: 'both', txnId: t.id, label: 'Timing', gap: gapLabel, field: `Paid ${t.dateLabel} at ${t.timeLabel}`, text: `This payment went out ${gapLabel} after the SMS arrived (${sms.timeLabel}). That fits a common pattern: a scare message, then a payment on a fake “update” page. Timing alone doesn’t prove they’re linked.` });
      }
    } else if (sms && t.date.d === sms.parts.d && t.date.mo === sms.parts.mo && t.date.y === sms.parts.y) {
      signals.push({ severity: 'caution', target: 'both', txnId: t.id, label: 'Same day', field: t.dateLabel, text: 'This payment happened on the same day the SMS arrived.' });
    }

    if (!samePayee.length && (t.channelKey === 'UPI' || t.channelKey === 'IMPS')) {
      const notable = scamWord || t.amount >= 5000;
      signals.push({ severity: scamWord ? 'warning' : notable ? 'caution' : 'info', target, label: 'New payee', field: t.vpa || t.name, text: `${t.vpa ? `The UPI ID ${t.vpa}` : t.name} doesn’t appear anywhere else in this two-month statement.${notable ? '' : ' That’s common for everyday shopping.'}` });
    } else if (samePayee.length) {
      signals.push({ severity: 'ok', target, label: 'Repeat payee', field: t.vpa || t.name, text: `You’ve paid this payee ${samePayee.length} other time${samePayee.length > 1 ? 's' : ''} in this statement.` });
    }

    const peers = others.filter((o) => o.direction === 'debit' && o.channelKey === t.channelKey && !o.addedForDemo).map((o) => o.amount);
    const typical = median(peers);
    if (peers.length >= 2 && typical > 0 && t.amount >= typical * 3 && !/RENT/.test(t.description)) {
      signals.push({ severity: 'caution', target, label: 'Unusual amount', field: t.amountLabel, text: `${t.amountLabel} is about ${Math.round(t.amount / typical)}× your typical ${t.channel} payment in this statement (${formatINR(typical)}).` });
    }

    if (t.channelKey === 'SIP' || t.channelKey === 'ACH') signals.push({ severity: 'ok', target, label: 'Standing mandate', field: t.ref, text: 'This is an auto-debit from a mandate (SIP or autopay) with a reference number, a pattern that repeats on a schedule.' });
    if (t.channelKey === 'POS') signals.push({ severity: 'ok', target, label: 'Card at a merchant', field: 'Card XX1067', text: `A card payment at a named merchant (${t.name}). If you don’t recognise it, block the card in your bank’s app.` });
    if (t.channelKey === 'ATM') signals.push({ severity: 'info', target, label: 'Cash withdrawal', field: t.ref, text: 'If you didn’t make this withdrawal, your card or PIN may be compromised. Block the card first.' });
    if (/RENT/.test(t.description)) signals.push({ severity: 'ok', target, label: 'Rent payment', field: t.name, text: 'Labelled as rent, around the start of the month, a regular payment pattern.' });

    return signals;
  }

  function levelOf(signals) {
    if (signals.some((s) => s.severity === 'warning')) return 'warning';
    if (signals.some((s) => s.severity === 'caution')) return 'caution';
    return 'ok';
  }

  // ---------- question understanding ----------
  const SMS_WORDS = /\b(sms|message|msg|text|kyc|block(ed)?|link|url|website|sender|band|suspend(ed)?)\b|mrdnbk/;
  // "Is it real / fake / a scam?" refers to the SMS only when no transaction is in play.
  const SMS_WEAK_WORDS = /\b(real|genuine|fake|scam|fraud)\b/;
  const PAYMENT_WORDS = /\b(payment|paid|pay|transaction|txn|transfer|debit(ed)?|deducted|upi|money|paise|rupees?|rs\.?|charge[sd]?|recogni[sz]e|unknown|withdrawal|this one)\b|₹/;
  const SECRET_WORDS = /\b(otp|pin|cvv|password|passcode)\b/;
  const SHARED_SECRET = /\b(shared|gave|told|sent|entered|typed)\b[^.?!]*\b(otp|pin|cvv|password|details)\b|\b(otp|pin|cvv|password)\b[^.?!]*\b(shared|given|told|sent|entered)\b/;
  const CLICKED_LINK = /\b(clicked|tapped|opened|visited|filled)\b/;
  const NOT_RECOGNISED = /\b(don'?t|do not|didn'?t|did not|never|not)\b[^.?!]*\b(recogni[sz]e|make|made|authori[sz]e|know|do)\b|\bunknown\b|\bnot mine\b/;

  function amountsIn(text) {
    return (text.replace(/,/g, '').match(/\d{3,7}(\.\d{1,2})?/g) || []).map(Number);
  }

  function pickTransaction(text, statement, selectedId) {
    if (selectedId) {
      const chosen = statement.transactions.find((t) => t.id === selectedId);
      if (chosen) return { txn: chosen, how: 'selected' };
    }
    const amounts = amountsIn(text);
    const byAmount = statement.transactions.find((t) => amounts.some((a) => Math.abs(a - t.amount) < 0.01));
    if (byAmount) return { txn: byAmount, how: 'amount' };
    const ranked = statement.transactions
      .filter((t) => t.direction === 'debit')
      .map((t) => ({ t, score: transactionEvidence(t, statement).filter((s) => s.severity === 'warning').length }))
      .sort((a, b) => b.score - a.score || b.t.sortKey - a.t.sortKey);
    if (ranked.length && ranked[0].score > 0) return { txn: ranked[0].t, how: 'linked' };
    return null;
  }

  const REPORTING = [
    { id: 'bank', title: 'Your bank, first', detail: 'Use the bank’s official app, or the number printed on your card or on its official website. Ask them to check or block the transaction.' },
    { id: '1930', title: 'Call 1930', detail: 'India’s national cyber-fraud helpline. Call as soon as possible if money has left your account.' },
    { id: 'cybercrime', title: 'cybercrime.gov.in', detail: 'File a complaint on the National Cyber Crime Reporting Portal.', url: 'https://cybercrime.gov.in' },
    { id: 'chakshu', title: 'Chakshu on Sanchar Saathi', detail: 'Report a suspected fraud SMS or call, even if you did not lose money.', url: 'https://sancharsaathi.gov.in' }
  ];

  function smsSignals(sms) {
    if (!sms) return [];
    return [
      { severity: 'warning', target: 'sms', label: 'Pressure', field: '“BLOCKED today”', text: 'It threatens to block your account today. Urgency is meant to rush you past checking.' },
      { severity: 'warning', target: 'sms-link', label: 'Unverified link', field: sms.link, text: `It sends you to “${sms.link}”, a domain that doesn’t show it belongs to the bank. Banks don’t ask you to complete KYC through a link sent by SMS.` },
      { severity: 'caution', target: 'sms', label: 'Sender name', field: sms.sender, text: `The sender ID “${sms.sender}” alone doesn’t prove who sent it. Sender names can be imitated.` }
    ];
  }

  // ---------- main entry ----------
  function analyse(rawQuestion, ctx) {
    const question = String(rawQuestion || '').trim();
    if (!question) return { empty: true };
    const statement = ctx && ctx.statement;
    const text = question.toLowerCase();
    const selectedId = ctx && ctx.selectedId;

    const aboutPayment = PAYMENT_WORDS.test(text) || Boolean(selectedId) || amountsIn(text).length > 0;
    const aboutSms = SMS_WORDS.test(text) || (SMS_WEAK_WORDS.test(text) && !aboutPayment);
    const sharedSecret = SHARED_SECRET.test(text);
    const clickedLink = CLICKED_LINK.test(text) && /\b(link|site|website|form|kyc)\b/.test(text);
    const urgent = sharedSecret || clickedLink;
    const notRecognised = NOT_RECOGNISED.test(text);
    const general = !aboutSms && !aboutPayment && !urgent;

    const picked = statement && (aboutPayment || urgent) ? pickTransaction(text, statement, selectedId) : null;
    const txn = picked && picked.txn;
    const txnSignals = txn ? transactionEvidence(txn, statement) : [];
    const txnLevel = txn ? levelOf(txnSignals) : null;
    const includeSms = aboutSms || general || urgent || txnSignals.some((s) => s.target === 'both');

    const signals = [...(includeSms && statement ? smsSignals(statement.sms) : []), ...txnSignals];
    if (SECRET_WORDS.test(text) && !sharedSecret) {
      signals.push({ severity: 'caution', target: 'none', label: 'Your secrets', text: 'No genuine bank, police officer or support agent will ask for your OTP, PIN, CVV or password.' });
    }

    const topics = [];
    if (includeSms) topics.push('sms');
    if (txn) topics.push('payment');

    let level = 'review';
    if (includeSms || txnLevel === 'warning') level = 'warning';
    else if (txnLevel === 'caution') level = 'caution';
    else if (txnLevel === 'ok') level = 'ok';
    if (urgent) level = 'act-now';

    const linked = txnSignals.some((s) => s.target === 'both' && s.severity === 'warning');
    const headline = urgent ? 'Act now to protect your account'
      : linked ? 'This message and this payment look linked'
        : includeSms && txnLevel === 'warning' ? 'A suspicious message, and a payment to check'
          : includeSms ? 'This message looks suspicious'
            : txnLevel === 'warning' ? 'This payment needs checking'
              : txnLevel === 'caution' ? 'This payment is worth a second look'
                : txnLevel === 'ok' ? 'No warning signs for this payment'
                  : 'Pause and check';

    let summary;
    if (urgent) summary = 'If you shared a code or entered details on a link, act quickly. Contact your bank through an official channel now, and call 1930 if money has left your account.';
    else if (linked) summary = `The SMS has common scam signs, and the ${txn.amountLabel} ${txn.channel} payment to “${txn.name}” went out shortly after it. Treat both as suspicious until your bank confirms.`;
    else if (txn && txnLevel === 'warning') summary = `The ${txn.amountLabel} ${txn.channel} payment to “${txn.name}” on ${txn.dateLabel} has warning signs. Check it with your bank.`;
    else if (txn && txnLevel === 'caution') summary = `Nothing clearly suspicious, but a couple of details about the ${txn.amountLabel} payment to “${txn.name}” are worth a second look.`;
    else if (txn && txnLevel === 'ok') summary = `The ${txn.amountLabel} ${txn.direction === 'credit' ? 'credit from' : 'payment to'} “${txn.name}” on ${txn.dateLabel} matches regular patterns in this statement.${notRecognised ? ' If you still don’t recognise it, check with anyone who shares the account, then ask your bank.' : ''}`;
    else if (includeSms) summary = 'Treat this SMS as suspicious. An account-block threat plus an unfamiliar KYC link is a reason to stop and verify.';
    else summary = 'Select a transaction or ask about the SMS, and I’ll compare it with the statement.';

    const steps = [];
    if (urgent) {
      steps.push('Call your bank now on the number printed on your card, or use its official app, and ask them to secure your account.');
      if (sharedSecret) steps.push('Change your banking password and UPI PIN from the official app once the bank confirms it is safe.');
      steps.push('If money has left your account, call 1930 right away. The sooner you report, the better the chance of stopping the transfer.');
    } else {
      if (includeSms) {
        steps.push('Don’t tap the link or reply to the SMS.');
        steps.push('Open your bank’s official app yourself, or call the number printed on your card, to check your KYC status.');
      }
      if (txn && txnLevel === 'warning') {
        steps.push(`Report the ${txn.amountLabel} payment${txn.ref ? ` (ref ${txn.ref})` : ''} to your bank through an official channel today, and ask them to raise a dispute.`);
        steps.push('If money was lost to fraud, call 1930 and file a complaint on cybercrime.gov.in.');
      } else if (txn && notRecognised) {
        steps.push(`Check with anyone who shares this account, then ask your bank about the ${txn.amountLabel} entry${txn.ref ? ` (ref ${txn.ref})` : ''}.`);
      }
    }
    steps.push('Never share an OTP, PIN, CVV or password with anyone.');

    const money = urgent || (txn && txnLevel === 'warning');
    const reporting = REPORTING.filter((r) => r.id === 'bank' || (r.id === 'chakshu' && includeSms) || ((r.id === '1930' || r.id === 'cybercrime') && money));

    const highlight = new Set();
    signals.forEach((s) => {
      if (s.target === 'sms' || s.target === 'sms-link' || s.target === 'both') highlight.add('sms');
      if (s.target.startsWith('txn:') || s.target === 'both') highlight.add(`txn:${txn ? txn.id : ''}`);
    });

    let pickNote = '';
    if (picked && picked.how === 'amount') pickNote = `Matched the amount you mentioned to the ${txn.amountLabel} entry on ${txn.dateLabel}.`;
    if (picked && picked.how === 'linked') pickNote = `You didn’t select a transaction, so I checked the one most closely linked to the SMS: ${txn.amountLabel} on ${txn.dateLabel}.`;

    return { empty: false, question, level, topics, headline, summary, signals, steps, reporting, highlight: [...highlight], transaction: txn || null, pickNote };
  }

  const api = { analyse, buildStatement, transactionEvidence, parseRow, formatINR, REPORTING };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SafetyCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
