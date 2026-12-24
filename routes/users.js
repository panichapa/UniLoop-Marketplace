const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/userController');
const { requireStaff } = require('../middleware/auth');

// GET   /api/users       -> people list                                     Admin / Developer
// PATCH /api/users/:id   -> { verify: true } or { account_status }          Admin / Developer
//                           { role }                                        Developer only (checked in the controller)
router.get('/', requireStaff, ctrl.list);
router.patch('/:id', requireStaff, ctrl.update);

module.exports = router;
