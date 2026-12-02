const GENERIC_MERCHANTS = new Set([
  '\u0e44\u0e21\u0e48\u0e23\u0e30\u0e1a\u0e38', '\u0e23\u0e32\u0e22\u0e08\u0e48\u0e32\u0e22', '\u0e04\u0e48\u0e32\u0e43\u0e0a\u0e49\u0e08\u0e48\u0e32\u0e22', '\u0e42\u0e2d\u0e19\u0e40\u0e07\u0e34\u0e19', '\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e42\u0e2d\u0e19', '\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19',
  'payment', 'transfer', 'transaction', 'unknown', 'n/a',
  '\u0e04\u0e48\u0e32\u0e2b\u0e49\u0e2d\u0e07', '\u0e04\u0e48\u0e32\u0e40\u0e19\u0e47\u0e15', '\u0e04\u0e48\u0e32\u0e01\u0e34\u0e19', '\u0e04\u0e48\u0e32\u0e19\u0e49\u0e33\u0e21\u0e31\u0e19', '\u0e04\u0e48\u0e32\u0e23\u0e16', '\u0e02\u0e2d\u0e07\u0e43\u0e0a\u0e49', '\u0e2d\u0e37\u0e48\u0e19\u0e46', '\u0e40\u0e2a\u0e37\u0e49\u0e2d\u0e1c\u0e49\u0e32', '\u0e40\u0e01\u0e21', '\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c\u0e44\u0e2d\u0e17\u0e35'
]);

function normalizeMerchant(value) {
  return String(value || '')
    .normalize('NFC')
    .toLocaleLowerCase('th-TH')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\s\u00A0]+/g, ' ')
    .replace(/^[\s:\uFF1A|,.-]+|[\s:\uFF1A|,.-]+$/g, '')
    .trim();
}

function isUsefulMerchant(value) {
  const merchant = normalizeMerchant(value);
  if (merchant.length < 2 || merchant.length > 80 || !/[^\d\s.,:/-]/u.test(merchant)) return false;
  if (GENERIC_MERCHANTS.has(merchant)) return false;
  return !/(?:\u0e42\u0e2d\u0e19(?:\u0e44\u0e1b|\u0e08\u0e32\u0e01)|\u0e1e\u0e23\u0e49\u0e2d\u0e21\u0e40\u0e1e\u0e22\u0e4c|\u0e23\u0e30\u0e1a\u0e1a\u0e23\u0e31\u0e1a\u0e0a\u0e33\u0e23\u0e30|\u0e23\u0e2b\u0e31\u0e2a\u0e23\u0e49\u0e32\u0e19\u0e04\u0e49\u0e32|\u0e2b\u0e21\u0e32\u0e22\u0e40\u0e25\u0e02|\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48|\u0e0a\u0e37\u0e48\u0e2d\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e42\u0e2d\u0e19|reference no|transaction id|account no)/iu.test(merchant);
}

function learnedCategory(database, merchantName) {
  const merchant = normalizeMerchant(merchantName);
  if (!isUsefulMerchant(merchant)) return null;
  try {
    const rule = database.prepare(`
      SELECT c.name
      FROM category_rules cr
      JOIN categories c ON c.id=cr.category_id
      WHERE lower(cr.pattern)=lower(?)
      LIMIT 1
    `).get(merchant);
    return rule?.name || null;
  } catch {
    return null;
  }
}

module.exports = { normalizeMerchant, isUsefulMerchant, learnedCategory };
