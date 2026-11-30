// Run with: node --test tests/statement.test.js tests/safety-check.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { buildStatement } = require('../safety-check.js');

const dir = path.join(__dirname, '..', 'data');
const sourceRows = require('../data/source/meridian-salary-account-feb-2026.json');
const scenario = require('../data/demo-scenario.json');
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'source', file))).digest('hex');

test('source files are unmodified copies of the public sample', () => {
  assert.equal(sha('meridian-salary-account-feb-2026.json'), '6ad200088539569d49433f1f841970646c18231ecbea7508a2d11f4b90230a45');
  assert.equal(sha('meridian-salary-account-feb-2026.csv'), '474690fbd790e899b66d764ebf085f5b09fda1fa559ba482aac0ec48ba042478');
});

test('CSV and JSON agree row for row', () => {
  const lines = fs.readFileSync(path.join(dir, 'source', 'meridian-salary-account-feb-2026.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
  assert.equal(lines.length, sourceRows.length);
  lines.forEach((line, i) => {
    const [date, description, withdrawal, deposit, balance] = line.split(',');
    const row = sourceRows[i];
    assert.deepEqual([date, description, withdrawal, deposit, balance], [row.date, row.description, row.withdrawal, row.deposit, row.balance]);
  });
});

test('source totals match the PDF header (opening 31,842.10 -> closing 1,05,412.10)', () => {
  const statement = buildStatement(sourceRows, { ...scenario, addedTransactions: [] });
  assert.equal(statement.sourceTotals.rows, 20);
  assert.equal(statement.opening, 31842.10);
  assert.equal(statement.closing, 105412.10);
  assert.equal(statement.closing, scenario.account.closingBalanceSource);
  assert.equal(statement.totals.debits, 118860.00);
  assert.equal(statement.totals.credits, 192430.00);
  assert.equal(statement.chainOk, true);
});

test('demo transaction is labelled and keeps the balance chain consistent', () => {
  const statement = buildStatement(sourceRows, scenario);
  const added = statement.transactions.filter((t) => t.addedForDemo);
  assert.equal(added.length, 1);
  assert.equal(added[0].amount, 9800);
  assert.equal(added[0].vpa, 'kycupdate.desk@ybl');
  assert.equal(statement.chainOk, true);
  assert.equal(statement.closing, 95612.10);
});

test('descriptions parse into readable names, channels and categories', () => {
  const statement = buildStatement(sourceRows, scenario);
  const byName = Object.fromEntries(statement.transactions.map((t) => [t.name, t]));
  assert.equal(byName['Metro Card Reload'].channel, 'UPI');
  assert.equal(byName['Metro Card Reload'].vpa, 'metrorail@oksbi');
  assert.equal(byName['Salary from Skyline Health Systems'].category, 'Income');
  assert.equal(byName['Apartment Rent'].category, 'Rent & bills');
  assert.equal(byName['Flexi Cap Fund'].category, 'Investments');
  assert.equal(byName['Bookloft Store'].channel, 'Card');
});
