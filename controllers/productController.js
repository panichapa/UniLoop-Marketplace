const fs = require('fs');
const path = require('path');
const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt, cleanText, cleanPrice } = require('../validate');
const { isStaff } = require('../middleware/auth');

// Product + category name + seller name + the first photo (the cover).
const productSelect = `
  SELECT p.*, c.name AS category, u.display_name AS seller_name,
         (SELECT MIN(i.image_id) FROM product_images i WHERE i.product_id = p.product_id) AS cover_image_id
    FROM products p
    JOIN categories c ON c.category_id = p.category_id
    JOIN users u      ON u.user_id = p.seller_id`;

// Check the listing form. Returns { values } in column order, or { error }.
function readProductForm(b) {
  const title = cleanText(b.title, 120);
  const description = cleanText(b.description, 5000);
  const price = cleanPrice(b.price);
  const pickup = cleanText(b.pickup_location, 160);
  const categoryId = Number(b.category_id);
  if (!title) return { error: 'Title must be 1–120 characters.' };
  if (!description) return { error: 'Description must be 1–5000 characters.' };
  if (price === null) return { error: 'Enter a price greater than zero, with up to two decimals.' };
  if (!['like_new', 'good', 'fair'].includes(b.condition_label)) return { error: 'Choose a valid condition.' };
  if (!pickup) return { error: 'Pickup location must be 1–160 characters.' };
  if (!isPosInt(categoryId)) return { error: 'Choose a category.' };
  return { values: [title, description, price, b.condition_label, pickup, categoryId] };
}

// GET /api/products?q=lamp&category=3&sort=low
exports.list = async (req, res) => {
  let sql = productSelect + ` WHERE p.status = 'available' AND u.account_status = 'active'`;
  const params = [];
  if (req.query.q) {
    sql += ' AND (p.title LIKE ? OR p.description LIKE ?)';
    params.push('%' + req.query.q + '%', '%' + req.query.q + '%');
  }
  if (req.query.category) {
    sql += ' AND p.category_id = ?';
    params.push(Number(req.query.category));
  }
  // ORDER BY cannot use ?, so only these fixed choices are allowed
  if (req.query.sort === 'low') sql += ' ORDER BY p.price ASC';
  else if (req.query.sort === 'high') sql += ' ORDER BY p.price DESC';
  else sql += ' ORDER BY p.product_id DESC';

  try {
    const [rows] = await pool.execute(sql, params);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/products/mine
exports.mine = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      productSelect + ' WHERE p.seller_id = ? ORDER BY p.product_id DESC', [req.user.user_id]);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/products
exports.create = async (req, res) => {
  const form = readProductForm(req.body);
  if (form.error) return res.status(400).json({ error: form.error });

  try {
    const [r] = await pool.execute(
      `INSERT INTO products (title, description, price, condition_label, pickup_location, category_id, seller_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [...form.values, req.user.user_id]);
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/products/:id   (with its photos)
exports.get = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });

  try {
    const [rows] = await pool.execute(productSelect + ' WHERE p.product_id = ?', [id]);
    const p = rows[0];
    // a hidden listing is only visible to its owner and to staff
    if (!p || (p.status === 'hidden' && p.seller_id !== req.user.user_id && !isStaff(req.user))) {
      return res.status(404).json({ error: 'This listing is not available.' });
    }
    const [images] = await pool.execute(
      'SELECT image_id FROM product_images WHERE product_id = ? ORDER BY image_id', [id]);
    p.images = images;
    res.json(p);
  } catch (err) {
    sendError(res, err);
  }
};

// PATCH /api/products/:id   (body also has status: 'available' or 'hidden')
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  const form = readProductForm(req.body);
  if (form.error) return res.status(400).json({ error: form.error });
  const status = req.body.status === 'hidden' ? 'hidden' : 'available';

  try {
    const [rows] = await pool.execute('SELECT seller_id FROM products WHERE product_id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'listing not found' });
    if (rows[0].seller_id !== req.user.user_id && !isStaff(req.user)) {
      return res.status(403).json({ error: 'Only the owner or an administrator can change this listing.' });
    }
    // reserved and sold listings keep their details for the order history
    const [r] = await pool.execute(
      `UPDATE products SET title = ?, description = ?, price = ?, condition_label = ?,
              pickup_location = ?, category_id = ?, status = ?
        WHERE product_id = ? AND status IN ('available', 'hidden')`,
      [...form.values, status, id]);
    if (r.affectedRows === 0) {
      return res.status(409).json({ error: 'Reserved and sold listings cannot be changed.' });
    }
    res.json({ message: 'Listing updated.' });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/products/:id   (photo rows go with it: ON DELETE CASCADE)
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });

  try {
    const [rows] = await pool.execute('SELECT seller_id FROM products WHERE product_id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'listing not found' });
    if (rows[0].seller_id !== req.user.user_id && !isStaff(req.user)) {
      return res.status(403).json({ error: 'Only the owner or an administrator can delete this listing.' });
    }
    const [photos] = await pool.execute('SELECT file_name FROM product_images WHERE product_id = ?', [id]);
    const [r] = await pool.execute(
      `DELETE FROM products WHERE product_id = ? AND status IN ('available', 'hidden')`, [id]);
    if (r.affectedRows === 0) {
      return res.status(409).json({ error: 'Listings linked to a purchase are kept for history.' });
    }
    for (const ph of photos) {                       // remove the image files too
      fs.unlink(path.join(__dirname, '..', 'data', 'uploads', ph.file_name), () => {});
    }
    res.json({ message: 'Listing deleted.' });
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/sellers/:id   -> CALL sp_seller_summary(?) + the seller's reviews
exports.seller = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });

  try {
    const [result] = await pool.execute('CALL sp_seller_summary(?)', [id]);
    const summary = result[0][0];                   // first result set, first row
    if (!summary) return res.status(404).json({ error: 'seller not found' });
    const [reviews] = await pool.execute(
      `SELECT r.rating, r.comment, r.created_at, u.display_name AS buyer_name, p.title
         FROM reviews r
         JOIN orders o   ON o.order_id = r.order_id
         JOIN products p ON p.product_id = o.product_id
         JOIN users u    ON u.user_id = o.buyer_id
        WHERE p.seller_id = ? ORDER BY r.review_id DESC`, [id]);
    res.json({ summary, reviews });
  } catch (err) {
    sendError(res, err);
  }
};
