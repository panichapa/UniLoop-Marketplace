const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/categoryController');
const { requireLogin, requireStaff } = require('../middleware/auth');

// GET    /api/categories          -> active categories (marketplace filter, listing form)
// GET    /api/categories/manage   -> all categories + product count      Admin / Developer
// POST   /api/categories          -> create                              Admin / Developer
// PATCH  /api/categories/:id      -> update / deactivate                 Admin / Developer
// DELETE /api/categories/:id      -> delete if no product uses it        Admin / Developer
router.get('/', requireLogin, ctrl.list);
router.get('/manage', requireStaff, ctrl.listAll);
router.post('/', requireStaff, ctrl.create);
router.patch('/:id', requireStaff, ctrl.update);
router.delete('/:id', requireStaff, ctrl.remove);

module.exports = router;
