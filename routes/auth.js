const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/authController');
const { requireLogin } = require('../middleware/auth');

// GET    /api/me          -> who is signed in (null if nobody)
// POST   /api/register    -> new account, always role 'user', password hashed with bcrypt
// POST   /api/login       -> bcrypt.compare, then remember user_id in the session
// POST   /api/logout
// PATCH  /api/profile     -> change own display name
// DELETE /api/profile     -> delete own account (only if it has no history)
router.get('/me', ctrl.me);
router.post('/register', ctrl.register);
router.post('/login', ctrl.login);
router.post('/logout', ctrl.logout);
router.patch('/profile', requireLogin, ctrl.updateProfile);
router.delete('/profile', requireLogin, ctrl.deleteProfile);

module.exports = router;
