let categories = [];
let categoryMemoRules = [];
let categoryMemoCategories = [];
let categoryMemoLimit = 6;
let categoryMemoExpandedId = null;
let trendChart = null;
let chartJsPromise = null;
let currentTxnTab = 'expense';
let currentStatsRange = 'month';
let currentPayment = 'โอน';
let editingExpenseId = null;
let editingExpenseDate = null;
let editingExpenseTime = null;
let dashboardExpenseHistoryOpen = false;

function fmt(n) {
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : '';
  return sign + '฿' + Math.abs(num).toLocaleString('th-TH', { maximumFractionDigits: 0 });
}
function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function firstOfMonth() {
  return localDateStr().slice(0, 7) + '-01';
}
function todayStr() {
  return localDateStr();
}

/* ---------------- Navigation ---------------- */
function switchView(view) {
  if (view === 'gmail' && typeof window.openGmail === 'function') { window.openGmail(); return; }
  if (view === 'monthly' && typeof window.openMonthly === 'function') { window.openMonthly(); return; }
  if (view === 'gmail-audit' && typeof window.openGmailAudit === 'function') { window.openGmailAudit(); return; }
  const target = document.getElementById(`view-${view}`);
  if (!target) return;
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  target.classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  if (view === 'dashboard') loadDashboard();
  if (view === 'stats') loadStats(currentStatsRange);
  if (view === 'settings') loadSettings();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});
const latestBoxBtn = document.getElementById('latestBoxBtn');
const latestBoxPanel = document.getElementById('latestBoxPanel');
const latestBoxClose = document.getElementById('latestBoxClose');
latestBoxBtn?.addEventListener('click', event => { event.stopPropagation(); if (latestBoxPanel?.classList.contains('hidden')) { latestBoxPanel.classList.remove('hidden'); latestBoxBtn.setAttribute('aria-expanded', 'true'); } else closeLatestBox(); });
latestBoxClose?.addEventListener('click', closeLatestBox);
latestBoxPanel?.addEventListener('click', event => event.stopPropagation());
document.addEventListener('click', event => { if (!event.target.closest('#latestBoxPanel') && !event.target.closest('#latestBoxBtn')) closeLatestBox(); });

const dashboardExpenseHistoryBtn = document.getElementById('dashExpenseHistoryBtn');
dashboardExpenseHistoryBtn?.addEventListener('click', toggleDashboardExpenseHistory);

async function toggleDashboardExpenseHistory() {
  const panel = document.getElementById('dashboardExpenseHistory');
  if (!panel) return;
  dashboardExpenseHistoryOpen = !dashboardExpenseHistoryOpen;
  panel.classList.toggle('hidden', !dashboardExpenseHistoryOpen);
  dashboardExpenseHistoryBtn?.setAttribute('aria-expanded', String(dashboardExpenseHistoryOpen));
  if (dashboardExpenseHistoryOpen) await loadDashboardExpenseHistory();
}

async function loadDashboardExpenseHistory(monthOverride) {
  const content = document.getElementById('dashboardExpenseHistoryContent');
  const monthLabel = document.getElementById('dashboardExpenseHistoryMonth');
  if (!content) return;
  content.innerHTML = '<p class="dashboard-expense-loading">&#3585;&#3635;&#3621;&#3633;&#3591;&#3650;&#3627;&#3621;&#3604;&#3619;&#3634;&#3618;&#3585;&#3634;&#3619;...</p>';
  try {
    const month = monthOverride || localDateStr().slice(0, 7);
    const parts = month.split('-').map(Number);
    const lastDay = new Date(parts[0], parts[1], 0).getDate();
    const from = month + '-01';
    const to = month + '-' + String(lastDay).padStart(2, '0');
    const rows = await API.get('/expenses?from=' + from + '&to=' + to);
    if (monthLabel) monthLabel.textContent = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' }).format(new Date(month + '-01T00:00:00'));
    if (!rows.length) {
      content.innerHTML = '<p class="dashboard-expense-empty">&#3648;&#3604;&#3639;&#3629;&#3609;&#3609;&#3637;&#3657;&#3618;&#3633;&#3591;&#3652;&#3617;&#3656;&#3617;&#3637;&#3619;&#3634;&#3618;&#3592;&#3656;&#3634;&#3618;</p>';
      return;
    }
    const groups = new Map();
    rows.forEach(row => {
      const date = row.expense_date || 'unknown';
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(row);
    });
    content.innerHTML = [...groups.entries()].map(([date, items]) => {
      const dayTotal = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const dateLabel = date === 'unknown' ? '&#3652;&#3617;&#3656;&#3619;&#3632;&#3610;&#3640;&#3623;&#3633;&#3609;&#3607;&#3637;&#3656;' : new Intl.DateTimeFormat('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(date + 'T00:00:00'));
      const transactionRows = items.map(item => {
        const title = escHtml(item.merchant || item.category_name || '\u0e23\u0e32\u0e22\u0e08\u0e48\u0e32\u0e22');
        return '<div class="dashboard-expense-item"><span>' + title + '</span><b>' + fmt(item.amount) + '</b></div>';
      }).join('');
      return '<section class="dashboard-expense-day"><div class="dashboard-expense-day-head"><strong>' + dateLabel + '</strong><b>' + fmt(dayTotal) + '</b></div><div class="dashboard-expense-items">' + transactionRows + '</div></section>';
    }).join('');
  } catch (error) {
    content.innerHTML = '<p class="dashboard-expense-empty">&#3650;&#3627;&#3621;&#3604;&#3619;&#3634;&#3618;&#3585;&#3634;&#3619;&#3652;&#3617;&#3656;&#3626;&#3635;&#3648;&#3619;&#3655;&#3592; &#3621;&#3629;&#3591;&#3585;&#3604;&#3629;&#3637;&#3585;&#3588;&#3619;&#3633;&#3657;&#3591;</p>';
    showToast(error.message, 'error');
  }
}

/* ---------------- Dashboard ---------------- */
async function loadDashboard() {
  try {
    const budgetPromise = loadBudgetWidget();
    const d = await API.get('/stats/dashboard');
    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };
    setText('dashRemaining', fmt(d.remaining));
    setText('dashSalary', fmt(d.totalIncome));
    setText('dashIncome', fmt(d.totalIncome));
    setText('dashExpense', fmt(d.totalExpense));
    setText('dashExpenseHistoryAmount', fmt(d.totalExpense));
    setText('dashRemainStat', fmt(d.remaining));
    setText('dashSavingsPct', d.totalIncome > 0 ? (Math.max(0, d.remaining) / d.totalIncome * 100).toFixed(0) + '%' : '0%');
    setText('dashUsedPct', `ใช้ไป ${d.usedPct}%`);
    const usedBar = document.getElementById('dashUsedBar');
    if (usedBar) usedBar.style.width = Math.min(Math.max(d.usedPct, 0), 100) + '%';
    setText('dashDailyBudget', fmt(d.dailyBudget));

    renderCategoryBars(d.byCategory);
    renderLatestBox(d.recent || []);
    if (dashboardExpenseHistoryOpen) loadDashboardExpenseHistory(d.month);
    await budgetPromise;
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function renderCategoryBars(data) {
  const wrap = document.getElementById('categoryBars');
  if (!wrap) return;
  const totalEl = document.getElementById('categoryTotal');
  const total = data.reduce((sum, category) => sum + Number(category.total || 0), 0);
  if (totalEl) totalEl.textContent = fmt(total);
  const empty = document.getElementById('categoryEmpty');
  if (!empty) return;
  if (!data.length) {
    wrap.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  const max = Math.max(...data.map(c => c.total));
  wrap.innerHTML = data.map(c => `
    <div class="cat-bar-row">
      <span class="cat-bar-name">${c.name}</span>
      <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${(c.total / max * 100).toFixed(0)}%"></div></div>
      <span class="cat-bar-amt mono">${fmt(c.total)}</span>
    </div>
  `).join('');
}

function conciseExpenseName(item) {
  const merchant = String(item?.merchant || '').trim();
  const looksLikeNotification = /transaction date:|reference no:|from account:|your (transfer|payment)|เรียนคุณ/i.test(merchant);
  if (merchant && merchant.length <= 48 && !looksLikeNotification) return merchant;
  return String(item?.category_name || 'รายจ่าย');
}

function renderLatestBox(items) {
  const titleEl=document.getElementById('latestBoxTitle');
  const amountEl=document.getElementById('latestBoxAmount');
  const listEl=document.getElementById('latestBoxList');
  if(!titleEl||!amountEl||!listEl)return;
  const latest=items[0];
  titleEl.textContent=latest?conciseExpenseName(latest):'ยังไม่มีรายการ';
  amountEl.textContent=latest?'-'+fmt(latest.amount):'—';
  if(!items.length){listEl.innerHTML='<div class="latest-empty">ยังไม่มีรายการรายจ่าย</div>';return;}
  listEl.innerHTML=items.slice(0,8).map(e =>
    '<div class="latest-item"><div class="latest-item-main">' +
    '<span class="latest-item-title">'+escHtml(conciseExpenseName(e))+'</span>' +
    '<span class="latest-item-meta">'+escHtml(e.category_name||'ไม่ระบุ')+' · '+escHtml(e.expense_date||'')+(e.expense_time?' · '+escHtml(e.expense_time):'')+'</span></div>' +
    '<div class="latest-item-right"><span class="latest-item-amount">-'+fmt(e.amount)+'</span>' +
    '<span class="latest-item-actions"><button type="button" class="latest-edit" onclick="openEditExpense('+e.id+'); closeLatestBox();">แก้ไข</button>' +
    '<button type="button" class="latest-delete" onclick="deleteExpense('+e.id+')">ลบ</button></span></div></div>'
  ).join('');
}
function escHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function closeLatestBox(){document.getElementById('latestBoxPanel')?.classList.add('hidden');document.getElementById('latestBoxBtn')?.setAttribute('aria-expanded','false');}

async function loadBudgetWidget() {
  try {
    const budgets = await API.get('/budgets');
    const near = budgets.filter(b => b.monthly_limit > 0 && (b.spent / b.monthly_limit) >= 0.7);
    const widget = document.getElementById('budgetWidget');
    if (!near.length) { widget.classList.add('hidden'); return; }
    widget.classList.remove('hidden');

    document.getElementById('budgetList').innerHTML = near.map(b => {
      const pct = Math.min((b.spent / b.monthly_limit) * 100, 100);
      const cls = b.spent >= b.monthly_limit ? 'over' : pct >= 90 ? 'over' : pct >= 70 ? 'warn' : 'ok';
      return `
        <div class="budget-row">
          <div class="budget-row-top">
            <span>${b.category_name}</span>
            <b class="mono">${fmt(b.spent)} / ${fmt(b.monthly_limit)}</b>
          </div>
          <div class="budget-track"><div class="budget-fill ${cls}" style="width:${pct.toFixed(0)}%"></div></div>
        </div>
      `;
    }).join('');
  } catch {
    document.getElementById('budgetWidget').classList.add('hidden');
  }
}

/* ---------------- Edit / delete expense ---------------- */
async function openEditExpense(id) {
  try {
    const rows = await API.get('/expenses');
    const row = rows.find(r => r.id === id);
    if (!row) return showToast('ไม่พบรายการ', 'error');

    editingExpenseId = id;
    editingExpenseDate = row.expense_date || null;
    editingExpenseTime = row.expense_time || null;
    openTxnModal('expense');
    document.getElementById('expAmount').value = row.amount;
    document.getElementById('expCategory').value = row.category_name || '';
    document.querySelectorAll('#quickCategoryTags .tag-btn').forEach(b => b.classList.remove('active'));
    openCategoryMenu();
    const editCategory = categories.find(c => c.name === row.category_name);
    if (editCategory) selectQuickTag(editCategory.id);
    document.getElementById('expMerchant').value = row.merchant || '';
    selectPayment(row.payment_method === 'โอน' ? 'โอน' : 'เงินสด');
    document.querySelector('#formExpense .btn-primary').textContent = 'บันทึกการแก้ไข';
  } catch (e) { showToast(e.message, 'error'); }
}

async function deleteExpense(id) {
  if (!confirm('ลบรายการนี้?')) return;
  try {
    await API.del(`/expenses/${id}`);
    showToast('ลบรายการแล้ว', 'success');
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

function selectPayment(method) {
  currentPayment = method;
  document.querySelectorAll('#paymentTags .tag-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.payment === method);
  });
}

async function loadCategories() {
  categories = await API.get('/categories');
  const list = document.getElementById('categoryMenu');
  if (list) renderCategoryMenu('');

  const quickNames = ['ค่ากิน', 'ค่าน้ำมัน', 'ค่าห้อง', 'ค่าเน็ต'];
  const quickWrap = document.getElementById('quickCategoryTags');
  quickWrap.innerHTML = categories
    .filter(c => quickNames.includes(c.name))
    .map(c => `<button type="button" class="tag-btn" data-id="${c.id}" onclick="selectQuickTag(${c.id})">${c.name}</button>`)
    .join('');
}

function selectQuickTag(categoryId) {
  const category = categories.find(c => Number(c.id) === Number(categoryId));
  if (!category) return;
  document.getElementById('expCategory').value = category.name;
  document.querySelectorAll('#quickCategoryTags .tag-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.id) === Number(categoryId));
  });
}

async function resolveCategoryId(name) {
  const categoryName = String(name || '').trim();
  if (!categoryName) return null;
  const existing = categories.find(c => c.name.trim().toLowerCase() === categoryName.toLowerCase());
  if (existing) return Number(existing.id);

  const created = await API.post('/categories', { name: categoryName });
  const category = { id: Number(created.id), name: created.name };
  categories.push(category);

  return category.id;
}

/* ---------------- Modal: add transaction ---------------- */
function openTxnModal(tab) {
  document.getElementById('modalTxn').classList.remove('hidden');
  switchTxnTab(tab);
}
function openAddTxn(tab) {
  editingExpenseId = null;
  openTxnModal(tab);
}
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
  editingExpenseId = null;
  editingExpenseDate = null;
  editingExpenseTime = null;
}

function switchTxnTab(tab) {
  currentTxnTab = tab;
  document.getElementById('tabExpense').classList.toggle('active', tab === 'expense');
  document.getElementById('tabIncome').classList.toggle('active', tab === 'income');
  document.getElementById('formExpense').classList.toggle('hidden', tab !== 'expense');
  document.getElementById('formIncome').classList.toggle('hidden', tab !== 'income');

  if (tab === 'expense') {
    document.getElementById('expAmount').value = '';
    document.getElementById('expMerchant').value = '';
    document.getElementById('expCategory').value = '';
    document.querySelectorAll('#quickCategoryTags .tag-btn').forEach(b => b.classList.remove('active'));
    if (!editingExpenseId) {
      selectPayment('โอน');
      document.querySelector('#formExpense .btn-primary').textContent = 'บันทึกรายจ่าย';
    }
  } else {
    prefillIncome();
  }
}

async function prefillIncome() {
  try {
    const current = await API.get('/income/current');
    const salary = (current.entries || []).find(e => e.type === 'salary');
    const type = document.getElementById('incType').value;
    document.getElementById('incomeUnlockBox').classList.toggle('hidden', type !== 'salary' || !salary?.locked);
    document.getElementById('incAmount').value = type === 'salary' ? (salary?.amount || '') : '';
    document.getElementById('incTitle').value = type === 'salary' ? (salary?.title || 'เงินเดือนหลัก') : '';
    document.getElementById('incDate').value = type === 'salary' ? (salary?.income_date || todayStr()) : todayStr();
    renderIncomeEntries(current.entries || []);
  } catch { /* ignore */ }
}

function renderIncomeEntries(entries) {
  const wrap = document.getElementById('incomeEntryList');
  if (!wrap) return;
  const labels = { salary:'เงินเดือนหลัก', side:'รายได้เสริม', freelance:'ฟรีแลนซ์', bonus:'โบนัส', refund:'เงินคืน', other:'รายรับอื่นๆ' };
  // This list is specifically for entries the user typed into the app.
  // Gmail-imported credits remain available in Gmail/import history, not mixed here.
  const manualEntries = (entries || []).filter(e => e.source === 'manual' || e.source === 'legacy');
  const manualTotal = manualEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  wrap.innerHTML = `
    <div class="income-list-heading">รายการที่บันทึกเอง <span>${manualEntries.length} รายการ · ${fmt(manualTotal)}</span></div>
    ${manualEntries.length ? manualEntries.map(e => `
      <div class="income-entry-row">
        <div><b>${escHtml(e.title || labels[e.type] || 'รายรับ')}</b><small>${escHtml(e.income_date)} · ${labels[e.type] || 'รายรับอื่นๆ'}</small></div>
        <strong class="mono pos">+${fmt(e.amount)}</strong>
        ${e.locked ? '<span class="income-lock">ล็อก</span>' : `<button type="button" class="income-delete" onclick="deleteIncome(${e.id})">ลบ</button>`}
      </div>`).join('') : '<p class="empty-note">ยังไม่มีรายการที่บันทึกเองในเดือนนี้</p>'}
  `;
}

/* ---------------- Save expense ---------------- */
async function saveExpense() {
  const amount = parseFloat(document.getElementById('expAmount').value);
  const categoryName = document.getElementById('expCategory').value.trim();
  const merchant = document.getElementById('expMerchant').value.trim();
  const payment_method = currentPayment;
  if (!amount || amount <= 0) return showToast('กรุณาระบุจำนวนเงิน', 'error');
  if (!categoryName) return showToast('กรุณาเลือกหรือพิมพ์หมวดหมู่', 'error');

  const now = new Date();
  try {
    const category_id = await resolveCategoryId(categoryName);
    if (editingExpenseId) {
      await API.put(`/expenses/${editingExpenseId}`, {
        amount, category_id, merchant: merchant || null,
        payment_method,
        expense_date: editingExpenseDate || localDateStr(now),
        expense_time: editingExpenseTime || now.toTimeString().slice(0, 5)
      });
      showToast('แก้ไขรายการแล้ว', 'success');
    } else {
      const result = await API.post('/expenses', {
        amount, category_id, merchant: merchant || null,
        payment_method,
        expense_date: localDateStr(now),
        expense_time: now.toTimeString().slice(0, 5),
        source: 'manual'
      });
      showToast(
        result?.duplicate ? 'พบรายการเดิมแล้ว ไม่ได้สร้างรายการซ้ำ' : 'บันทึกรายจ่ายแล้ว',
        result?.duplicate ? 'error' : 'success'
      );
    }
    closeModal('modalTxn');
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

/* ---------------- Save income ---------------- */
async function saveIncome() {
  const amount = parseFloat(document.getElementById('incAmount').value);
  const type = document.getElementById('incType').value;
  const title = document.getElementById('incTitle').value.trim();
  const income_date = document.getElementById('incDate').value || todayStr();
  if (!amount || amount <= 0) return showToast('กรุณาระบุจำนวนเงิน', 'error');
  if (!title) return showToast('กรุณาระบุชื่อรายการ', 'error');

  const unlockBox = document.getElementById('incomeUnlockBox');
  try {
    if (type === 'salary' && !unlockBox.classList.contains('hidden')) {
      const password = document.getElementById('unlockPassword').value;
      const { token } = await API.post('/auth/unlock', { password });
      API.setToken(token);
    }
    await API.post('/income', { amount, type, title, income_date });
    showToast('บันทึกรายรับแล้ว', 'success');
    await prefillIncome();
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

async function deleteIncome(id) {
  if (!confirm('ลบรายรับรายการนี้?')) return;
  try {
    await API.del(`/income/${id}`);
    showToast('ลบรายรับแล้ว', 'success');
    await prefillIncome();
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

document.getElementById('incType')?.addEventListener('change', prefillIncome);

/* ---------------- Stats view ---------------- */
document.querySelectorAll('#statsRangeTabs .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#statsRangeTabs .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentStatsRange = btn.dataset.range;
    loadStats(currentStatsRange);
  });
});

function ensureChartJs() {
  if (window.Chart) return Promise.resolve();
  if (!chartJsPromise) {
    chartJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4';
      script.onload = resolve;
      script.onerror = () => { chartJsPromise = null; reject(new Error('โหลดกราฟไม่สำเร็จ กรุณาลองใหม่')); };
      document.head.appendChild(script);
    });
  }
  return chartJsPromise;
}

async function loadStats(range) {
  try {
    const [d] = await Promise.all([API.get(`/stats/period/${range}`), ensureChartJs()]);
    document.getElementById('statTotal').textContent = fmt(d.total);
    document.getElementById('statTop').textContent = d.topExpense ? fmt(d.topExpense.amount) : fmt(0);

    const list = document.getElementById('statCategoryList');
    list.innerHTML = d.byCategory.length
      ? d.byCategory.map(c => `
        <li class="plain">
          <div class="ledger-main">
            <p class="ledger-title">${c.name}</p>
            <p class="ledger-sub">${c.count} รายการ</p>
          </div>
          <span class="ledger-amt neg mono">-${fmt(c.total)}</span>
        </li>
      `).join('')
      : '<li class="plain empty-note">ยังไม่มีรายจ่ายช่วงนี้</li>';

    // รายรับและรายจ่ายใช้ช่วงวันที่เดียวกัน และนับเฉพาะรายรับที่บันทึกเอง
    renderTrendChart(d.income, d.total);
  } catch (e) { showToast(e.message, 'error'); }
}

function renderTrendChart(income, expense) {
  const ctx = document.getElementById('chartTrend');
  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['รายรับ', 'รายจ่าย'],
      datasets: [{
        data: [income, expense],
        backgroundColor: ['#2E6B4D', '#B23A2E'],
        borderRadius: 6,
        barThickness: 48
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { font: { family: 'IBM Plex Mono' } } } }
    }
  });
}

/* ---------------- Settings ---------------- */
async function loadSettings() {
  document.getElementById('setAdminPass').value = '';
  await loadCategoryMemos();
}

async function loadCategoryMemos() {
  const host = document.getElementById('categoryMemoList');
  if (!host) return;
  host.innerHTML = '<p class="empty-note">กำลังโหลดรายการความจำ...</p>';
  try {
    const [rules, availableCategories] = await Promise.all([
      API.get('/category-rules'),
      categories.length ? Promise.resolve(categories) : API.get('/categories')
    ]);
    categoryMemoRules = Array.isArray(rules) ? rules : [];
    categoryMemoCategories = Array.isArray(availableCategories) ? availableCategories : [];
    categoryMemoLimit = 6;
    categoryMemoExpandedId = null;
    const filter = document.getElementById('categoryMemoFilter');
    if (filter) {
      const current = filter.value || 'all';
      filter.innerHTML = '<option value="all">ทุกหมวดหมู่</option>' + categoryMemoCategories
        .map(c => `<option value="${Number(c.id)}">${escHtml(c.name)}</option>`).join('');
      filter.value = [...filter.options].some(o => o.value === current) ? current : 'all';
    }
    renderCategoryMemos();
  } catch (error) {
    host.innerHTML = `<p class="empty-note">โหลดรายการความจำไม่สำเร็จ: ${escHtml(error.message)}</p>`;
  }
}

function filterCategoryMemos() {
  categoryMemoLimit = 6;
  categoryMemoExpandedId = null;
  renderCategoryMemos();
}

function toggleCategoryMemo(id) {
  categoryMemoExpandedId = Number(categoryMemoExpandedId) === Number(id) ? null : Number(id);
  renderCategoryMemos();
}

function showMoreCategoryMemos() {
  categoryMemoLimit += 6;
  renderCategoryMemos();
}

function renderCategoryMemos() {
  const host = document.getElementById('categoryMemoList');
  if (!host) return;
  const query = (document.getElementById('categoryMemoSearch')?.value || '').trim().toLocaleLowerCase('th-TH');
  const categoryId = document.getElementById('categoryMemoFilter')?.value || 'all';
  const matched = categoryMemoRules.filter(rule => {
    const categoryName = rule.category_name || categoryMemoCategories.find(c => Number(c.id) === Number(rule.category_id))?.name || '';
    const text = `${rule.pattern || ''} ${categoryName}`.toLocaleLowerCase('th-TH');
    return (categoryId === 'all' || Number(rule.category_id) === Number(categoryId)) && (!query || text.includes(query));
  });
  const summary = document.getElementById('categoryMemoSummary');
  if (summary) summary.innerHTML = `<strong>${matched.length.toLocaleString('th-TH')} รายการ</strong><span>จากทั้งหมด ${categoryMemoRules.length.toLocaleString('th-TH')} ความจำ</span>`;
  const moreWrap = document.getElementById('categoryMemoMoreWrap');
  if (!categoryMemoRules.length) {
    host.innerHTML = '<div class="memo-empty"><strong>ยังไม่มีความจำหมวดหมู่</strong><p>เมื่อแก้หมวดหมู่รายการ ระบบจะจดจำชื่อร้านหรือผู้รับที่ตรงกันไว้ให้</p></div>';
    moreWrap?.classList.add('hidden');
    return;
  }
  if (!matched.length) {
    host.innerHTML = '<div class="memo-empty"><strong>ไม่พบรายการที่ค้นหา</strong><p>ลองเปลี่ยนคำค้นหรือเลือกดูทุกหมวดหมู่</p></div>';
    moreWrap?.classList.add('hidden');
    return;
  }
  const visible = matched.slice(0, categoryMemoLimit);
  host.innerHTML = visible.map(rule => {
    const categoryName = rule.category_name || categoryMemoCategories.find(c => Number(c.id) === Number(rule.category_id))?.name || 'ยังไม่ระบุหมวดหมู่';
    const options = categoryMemoCategories.map(category =>
      `<option value="${Number(category.id)}" ${Number(category.id) === Number(rule.category_id) ? 'selected' : ''}>${escHtml(category.name)}</option>`
    ).join('');
    const date = rule.updated_at ? new Date(String(rule.updated_at).replace(' ', 'T') + (String(rule.updated_at).includes('Z') ? '' : 'Z')) : null;
    const dateLabel = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : 'ไม่ระบุวันที่';
    const expanded = Number(categoryMemoExpandedId) === Number(rule.id);
    const id = Number(rule.id);
    return `<article class="memo-rule${expanded ? ' expanded' : ''}" data-memo-id="${id}">
      <button type="button" class="memo-rule-trigger" aria-expanded="${expanded}" aria-controls="memo-details-${id}" onclick="toggleCategoryMemo(${id})">
        <span class="memo-rule-summary"><span class="memo-rule-label">ข้อความที่ระบบจดจำ</span><strong class="memo-rule-preview">${escHtml(rule.pattern)}</strong></span>
        <span class="memo-rule-status"><span class="memo-category-badge">${escHtml(categoryName)}</span><span class="memo-rule-chevron" aria-hidden="true">⌄</span></span>
      </button>
      <div class="memo-rule-details${expanded ? '' : ' hidden'}" id="memo-details-${id}">
        <div class="memo-rule-full"><span>ข้อความเต็ม</span><p>${escHtml(rule.pattern)}</p></div>
        <div class="memo-rule-meta"><span>นำไปใช้แล้ว ${Number(rule.use_count || 0).toLocaleString('th-TH')} ครั้ง</span><span>แก้ไขล่าสุด ${dateLabel}</span></div>
        <div class="memo-rule-edit"><label><span>หมวดหมู่ที่ต้องการให้ระบบใช้</span><select class="field-input memo-category" aria-label="เลือกหมวดหมู่ใหม่">${options}</select></label><div class="memo-rule-actions"><button type="button" class="btn-secondary" onclick="saveCategoryMemo(${id}, this)">บันทึกหมวดหมู่</button><button type="button" class="memo-delete" onclick="deleteCategoryMemo(${id}, this)">ลบความจำนี้</button></div></div>
      </div>
    </article>`;
  }).join('');
  if (moreWrap) {
    moreWrap.classList.toggle('hidden', visible.length >= matched.length);
    const button = moreWrap.querySelector('button');
    if (button) button.textContent = `แสดงเพิ่มอีก ${Math.min(6, matched.length - visible.length)} รายการ`;
  }
}

async function saveCategoryMemo(id, button) {
  const row = button.closest('[data-memo-id]');
  const category_id = Number(row?.querySelector('select')?.value);
  if (!category_id) return showToast('กรุณาเลือกหมวดหมู่', 'error');
  button.disabled = true;
  try {
    await API.put(`/category-rules/${id}`, { category_id });
    showToast('เปลี่ยนหมวดหมู่ของความจำแล้ว', 'success');
    await loadCategoryMemos();
  } catch (error) { showToast(error.message, 'error'); }
  finally { button.disabled = false; }
}

async function deleteCategoryMemo(id, button) {
  if (!confirm('ต้องการลบความจำนี้ใช่ไหม? ระบบจะไม่ใช้ความจำนี้กับรายการใหม่ แต่รายการรายจ่ายเดิมจะไม่ถูกลบหรือเปลี่ยนแปลง')) return;
  button.disabled = true;
  try {
    await API.del(`/category-rules/${id}`);
    showToast('ลบความจำแล้ว', 'success');
    await loadCategoryMemos();
  } catch (error) { showToast(error.message, 'error'); button.disabled = false; }
}

async function saveAdminPassword() {
  const pass = document.getElementById('setAdminPass').value;
  if (!pass || pass.length < 4) return showToast('รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร', 'error');
  try {
    await API.post('/settings', { admin_pass: pass });
    showToast('เปลี่ยนรหัสผ่านแล้ว', 'success');
    document.getElementById('setAdminPass').value = '';
  } catch (e) { showToast(e.message, 'error'); }
}

/* ---------------- Init ---------------- */
(async function init() {
  const categoriesPromise = loadCategories();
  const dashboardPromise = loadDashboard();
  await categoriesPromise;
  initCategoryPicker();
  await dashboardPromise;
})();


/* ---------------- Custom category dropdown ---------------- */
function closeCategoryMenu() {
  const menu = document.getElementById('categoryMenu');
  const input = document.getElementById('expCategory');
  const toggle = document.getElementById('categoryToggle');
  if (!menu) return;
  menu.classList.add('hidden');
  input?.setAttribute('aria-expanded', 'false');
  toggle?.setAttribute('aria-expanded', 'false');
}

function openCategoryMenu() {
  renderCategoryMenu(document.getElementById('expCategory')?.value || '');
  document.getElementById('categoryMenu')?.classList.remove('hidden');
  document.getElementById('expCategory')?.setAttribute('aria-expanded', 'true');
  document.getElementById('categoryToggle')?.setAttribute('aria-expanded', 'true');
}

function renderCategoryMenu(query = '') {
  const menu = document.getElementById('categoryMenu');
  if (!menu) return;
  const q = String(query).trim().toLowerCase();
  const filtered = categories.filter(c => c.name.toLowerCase().includes(q));
  menu.innerHTML = '';

  filtered.forEach(category => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'category-option';
    item.setAttribute('role', 'option');
    item.textContent = category.name;
    item.addEventListener('mousedown', e => e.preventDefault());
    item.addEventListener('click', () => selectCategory(category));
    menu.appendChild(item);
  });

  const exact = categories.some(c => c.name.trim().toLowerCase() === q && q);
  if (q && !exact) {
    const create = document.createElement('button');
    create.type = 'button';
    create.className = 'category-option category-create';
    create.setAttribute('role', 'option');
    create.textContent = `เพิ่มหมวด “${String(query).trim()}”`;
    create.addEventListener('mousedown', e => e.preventDefault());
    create.addEventListener('click', () => {
      document.getElementById('expCategory').value = String(query).trim();
      document.querySelectorAll('#quickCategoryTags .tag-btn').forEach(b => b.classList.remove('active'));
      closeCategoryMenu();
      document.getElementById('expCategory').focus();
    });
    menu.appendChild(create);
  }

  if (!menu.children.length) {
    const empty = document.createElement('div');
    empty.className = 'category-empty';
    empty.textContent = 'ไม่พบหมวดหมู่นี้';
    menu.appendChild(empty);
  }
}

function selectCategory(category) {
  document.getElementById('expCategory').value = category.name;
  document.querySelectorAll('#quickCategoryTags .tag-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.id) === Number(category.id));
  });
  closeCategoryMenu();
}

function initCategoryPicker() {
  const input = document.getElementById('expCategory');
  const toggle = document.getElementById('categoryToggle');
  const picker = document.getElementById('categoryPicker');
  if (!input || !toggle || !picker) return;
  toggle.addEventListener('click', () => {
    const menu = document.getElementById('categoryMenu');
    menu.classList.contains('hidden') ? openCategoryMenu() : closeCategoryMenu();
  });
  input.addEventListener('focus', openCategoryMenu);
  input.addEventListener('input', () => renderCategoryMenu(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeCategoryMenu();
    if (e.key === 'ArrowDown') { e.preventDefault(); openCategoryMenu(); }
  });
  document.addEventListener('click', e => {
    if (!picker.contains(e.target)) closeCategoryMenu();
  });
}
