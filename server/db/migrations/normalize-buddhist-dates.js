const { normalizeDateString, normalizeMonthString } = require('../../utils/date');

const MIGRATION_KEY = 'migration_buddhist_era_dates_20261202';

function runBuddhistDateMigration(database) {
  if (database.prepare('SELECT value FROM settings WHERE key=?').get(MIGRATION_KEY)) {
    return { skipped: true, expenses: 0, incomes: 0, goals: 0 };
  }

  const counts = { skipped: false, expenses: 0, incomes: 0, goals: 0 };
  database.exec('BEGIN IMMEDIATE');
  try {
    const updateExpense = database.prepare('UPDATE expenses SET expense_date=? WHERE id=?');
    for (const row of database.prepare('SELECT id, expense_date FROM expenses').all()) {
      const normalized = normalizeDateString(row.expense_date);
      if (normalized && normalized !== row.expense_date) {
        updateExpense.run(normalized, row.id);
        counts.expenses++;
      }
    }

    const updateIncome = database.prepare('UPDATE income_entries SET income_date=?, month=? WHERE id=?');
    for (const row of database.prepare('SELECT id, income_date, month FROM income_entries').all()) {
      const normalizedDate = normalizeDateString(row.income_date);
      const normalizedMonth = normalizeMonthString(row.month);
      if (normalizedDate || normalizedMonth) {
        updateIncome.run(normalizedDate || row.income_date, normalizedMonth || row.month, row.id);
        counts.incomes++;
      }
    }

    const updateGoal = database.prepare('UPDATE savings_goals SET target_date=? WHERE id=?');
    for (const row of database.prepare('SELECT id, target_date FROM savings_goals WHERE target_date IS NOT NULL').all()) {
      const normalized = normalizeDateString(row.target_date);
      if (normalized && normalized !== row.target_date) {
        updateGoal.run(normalized, row.id);
        counts.goals++;
      }
    }

    database.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(MIGRATION_KEY, JSON.stringify({ ...counts, completedAt: new Date().toISOString() }));
    database.exec('COMMIT');
    return counts;
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch {}
    throw error;
  }
}

module.exports = { runBuddhistDateMigration, MIGRATION_KEY };
