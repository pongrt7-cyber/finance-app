const express = require('express');
const db = require('../db');
const { currentMonth, currentDate, todayParts } = require('../utils/date');
const router = express.Router();


function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function daysPassedInMonth(month) {
  const today = todayParts();
  if (currentMonth() !== month) return daysInMonth(month);
  return today.day;
}

// Dashboard summary for current month
router.get('/dashboard', (req, res) => {
  const month = currentMonth();
  const incomeRow = db.prepare("SELECT COALESCE(SUM(amount),0) AS amount FROM income_entries WHERE month = ? AND source IN ('manual','legacy')").get(month);
  const totalIncome = Number(incomeRow?.amount || 0);

  const totalRow = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total FROM expenses
    WHERE expense_date LIKE ?
  `).get(`${month}%`);
  const totalExpense = totalRow.total;

  const remaining = totalIncome - totalExpense;
  const usedPct = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 0;

  const totalDays = daysInMonth(month);
  const passed = daysPassedInMonth(month);
  const remainingDays = Math.max(totalDays - passed, 1);
  const dailyBudget = remaining > 0 ? remaining / remainingDays : 0;

  const byCategory = db.prepare(`
    SELECT COALESCE(c.name,'ไม่ระบุ') AS name, SUM(e.amount) AS total
    FROM expenses e LEFT JOIN categories c ON c.id = e.category_id
    WHERE e.expense_date LIKE ?
    GROUP BY c.id ORDER BY total DESC
  `).all(`${month}%`);

  const recent = db.prepare(`
    SELECT e.*, c.name AS category_name FROM expenses e
    LEFT JOIN categories c ON c.id = e.category_id
    ORDER BY e.expense_date DESC, e.expense_time DESC, e.id DESC LIMIT 10
  `).all();

  res.json({
    month,
    totalIncome,
    totalExpense,
    remaining,
    usedPct: Math.round(usedPct * 10) / 10,
    dailyBudget: Math.round(dailyBudget),
    byCategory,
    recent
  });
});

// Stats for a period: today | week | month | year
router.get('/period/:range', (req, res) => {
  const { range } = req.params;
  let from;

  const localToday = currentDate();
  if (range === 'today') from = localToday;
  else if (range === 'week') {
    const [year, month, day] = localToday.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() - 6);
    from = d.toISOString().slice(0, 10);
  } else if (range === 'month') from = currentMonth() + '-01';
  else if (range === 'year') from = currentDate().slice(0, 4) + '-01-01';
  else return res.status(400).json({ error: 'range à¹„à¸¡à¹ˆà¸–à¸¹à¸à¸•à¹‰à¸­à¸‡ (today|week|month|year)' });

  const to = currentDate();

  const income = Number(db.prepare(`
    SELECT COALESCE(SUM(amount),0) AS total FROM income_entries
    WHERE income_date BETWEEN ? AND ? AND source IN ('manual','legacy')
  `).get(from, to).total || 0);

  const total = db.prepare(`
    SELECT COALESCE(SUM(amount),0) AS total FROM expenses
    WHERE expense_date BETWEEN ? AND ?
  `).get(from, to).total;

  const byCategory = db.prepare(`
    SELECT COALESCE(c.name,'ไม่ระบุ') AS name, SUM(e.amount) AS total, COUNT(*) AS count
    FROM expenses e LEFT JOIN categories c ON c.id = e.category_id
    WHERE e.expense_date BETWEEN ? AND ?
    GROUP BY c.id ORDER BY total DESC
  `).all(from, to);

  const topExpense = db.prepare(`
    SELECT e.*, c.name AS category_name FROM expenses e
    LEFT JOIN categories c ON c.id = e.category_id
    WHERE e.expense_date BETWEEN ? AND ?
    ORDER BY e.amount DESC LIMIT 1
  `).get(from, to);

  const dailyTrend = db.prepare(`
    SELECT expense_date AS date, SUM(amount) AS total
    FROM expenses WHERE expense_date BETWEEN ? AND ?
    GROUP BY expense_date ORDER BY expense_date ASC
  `).all(from, to);

  res.json({ range, from, to, income, total, byCategory, topExpense, dailyTrend });
});

module.exports = router;
