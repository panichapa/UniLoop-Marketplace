// middleware/auth.js - who is signed in, and which role they have.
const pool = require('../db');
const { sendError } = require('../errors');

// Read the signed-in account from MySQL on every request,
// so a role change or a suspension works immediately.
async function loadUser(req, res, next) {
  req.user = null;
  if (!req.session.userId) return next();
  try {
    const [rows] = await pool.execute(
      `SELECT user_id, display_name, email, role, account_status, verified_at, created_at
         FROM users WHERE user_id = ? AND account_status = 'active'`,
      [req.session.userId]);
    req.user = rows[0] || null;
    next();
  } catch (err) {
    sendError(res, err);
  }
}

// any signed-in role
function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

// Admin or Developer
function requireStaff(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (req.user.role === 'user') return res.status(403).json({ error: 'Admin or Developer only.' });
  next();
}

// Developer only
function requireDeveloper(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (req.user.role !== 'developer') return res.status(403).json({ error: 'Developer only.' });
  next();
}

// Buying and selling need an identity check by an administrator first.
function requireVerified(req, res, next) {
  if (!req.user.verified_at) {
    return res.status(403).json({ error: 'Ask an administrator to verify your identity before trading.' });
  }
  next();
}

// true for Admin and Developer (used inside controllers for "owner or staff" checks)
const isStaff = (user) => user.role === 'admin' || user.role === 'developer';

module.exports = { loadUser, requireLogin, requireStaff, requireDeveloper, requireVerified, isStaff };
