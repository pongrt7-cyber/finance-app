const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

test('schema creates indexes for date-based financial summaries', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const schema = fs.readFileSync(path.join(__dirname, '..', 'server', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    const names = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map(row => row.name));
    for (const name of [
      'idx_expenses_date_time',
      'idx_expenses_source_date',
      'idx_income_entries_month_source',
      'idx_income_entries_date_source'
    ]) {
      assert.equal(names.has(name), true, name);
    }
  } finally {
    db.close();
  }
});
