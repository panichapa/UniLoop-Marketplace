// Listing photos: one row per photo in product_images, the file itself in data/uploads.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt } = require('../validate');
const { isStaff } = require('../middleware/auth');

const uploadDir = path.join(__dirname, '..', 'data', 'uploads');
const extensions = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// POST /api/products/:id/images   body = the raw JPEG / PNG / WebP file
exports.upload = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(415).json({ error: 'Choose a JPEG, PNG or WebP photo.' });
  }

  try {
    const [rows] = await pool.execute('SELECT seller_id, status FROM products WHERE product_id = ?', [id]);
    const p = rows[0];
    if (!p) return res.status(404).json({ error: 'listing not found' });
    if (p.seller_id !== req.user.user_id && !isStaff(req.user)) {
      return res.status(403).json({ error: 'Only the owner or an administrator can add photos.' });
    }
    if (p.status !== 'available' && p.status !== 'hidden') {
      return res.status(409).json({ error: 'Reserved and sold listings keep their photos.' });
    }
    const [[count]] = await pool.execute('SELECT COUNT(*) AS n FROM product_images WHERE product_id = ?', [id]);
    if (count.n >= 5) return res.status(409).json({ error: 'A listing can have up to 5 photos.' });

    // a random file name, so two uploads never overwrite each other
    const fileName = crypto.randomUUID() + extensions[req.headers['content-type']];
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, fileName), req.body);

    const [r] = await pool.execute(
      'INSERT INTO product_images (product_id, file_name) VALUES (?, ?)', [id, fileName]);
    res.status(201).json({ image_id: r.insertId });
  } catch (err) {
    sendError(res, err);
  }
};

// GET /api/images/:id   -> sends the photo file
exports.show = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const [rows] = await pool.execute('SELECT file_name FROM product_images WHERE image_id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'photo not found' });
    res.sendFile(path.join(uploadDir, rows[0].file_name));
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/images/:id   owner / Admin / Developer, while the listing is available or hidden
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const [rows] = await pool.execute(
      `SELECT i.file_name, p.seller_id, p.status
         FROM product_images i JOIN products p ON p.product_id = i.product_id
        WHERE i.image_id = ?`, [id]);
    const photo = rows[0];
    if (!photo) return res.status(404).json({ error: 'photo not found' });
    if (photo.seller_id !== req.user.user_id && !isStaff(req.user)) {
      return res.status(403).json({ error: 'Only the owner or an administrator can remove photos.' });
    }
    if (photo.status !== 'available' && photo.status !== 'hidden') {
      return res.status(409).json({ error: 'Reserved and sold listings keep their photos.' });
    }
    await pool.execute('DELETE FROM product_images WHERE image_id = ?', [id]);
    fs.unlink(path.join(uploadDir, photo.file_name), () => {});    // delete the file, ignore if missing
    res.json({ message: 'Photo removed.' });
  } catch (err) {
    sendError(res, err);
  }
};
