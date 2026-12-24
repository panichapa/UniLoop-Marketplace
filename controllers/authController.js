const bcrypt = require('bcryptjs');
const pool = require('../db');
const { sendError } = require('../errors');
const { cleanText } = require('../validate');

// GET /api/me   -> the signed-in user, or null
exports.me = async (req, res) => {
  res.json({ user: req.user });
};

// POST /api/register   body { display_name, email, password }
exports.register = async (req, res) => {
  const name = cleanText(req.body.display_name, 80);
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = req.body.password;
  const domain = process.env.UNIVERSITY_EMAIL_DOMAIN;

  if (!name) return res.status(400).json({ error: 'Display name must be 1–80 characters.' });
  if (!email.endsWith('@' + domain)) {
    return res.status(400).json({ error: `Use your university email address (@${domain}).` });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Need an 8-character password.' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);            // hash BEFORE the INSERT
    await pool.execute(
      'INSERT INTO users (display_name, email, password_hash) VALUES (?, ?, ?)',   // role is 'user' by default
      [name, email, hash]);
    res.status(201).json({ message: 'Account created. Ask an administrator to verify your identity.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email already registered' });
    }
    sendError(res, err);
  }
};

// POST /api/login   body { email, password }
exports.login = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  try {
    const [rows] = await pool.execute(
      `SELECT user_id, role, account_status, password_hash FROM users WHERE email = ?`, [email]);
    const user = rows[0];
    const ok = user && await bcrypt.compare(password, user.password_hash);
    if (!ok || user.account_status !== 'active') {
      // same message for 'no such email', 'wrong password' and 'suspended'
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    req.session.userId = user.user_id;          // remember who is signed in
    res.json({ user_id: user.user_id, role: user.role });   // never send password_hash back
  } catch (err) {
    sendError(res, err);
  }
};

// POST /api/logout
exports.logout = async (req, res) => {
  req.session.destroy(() => res.json({ message: 'Signed out.' }));
};

// PATCH /api/profile   body { display_name }
exports.updateProfile = async (req, res) => {
  const name = cleanText(req.body.display_name, 80);
  if (!name) return res.status(400).json({ error: 'Display name must be 1–80 characters.' });
  try {
    await pool.execute('UPDATE users SET display_name = ? WHERE user_id = ?', [name, req.user.user_id]);
    res.json({ message: 'Profile updated.' });
  } catch (err) {
    sendError(res, err);
  }
};

// DELETE /api/profile
// An account that has listings or orders is kept: the foreign keys refuse the DELETE.
exports.deleteProfile = async (req, res) => {
  if (req.user.role === 'developer') {
    return res.status(409).json({ error: 'Developer accounts must be kept.' });
  }
  try {
    await pool.execute('DELETE FROM users WHERE user_id = ?', [req.user.user_id]);
    req.session.destroy(() => res.json({ message: 'Account deleted.' }));
  } catch (err) {
    sendError(res, err);
  }
};
