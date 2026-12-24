const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/productController');
const { requireLogin } = require('../middleware/auth');

// GET /api/sellers/:id   -> trust summary (stored procedure sp_seller_summary) + reviews
router.get('/:id', requireLogin, ctrl.seller);

module.exports = router;
