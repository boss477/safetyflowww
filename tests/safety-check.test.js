// Run with: node --test tests/statement.test.js tests/safety-check.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyse, buildStatement, transactionEvidence } = require('../safety-check.js');

const statement = buildStatement(require('../data/source/meridian-salary-account-feb-2026.json'), require('../data/demo-scenario.json'));
const ask = (q, selectedId) => analyse(q, { statement, selectedId });
const json = (x) => JSON.stringify(x);
const levelOf = (t) => {
  const s = transactionEvidence(t, statement);
  return s.some((x) => x.severity === 'warning') ? 'warning' : s.some((x) => x.severity === 'caution') ? 'caution' : 'ok';
};

test('empty question returns empty result', () => {
  assert.equal(ask('   ').empty, true);
});

test('only the demo debit gets a warning; normal statement rows do not', () => {
  const warned = statement.transactions.filter((t) => levelOf(t) === 'warning').map((t) => t.id);
  assert.deepEqual(warned, ['demo-kyc-debit']);
  const salary = statement.transactions.find((t) => /Salary/.test(t.name));
  assert.equal(levelOf(salary), 'ok');
});

test('main demo line links the SMS and the 9,800 debit with evidence (regression)', () => {
  const check = ask('Is this message real? I don’t recognize this transaction.');
  assert.equal(check.level, 'warning');
  assert.match(check.headline, /look linked/);
  assert.deepEqual(check.topics, ['sms', 'payment']);
  assert.equal(check.transaction.id, 'demo-kyc-debit');
  const labels = check.signals.map((s) => s.label);
  for (const l of ['Pressure', 'Unverified link', 'Payee name', 'Timing', 'New payee']) assert.ok(labels.includes(l), l);
  assert.match(json(check.signals), /44 minutes after the SMS/);
  assert.match(json(check.signals), /kycupdate\.desk@ybl/);
  assert.ok(check.steps.some((s) => /1930/.test(s)));
  assert.ok(check.steps.some((s) => /link/.test(s)));
  const ids = check.reporting.map((r) => r.id);
  for (const id of ['bank', '1930', 'cybercrime', 'chakshu']) assert.ok(ids.includes(id), id);
  assert.deepEqual([...check.highlight].sort(), ['sms', 'txn:demo-kyc-debit']);
});

test('selected transaction is used instead of guessing', () => {
  const check = ask('I don’t recognize this transaction', 'txn-11');
  assert.equal(check.transaction.id, 'txn-11');
  assert.equal(check.level, 'ok');
  assert.match(check.headline, /No warning signs/);
  assert.ok(!check.reporting.some((r) => r.id === '1930'));
});

test('"is this genuine?" about a selected credit does not drag in the SMS warning', () => {
  const check = ask('Is this credit genuine?', 'txn-11');
  assert.equal(check.level, 'ok');
  assert.deepEqual(check.topics, ['payment']);
  assert.equal(ask('Is this real?').topics[0], 'sms');
});

test('amount in the question picks the matching transaction', () => {
  const check = ask('Is the 28500 rent payment normal?');
  assert.equal(check.transaction.name, 'Apartment Rent');
  assert.match(check.pickNote, /28,500/);
  assert.notEqual(check.level, 'warning');
});

test('SMS-only question flags the message with Chakshu reporting', () => {
  const check = ask('This SMS says my account will be blocked unless I update KYC. Is it real?');
  assert.equal(check.level, 'warning');
  assert.match(check.headline, /message looks suspicious/);
  assert.ok(check.reporting.some((r) => r.id === 'chakshu'));
  assert.equal(check.transaction, null);
});

test('clicking the link or sharing an OTP escalates to act-now', () => {
  for (const q of ['I clicked the KYC link and entered my OTP. What do I do now?', 'I already shared my OTP with the caller']) {
    const check = ask(q);
    assert.equal(check.level, 'act-now', q);
    assert.ok(check.steps[0].includes('Call your bank now'));
    assert.ok(check.reporting.some((r) => r.id === '1930'));
  }
});

test('answers are warnings, never verdicts, and never ask for secrets', () => {
  for (const q of ['is this safe', 'my pin', 'unknown debit', 'kyc link', 'help me', 'I don’t recognize this transaction']) {
    const text = json(ask(q));
    assert.doesNotMatch(text, /\bis fraud\b|\bconfirmed fraud\b|\bdefinitely (a )?scam\b/i, q);
    assert.doesNotMatch(text, /(enter|share|send|tell us) your (otp|pin|password)/i, q);
  }
});
