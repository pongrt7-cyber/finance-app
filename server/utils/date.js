const TZ = 'Asia/Bangkok';

function normalizeCalendarYear(value) {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 0) throw new RangeError('Invalid calendar year');
  if (year >= 2400 && year <= 2699) return year - 543;
  if (year < 100) return year >= 43 ? year + 1957 : year + 2000;
  return year;
}

function normalizeDateString(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const sourceYear = Number(match[1]);
  if (sourceYear < 2400 || sourceYear > 2699) return null;
  const year = normalizeCalendarYear(sourceYear);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(0);
  probe.setUTCHours(0, 0, 0, 0);
  probe.setUTCFullYear(year, month - 1, day);
  if (month < 1 || month > 12 || probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return `${year}-${match[2]}-${match[3]}`;
}

function normalizeMonthString(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const sourceYear = Number(match[1]);
  if (sourceYear < 2400 || sourceYear > 2699) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${normalizeCalendarYear(sourceYear)}-${match[2]}`;
}

function toBangkokIso(year, monthIndex, day, hour, minute, second) {
  year = normalizeCalendarYear(year);
  const utc = Date.UTC(year, Number(monthIndex), Number(day), Number(hour || 0), Number(minute || 0), Number(second || 0)) - (7 * 60 * 60 * 1000);
  const local = new Date(utc + (7 * 60 * 60 * 1000));
  if (local.getUTCFullYear() !== year || local.getUTCMonth() !== Number(monthIndex) || local.getUTCDate() !== Number(day)) return null;
  return new Date(utc).toISOString();
}

function todayParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const out = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return { year: Number(out.year), month: Number(out.month), day: Number(out.day) };
}

function currentDate() {
  const p = todayParts();
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function currentMonth() {
  return currentDate().slice(0, 7);
}

function dateText(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const out = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const year = normalizeCalendarYear(out.year);
  return `${year}-${out.month}-${out.day}`;
}

module.exports = { TZ, todayParts, currentDate, currentMonth, dateText, normalizeCalendarYear, normalizeDateString, normalizeMonthString, toBangkokIso };
