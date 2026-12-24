const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt, cleanText } = require('../validate');
const { isStaff } = require('../middleware/auth');

// rating 1-5 and an optional comment up to 1000 characters
function readReviewForm(b) {
  const rating = Number(b.rating);
  const comment = b.comment ? cleanText(b.comment, 1000) : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: 'Choose 1–5 stars.' };
  if (comment === null) return { error: 'A review can be up to 1000 characters.' };
  return { rating, comment: comment || null };
}

// GET /api/reviews/mine
exports.mine = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT r.*, p.title, s.display_name AS seller_name
         FROM reviews r
         JOIN orders o   ON o.order_id = r.order_id
         JOIN products p ON p.product_id = o.product_id
         JOIN users s    ON s.user_id = p.seller_id
        WHERE o.buyer_id = ? ORDER BY r.review_id DESC`, [req.user.user_id]);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/reviews   body { order_id, rating, comment }
// The trigger tr_review_completed refuses a review for an order that is not completed.
exports.create = async (req, res) => {
  const orderId = Number(req.body.order_id);
  const form = readReviewForm(req.body);
  if (!isPosInt(orderId)) return res.status(400).json({ error: 'order_id must be a positive integer' });
  if (form.error) return res.status(400).json({ error: form.error });

  try {
    const [rows] = await pool.execute('SELECT buyer_id FROM orders WHERE order_id = ?', [orderId]);
    if (rows.length === 0 || rows[0].buyer_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Only the buyer can review this order.' });
    }
    const [r] = await pool.execute(
      'INSERT INTO reviews (order_id, rating, comment) VALUES (?, ?, ?)',
      [orderId, form.rating, form.comment]);
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You already reviewed this order.' });
    }
    sendError(res, err);
  }
};

// PATCH /api/reviews/:id   body { rating, comment }   author only
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  const form = readReviewForm(req.body);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  if (form.error) return res.status(400).json({ error: form.error });

  try {
    const [r] = await pool.execute(
      `UPDATE reviews r JOIN orders o ON o.order_id = r.order_id
          SET r.rating = ?, r.comment = ?
        WHERE r.review_id = ? AND o.buyer_id = ?`,
      [form.rating, form.comment, id, req.user.user_id]);
    if (r.affectedRows === 0) return res.status(404).json({ error: 'review not found' });
    res.json({ message: 'Review updated.' });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/reviews/:id   author, Admin or Developer
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });

  try {
    const [rows] = await pool.execute(
      'SELECT o.buyer_id FROM reviews r JOIN orders o ON o.order_id = r.order_id WHERE r.review_id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'review not found' });
    if (rows[0].buyer_id !== req.user.user_id && !isStaff(req.user)) {
      return res.status(403).json({ error: 'You can only delete your own review.' });
    }
    await pool.execute('DELETE FROM reviews WHERE review_id = ?', [id]);
    res.json({ message: 'Review deleted.' });
  } catch (err) {
    sendError(res, err);
  }
};
