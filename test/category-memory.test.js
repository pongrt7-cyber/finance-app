const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { normalizeMerchant, isUsefulMerchant, learnedCategory } = require('../server/utils/category-memory');

test('normalizes merchant names consistently without removing meaningful digits', () => {
  assert.equal(normalizeMerchant('  ร้าน   ABC  24 '), 'ร้าน abc 24');
  assert.equal(normalizeMerchant('AIS\u200b Shop'), 'ais shop');
});

test('rejects generic transfer and category labels as learned merchants', () => {
  for (const value of ['โอนเงิน', 'โอนไป SCB: XX', 'ชำระเงิน', 'ระบบรับชำระเงินบีม', 'พร้อมเพย์ E-Wallet', 'Transfer', 'ค่าห้อง', 'ค่าเน็ต', 'รายจ่าย', '123456']) {
    assert.equal(isUsefulMerchant(value), false, value);
  }
  assert.equal(isUsefulMerchant('หอพักคุณสมชาย'), true);
});

test('learned category matches exact merchant only, never arbitrary email body text', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE categories(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE category_rules(id INTEGER PRIMARY KEY, pattern TEXT, category_id INTEGER, use_count INTEGER); INSERT INTO categories VALUES(1,'ค่าห้อง'),(2,'ค่าเน็ต'); INSERT INTO category_rules VALUES(1,'หอพักคุณสมชาย',1,3),(2,'ais shop',2,2);`);
  assert.equal(learnedCategory(db, 'หอพักคุณสมชาย'), 'ค่าห้อง');
  assert.equal(learnedCategory(db, 'หอพักคุณสมชาย สลิปโอนเงิน'), null);
  assert.equal(learnedCategory(db, 'AIS Shop'), 'ค่าเน็ต');
  assert.equal(learnedCategory(db, 'ค่าเน็ต'), null);
  assert.equal(learnedCategory(db, 'โอนเงิน'), null);
  db.close();
});


const { classifyMerchant } = require('../server/utils/category-classifier');

test('does not guess a category when Gmail has no identifiable merchant', () => {
  assert.equal(classifyMerchant(''), 'อื่นๆ');
  assert.equal(classifyMerchant('โอนไป คุณสมชาย'), 'อื่นๆ');
  assert.equal(classifyMerchant('ร้านค้า'), 'อื่นๆ');
  assert.equal(classifyMerchant('ของใช้'), 'อื่นๆ');
});

test('classifies only recognizable merchant names', () => {
  assert.equal(classifyMerchant('Shopee'), 'ของใช้');
  assert.equal(classifyMerchant('LINE MAN'), 'ค่ากิน');
  assert.equal(classifyMerchant('PTT'), 'ค่าน้ำมัน');
  assert.equal(classifyMerchant('AIS'), 'ค่าเน็ต');
  assert.equal(classifyMerchant('หอพักคุณสมชาย'), 'อื่นๆ');
});
