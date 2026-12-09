(() => {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const money = value => '฿' + Number(value || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 });
  let requestId = 0;

  function ensureUI() {
    const view = document.getElementById('view-monthly');
    if (!view || document.getElementById('monthlySpendingCalendar')) return;
    const card = document.createElement('section');
    card.className = 'card spending-calendar-card';
    card.id = 'monthlySpendingCalendar';
    card.innerHTML =
      '<div class="calendar-card-head">' +
        '<div><p class="card-title">ปฏิทินรายจ่าย</p><p id="spendingCalendarMeta" class="calendar-meta">ยอดรวมรายวันของเดือนที่เลือก</p></div>' +
      '</div>' +
      '<div class="calendar-legend">' +
        '<span><i class="spend-swatch spend-lvl-0"></i>ไม่มีรายจ่าย</span>' +
        '<span><i class="spend-swatch spend-lvl-1"></i>น้อย</span>' +
        '<span><i class="spend-swatch spend-lvl-2"></i>ปานกลาง</span>' +
        '<span><i class="spend-swatch spend-lvl-3"></i>สูง</span>' +
        '<span><i class="spend-swatch spend-lvl-4"></i>สูงมาก</span>' +
      '</div>' +
      '<div id="spendingCalendarGrid" class="spending-calendar-grid" aria-label="ปฏิทินรายจ่ายรายเดือน"></div>' +
      '<div id="spendingCalendarDetail" class="calendar-day-detail"><p class="empty-note">เลือกวันที่ในปฏิทินเพื่อดูรายการที่จ่ายในวันนั้น</p></div>';
    const anchor = view.querySelector('.monthly-insights');
    if (anchor) anchor.before(card);
    else view.appendChild(card);

    const grid = document.getElementById('spendingCalendarGrid');
    grid.addEventListener('click', event => {
      const button = event.target.closest('[data-calendar-date]');
      if (button) showDay(button.dataset.calendarDate);
    });
  }

  function levelFor(amount, average) {
    if (amount <= 0) return 0;
    if (average <= 0) return 1;
    const ratio = amount / average;
    if (ratio <= 0.5) return 1;
    if (ratio <= 1) return 2;
    if (ratio <= 1.5) return 3;
    return 4;
  }

  function renderCalendar(data) {
    ensureUI();
    const grid = document.getElementById('spendingCalendarGrid');
    const meta = document.getElementById('spendingCalendarMeta');
    if (!grid) return;
    const month = data.month || document.getElementById('monthlySelect')?.value;
    if (!/^\d{4}-\d{2}$/.test(String(month || ''))) {
      grid.innerHTML = '<p class="empty-note">ไม่พบเดือนที่เลือก</p>';
      return;
    }
    const parts = month.split('-').map(Number);
    const year = parts[0], monthIndex = parts[1] - 1;
    const dayCount = new Date(year, monthIndex + 1, 0).getDate();
    const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    const daily = new Map((data.daily || []).map(row => [row.date, Number(row.total || 0)]));
    const total = Array.from(daily.values()).reduce((sum, value) => sum + value, 0);
    const average = total / dayCount;
    const activeDays = daily.size;
    if (meta) meta.textContent = activeDays + ' วันที่มีรายจ่าย · เฉลี่ย ' + money(average) + ' ต่อวันตามปฏิทิน · สีเทียบกับค่าเฉลี่ยของเดือน';
    const weekdays = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
    let html = weekdays.map(day => '<div class="calendar-weekday">' + day + '</div>').join('');
    for (let i = 0; i < offset; i++) html += '<div class="calendar-empty" aria-hidden="true"></div>';
    for (let day = 1; day <= dayCount; day++) {
      const date = year + '-' + String(monthIndex + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const amount = daily.get(date) || 0;
      const level = levelFor(amount, average);
      html += '<button type="button" class="calendar-day spend-lvl-' + level + '" style="--day-index:' + (day - 1) + '" data-calendar-date="' + date + '" aria-label="' + day + ' ' + money(amount) + '" title="' + date + ' · ' + money(amount) + '">' +
        '<span class="calendar-day-number">' + day + '</span>' +
        '<span class="calendar-day-amount">' + (amount > 0 ? money(amount) : '—') + '</span>' +
      '</button>';
    }
    grid.innerHTML = html;
  }

  async function showDay(date) {
    const detail = document.getElementById('spendingCalendarDetail');
    const grid = document.getElementById('spendingCalendarGrid');
    if (!detail || !grid) return;
    grid.querySelectorAll('.calendar-day').forEach(button => button.classList.toggle('selected', button.dataset.calendarDate === date));
    detail.innerHTML = '<p class="calendar-detail-loading">กำลังโหลดรายการของวันที่ ' + esc(date) + '...</p>';
    try {
      const rows = await API.get('/expenses/day/' + encodeURIComponent(date));
      const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
      const items = rows.length ? rows.map(row => {
        const merchant = String(row.merchant || '').trim();
        const looksLikeNotification = /transaction date:|reference no:|from account:|your (transfer|payment)|เรียนคุณ/i.test(merchant);
        const title = merchant && merchant.length <= 48 && !looksLikeNotification
          ? merchant : (row.category_name || 'รายจ่าย');
        const original = String(row.note || '').trim();
        const detail = original
          ? '<details class="calendar-expense-note"><summary>ดูรายละเอียดจากธนาคาร</summary><p>' + esc(original) + '</p></details>'
          : '';
        return '<div class="calendar-expense-row"><div class="calendar-expense-main"><span class="calendar-expense-title">' + esc(title) + '</span>' + detail + '</div><b class="calendar-expense-amount">' + money(row.amount) + '</b></div>';
      }).join('') : '<p class="empty-note">วันนี้ไม่มีรายการรายจ่าย</p>';
      detail.innerHTML = '<div class="calendar-detail-head"><strong>' + esc(new Date(date + 'T00:00:00').toLocaleDateString('th-TH', { day:'numeric', month:'short', year:'numeric' })) + '</strong><b>' + money(total) + '</b></div>' + items;
    } catch (error) {
      detail.innerHTML = '<p class="empty-note">' + esc(error.message || 'โหลดรายการไม่สำเร็จ') + '</p>';
    }
  }

  async function loadCalendar() {
    ensureUI();
    const select = document.getElementById('monthlySelect');
    const month = select?.value;
    if (!month) return;
    const currentRequest = ++requestId;
    const grid = document.getElementById('spendingCalendarGrid');
    if (grid) grid.innerHTML = '<div class="calendar-loading">กำลังโหลดปฏิทิน...</div>';
    try {
      const data = await API.get('/monthly/month/' + encodeURIComponent(month));
      if (currentRequest !== requestId || document.getElementById('monthlySelect')?.value !== month) return;
      renderCalendar(data);
    } catch (error) {
      if (currentRequest === requestId && grid) grid.innerHTML = '<p class="empty-note">' + esc(error.message || 'โหลดปฏิทินไม่สำเร็จ') + '</p>';
    }
  }

  function injectStyles() {
    if (document.getElementById('spendingCalendarStyles')) return;
    const style = document.createElement('style');
    style.id = 'spendingCalendarStyles';
    style.textContent =
      '.calendar-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px}' +
      '.calendar-meta{font-size:11.5px;color:var(--muted);margin:4px 0 0}' +
      '.calendar-legend{display:flex;gap:9px 12px;flex-wrap:wrap;margin:10px 0 13px;font-size:10.5px;color:var(--muted)}' +
      '.calendar-legend span{display:inline-flex;align-items:center;gap:5px}' +
      '.spend-swatch{display:inline-block;width:11px;height:11px;border-radius:3px;border:1px solid rgba(30,42,68,.08)}' +
      '.spending-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}' +
      '.calendar-weekday{text-align:center;font-size:10.5px;font-weight:700;color:var(--muted);padding:4px 0}' +
      '.calendar-empty{min-width:0;aspect-ratio:1.08}' +
      '.calendar-day{min-width:0;aspect-ratio:1.08;border:1px solid transparent;border-radius:8px;padding:5px 3px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;cursor:pointer;color:var(--navy);font-family:inherit}' +
      '.calendar-day-number{font-size:11px;font-weight:700;line-height:1.1}' +
      '.calendar-day-amount{font-size:8.5px;line-height:1.1;white-space:nowrap;font-family:"IBM Plex Mono",monospace;font-weight:600;max-width:100%;overflow:hidden;text-overflow:clip}' +
      '.spend-lvl-0{background:#F0EEE8;border-color:#E1DDD2;color:#8B8371}' +
      '.spend-lvl-1{background:#DCEFE2;border-color:#C9E3D2}' +
      '.spend-lvl-2{background:#A9D9B8;border-color:#8CC9A2}' +
      '.spend-lvl-3{background:#F3D78C;border-color:#E9C76D}' +
      '.spend-lvl-4{background:#EFAE80;border-color:#E6965E;color:#5A2D18}' +
      '.calendar-day.selected{outline:2px solid var(--navy);outline-offset:1px}' +
      '.calendar-day:focus-visible{outline:2px solid var(--navy);outline-offset:2px}' +
      '.calendar-day-detail{margin-top:14px;padding-top:12px;border-top:1px solid var(--hairline)}' +
      '.calendar-detail-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;color:var(--navy)}' +
      '.calendar-detail-head div{display:flex;flex-direction:column;gap:2px}.calendar-detail-head span{font-size:11px;color:var(--muted)}' +
      '.calendar-detail-head>b{font:700 17px "IBM Plex Mono",monospace;color:var(--ink-red);white-space:nowrap}' +
      '.calendar-expense-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px dashed var(--hairline)}' +
      '.calendar-expense-main{min-width:0;display:flex;flex:1;flex-direction:column;gap:3px}' +
      '.calendar-expense-title{min-width:0;font-size:12.5px;color:var(--navy);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.calendar-expense-note{min-width:0;font-size:10.5px;color:var(--muted)}' +
      '.calendar-expense-note summary{cursor:pointer;list-style:none;width:max-content;max-width:100%}' +
      '.calendar-expense-note summary::-webkit-details-marker{display:none}' +
      '.calendar-expense-note summary:after{content:" +";margin-left:4px}' +
      '.calendar-expense-note[open] summary:after{content:" −"}' +
      '.calendar-expense-note p{margin:5px 0 2px;max-height:160px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:10.5px;line-height:1.5;color:var(--muted)}' +
      '.calendar-expense-amount{font:600 12px "IBM Plex Mono",monospace;color:var(--ink-red);white-space:nowrap}' +
      '.calendar-detail-loading,.calendar-loading{padding:12px;text-align:center;color:var(--muted);font-size:12px}' +
      '@media(max-width:390px){.spending-calendar-grid{gap:3px}.calendar-day{padding:4px 1px}.calendar-day-amount{font-size:7.5px}.calendar-legend{gap:7px 9px;font-size:9.5px}}';
    document.head.appendChild(style);
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    ensureUI();
    const originalOpenMonthly = window.openMonthly;
    if (typeof originalOpenMonthly === 'function') {
      window.openMonthly = function() {
        const result = originalOpenMonthly.apply(this, arguments);
        loadCalendar();
        return result;
      };
    }
    ['monthlyPrev', 'monthlyNext', 'monthlySelect'].forEach(id => {
      const element = document.getElementById(id);
      if (!element) return;
      element.addEventListener(id === 'monthlySelect' ? 'change' : 'click', () => {
        window.setTimeout(loadCalendar, 80);
      });
    });
  });
})();