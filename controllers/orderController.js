const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt, cleanText, cleanMeetingTime } = require('../validate');

// order + product title + both names + review id (if the buyer reviewed it)
const orderSelect = `
  SELECT o.*, p.title, p.seller_id, s.display_name AS seller_name, b.display_name AS buyer_name, r.review_id
    FROM orders o
    JOIN products p ON p.product_id = o.product_id
    JOIN users s    ON s.user_id = p.seller_id
    JOIN users b    ON b.user_id = o.buyer_id
    LEFT JOIN reviews r ON r.order_id = o.order_id`;

// Load one order. Returns null when it does not exist or I am not its buyer or seller.
async function myOrder(orderId, user) {
  const [rows] = await pool.execute(orderSelect + ' WHERE o.order_id = ?', [orderId]);
  const o = rows[0];
  if (!o || (o.buyer_id !== user.user_id && o.seller_id !== user.user_id)) return null;
  return o;
}

// GET /api/orders
exports.list = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      orderSelect + ' WHERE o.buyer_id = ? OR p.seller_id = ? ORDER BY o.order_id DESC',
      [req.user.user_id, req.user.user_id]);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/orders/:id
exports.get = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const o = await myOrder(id, req.user);
    if (!o) return res.status(404).json({ error: 'order not found' });
    res.json(o);
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/orders   body { product_id, meeting_location, meeting_at }
// Lab 9 transaction: reserve the product and insert the order together, or not at all.
exports.create = async (req, res) => {
  const productId = Number(req.body.product_id);
  const place = cleanText(req.body.meeting_location, 160);
  const time = cleanMeetingTime(req.body.meeting_at);
  if (!isPosInt(productId)) return res.status(400).json({ error: 'product_id must be a positive integer' });
  if (!place) return res.status(400).json({ error: 'Meeting location must be 1–160 characters.' });
  if (!time) return res.status(400).json({ error: 'Choose a future pickup time.' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT seller_id, price FROM products WHERE product_id = ?', [productId]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'product not found' });
    }
    if (rows[0].seller_id === req.user.user_id) {
      await conn.rollback();
      return res.status(400).json({ error: 'You cannot buy your own item.' });
    }
    // only one buyer can win: the UPDATE changes 0 rows if the item is no longer available
    const [r] = await conn.execute(
      `UPDATE products SET status = 'reserved' WHERE product_id = ? AND status = 'available'`, [productId]);
    if (r.affectedRows === 0) {
      await conn.rollback();
      return res.status(409).json({ error: 'This item is no longer available.' });
    }
    const [ins] = await conn.execute(
      `INSERT INTO orders (buyer_id, product_id, agreed_price, meeting_location, meeting_at)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.user_id, productId, rows[0].price, place, time]);
    await conn.commit();
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    await conn.rollback();
    sendError(res, err);
  } finally {
    conn.release();
  }
};

// PATCH /api/orders/:id   body { meeting_location, meeting_at }   buyer, pending only
exports.updateMeeting = async (req, res) => {
  const id = Number(req.params.id);
  const place = cleanText(req.body.meeting_location, 160);
  const time = cleanMeetingTime(req.body.meeting_at);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  if (!place) return res.status(400).json({ error: 'Meeting location must be 1–160 characters.' });
  if (!time) return res.status(400).json({ error: 'Choose a future pickup time.' });

  try {
    const [r] = await pool.execute(
      `UPDATE orders SET meeting_location = ?, meeting_at = ?
        WHERE order_id = ? AND buyer_id = ? AND status = 'pending'`,
      [place, time, id, req.user.user_id]);
    if (r.affectedRows === 0) return res.status(409).json({ error: 'Only the buyer can change a pending request.' });
    res.json({ message: 'Pickup updated.' });
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/orders/:id/accept   seller only, pending only
exports.accept = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const o = await myOrder(id, req.user);
    if (!o) return res.status(404).json({ error: 'order not found' });
    if (o.seller_id !== req.user.user_id) return res.status(403).json({ error: 'Only the seller can accept.' });
    const [r] = await pool.execute(
      `UPDATE orders SET status = 'accepted' WHERE order_id = ? AND status = 'pending'`, [id]);
    if (r.affectedRows === 0) return res.status(409).json({ error: 'This request is no longer pending.' });
    res.json({ message: 'Request accepted.' });
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/orders/:id/confirm   -> stored procedure (it checks buyer/seller and the status itself)
exports.confirm = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const [result] = await pool.execute('CALL sp_confirm_handover(?, ?)', [req.user.user_id, id]);
    const order = result[0][0];
    res.json({
      message: order.status === 'completed'
        ? 'Handover complete. The item is now sold.'
        : 'Your confirmation is saved. Waiting for the other person.',
      order,
    });
  } catch (err) {
    sendError(res, err);          // SIGNAL '45000' -> 409 with the procedure's message
  }
};

// POST /api/orders/:id/cancel   buyer or seller, before anyone confirmed the handover.
// The trigger tr_order_status then puts the product back to 'available'.
exports.cancel = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const o = await myOrder(id, req.user);
    if (!o) return res.status(404).json({ error: 'order not found' });
    const [r] = await pool.execute(
      `UPDATE orders SET status = 'cancelled', cancelled_at = NOW()
        WHERE order_id = ? AND status IN ('pending', 'accepted')
          AND buyer_confirmed_at IS NULL AND seller_confirmed_at IS NULL`, [id]);
    if (r.affectedRows === 0) return res.status(409).json({ error: 'This order can no longer be cancelled.' });
    res.json({ message: 'Request cancelled. The item is available again.' });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/orders/:id   buyer, cancelled orders only
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const [r] = await pool.execute(
      `DELETE FROM orders WHERE order_id = ? AND buyer_id = ? AND status = 'cancelled'`,
      [id, req.user.user_id]);
    if (r.affectedRows === 0) return res.status(409).json({ error: 'Only the buyer can delete a cancelled request.' });
    res.json({ message: 'Cancelled request deleted.' });
  } catch (err) {
    sendError(res, err);
  }
};
