const express = require('express');
const db = require('../db');
const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT cr.id, cr.pattern, cr.category_id, cr.use_count, cr.created_at, cr.updated_at,
           c.name AS category_name
    FROM category_rules cr
    JOIN categories c ON c.id = cr.category_id
    ORDER BY cr.updated_at DESC, cr.pattern COLLATE NOCASE ASC
  `).all();
  res.json(rows);
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const categoryId = Number(req.body?.category_id);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(categoryId) || categoryId <= 0) {
    return res.status(400).json({ error: 'ข้อมูลหมวดหมู่ไม่ถูกต้อง' });
  }
  const category = db.prepare('SELECT id FROM categories WHERE id=?').get(categoryId);
  if (!category) return res.status(404).json({ error: 'ไม่พบหมวดหมู่' });
  const result = db.prepare("UPDATE category_rules SET category_id=?, updated_at=datetime('now','localtime') WHERE id=?").run(categoryId, id);
  if (!result.changes) return res.status(404).json({ error: 'ไม่พบกฎ Memo' });
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'รหัส Memo ไม่ถูกต้อง' });
  const result = db.prepare('DELETE FROM category_rules WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'ไม่พบกฎ Memo' });
  res.json({ success: true });
});

module.exports = router;
