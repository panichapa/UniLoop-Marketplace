const pool = require('../db');
const { sendError } = require('../errors');
const { isPosInt } = require('../validate');

// GET /api/users
exports.list = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT user_id, display_name, email, role, account_status, verified_at, created_at
         FROM users ORDER BY user_id`);
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
};

// PATCH /api/users/:id   body { verify: true } or { account_status } or { role }
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  const { role, account_status: status, verify } = req.body;
  if (!isPosInt(id)) return res.status(400).json({ error: 'id must be a positive integer' });
  if (role !== undefined && role !== 'admin' && role !== 'user') {
    return res.status(400).json({ error: 'Choose Admin or User.' });
  }
  if (status !== undefined && status !== 'active' && status !== 'suspended') {
    return res.status(400).json({ error: 'Invalid account status.' });
  }

  try {
    const [rows] = await pool.execute('SELECT role FROM users WHERE user_id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'account not found' });
    const target = rows[0];

    // rules: nobody changes their own account or a Developer;
    //        only a Developer may change an Admin or assign roles
    if (id === req.user.user_id || target.role === 'developer') {
      return res.status(403).json({ error: 'This account is protected.' });
    }
    if ((target.role === 'admin' || role !== undefined) && req.user.role !== 'developer') {
      return res.status(403).json({ error: 'Only a Developer can do this.' });
    }

    if (role !== undefined) {
      await pool.execute('UPDATE users SET role = ? WHERE user_id = ?', [role, id]);
    }
    if (status !== undefined) {
      await pool.execute('UPDATE users SET account_status = ? WHERE user_id = ?', [status, id]);
    }
    if (verify === true) {
      await pool.execute('UPDATE users SET verified_at = NOW() WHERE user_id = ? AND verified_at IS NULL', [id]);
    }
    res.json({ message: 'Account updated.' });
  } catch (err) {
    sendError(res, err);
  }
};
