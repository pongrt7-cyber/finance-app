const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const {
  normalizeCalendarYear,
  normalizeDateString,
  normalizeMonthString,
  dateText,
  toBangkokIso
} = require('../server/utils/date');
const { runBuddhistDateMigration } = require('../server/db/migrations/normalize-buddhist-dates');

test('normalizes two-digit Buddhist and Gregorian years', () => {
  assert.equal(normalizeCalendarYear(69), 2026);
  assert.equal(normalizeCalendarYear(68), 2025);
  assert.equal(normalizeCalendarYear(26), 2026);
  assert.equal(normalizeCalendarYear(2569), 2026);
  assert.equal(normalizeCalendarYear(2026), 2026);
});

test('normalizes dates and months without changing Gregorian values', () => {
  assert.equal(normalizeDateString('2569-12-02'), '2026-12-02');
  assert.equal(normalizeMonthString('2569-11'), '2026-11');
  assert.equal(normalizeDateString('2026-12-02'), null);
  assert.equal(normalizeMonthString('2026-12'), null);
  assert.equal(normalizeDateString('2569-02-30'), null);
});

test('Gmail date formatting converts Thai Buddhist years into Bangkok ISO timestamps', () => {
  assert.equal(toBangkokIso(69, 11, 2, 13, 13, 0), '2026-12-02T06:13:00.000Z');
  assert.equal(toBangkokIso(2569, 10, 30, 9, 13, 0), '2026-11-30T02:13:00.000Z');
  assert.equal(dateText('2569-12-02T06:13:00.000Z'), '2026-12-02');
});

test('database migration repairs expense, active income and goal dates once', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE expenses (id INTEGER PRIMARY KEY, amount REAL, expense_date TEXT, source TEXT);
    CREATE TABLE income_entries (id INTEGER PRIMARY KEY, amount REAL, income_date TEXT, month TEXT);
    CREATE TABLE savings_goals (id INTEGER PRIMARY KEY, target_date TEXT);
    INSERT INTO expenses VALUES (1, 120, '2569-12-01', 'gmail'), (2, 25, '2569-11-30', 'gmail'), (3, 60, '2026-12-02', 'manual');
    INSERT INTO income_entries VALUES (1, 9000, '2569-12-01', '2569-12'), (2, 500, '2026-11-30', '2026-11');
    INSERT INTO savings_goals VALUES (1, '2569-12-15');
  `);

  const result = runBuddhistDateMigration(db);
  assert.deepEqual(result, { skipped: false, expenses: 2, incomes: 1, goals: 1 });
  assert.equal(db.prepare('SELECT expense_date FROM expenses WHERE id=1').get().expense_date, '2026-12-01');
  assert.equal(db.prepare('SELECT expense_date FROM expenses WHERE id=2').get().expense_date, '2026-11-30');
  assert.equal(db.prepare('SELECT amount FROM expenses WHERE id=1').get().amount, 120);
  assert.equal(db.prepare('SELECT expense_date FROM expenses WHERE id=3').get().expense_date, '2026-12-02');
  assert.equal(db.prepare('SELECT income_date FROM income_entries WHERE id=1').get().income_date, '2026-12-01');
  assert.equal(db.prepare('SELECT month FROM income_entries WHERE id=1').get().month, '2026-12');
  assert.equal(db.prepare('SELECT target_date FROM savings_goals WHERE id=1').get().target_date, '2026-12-15');

  assert.deepEqual(runBuddhistDateMigration(db), { skipped: true, expenses: 0, incomes: 0, goals: 0 });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM expenses').get().count, 3);
  db.close();
});
