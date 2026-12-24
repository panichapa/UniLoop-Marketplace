const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt, cleanText } = require('../validate');

// GET /api/categories
exports.list = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM categories WHERE is_active = 1 ORDER BY name');
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/categories/manage  (with how many products use each category)
exports.listAll = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT c.*, COUNT(p.product_id) AS product_count
         FROM categories c LEFT JOIN products p ON p.category_id = c.category_id
        GROUP BY c.category_id ORDER BY c.category_id`);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/categories   body { name, description }
exports.create = async (req, res) => {
  const name = cleanText(req.body.name, 60);
  const description = req.body.description ? cleanText(req.body.description, 255) : '';
  if (!name) return res.status(400).json({ error: 'Category name must be 1–60 characters.' });
  if (description === null) return res.status(400).json({ error: 'Description can be up to 255 characters.' });

  try {
    const [r] = await pool.execute(
      'INSERT INTO categories (name, description) VALUES (?, ?)', [name, description || null]);
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    sendError(res, err);
  }
};

// PATCH /api/categories/:id   body { name, description, is_active }
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  const name = cleanText(req.body.name, 60);
  const description = req.body.description ? cleanText(req.body.description, 255) : '';
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  if (!name) return res.status(400).json({ error: 'Category name must be 1–60 characters.' });
  if (description === null) return res.status(400).json({ error: 'Description can be up to 255 characters.' });

  try {
    const [r] = await pool.execute(
      'UPDATE categories SET name = ?, description = ?, is_active = ? WHERE category_id = ?',
      [name, description || null, req.body.is_active === false ? 0 : 1, id]);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'category not found' });
    res.json({ message: 'Category updated.' });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/categories/:id
// fk_product_category is ON DELETE RESTRICT, so a used category fails with a friendly 409.
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const [r] = await pool.execute('DELETE FROM categories WHERE category_id = ?', [id]);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'category not found' });
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ error: 'Products still use this category. Deactivate it instead.' });
    }
    sendError(res, err);
  }
};
