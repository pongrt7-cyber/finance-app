function classifyMerchant(merchantName = '') {
  const t = String(merchantName || '').normalize('NFC').trim().toLowerCase();
  if (!t || /^(?:ของใช้|สินค้า|อื่นๆ|ไม่ระบุ|รายจ่าย|payment|transfer|transaction|unknown)$/i.test(t) || /^(?:โอนไป|โอนจาก|รายการโอน|ชำระเงิน)(?:\\s|$)/i.test(t)) {
    return 'อื่นๆ';
  }

  // Only classify from the extracted merchant/recipient name. Bank notification
  // wording such as "ซื้อสินค้า" is generic and must never determine a category.
  if (/food|restaurant|cafe|coffee|grabfood|lineman|7-eleven|lotus|big c|makro|อาหาร|ร้านอาหาร|กาแฟ|เครื่องดื่ม|ของกิน/i.test(t)) return 'ค่ากิน';
  if (/shopee|lazada|amazon|shopping|ของใช้|สินค้า|ช้อป/i.test(t)) return 'ของใช้';
  if (/fuel|gas station|ptt|น้ำมัน|ปั๊ม/i.test(t)) return 'ค่าน้ำมัน';
  if (/netflix|spotify|youtube premium|subscription|สมาชิก|สตรีม/i.test(t)) return 'อื่นๆ';
  if (/phone|mobile|internet|\\bais\\b|\\btrue\\b|dtac|ค่าโทร|อินเทอร์เน็ต|โทรศัพท์/i.test(t)) return 'ค่าเน็ต';
  if (/rent|ค่าเช่า|ค่าห้อง/i.test(t)) return 'ค่าห้อง';
  if (/computer|laptop|iphone|ipad|\\bit\\b|อุปกรณ์ไอที/i.test(t)) return 'อุปกรณ์ไอที';
  if (/shirt|clothes|เสื้อผ้า|เครื่องแต่งกาย/i.test(t)) return 'เสื้อผ้า';
  if (/game|gaming|เกม/i.test(t)) return 'เกม';
  return 'อื่นๆ';
}

module.exports = { classifyMerchant };
