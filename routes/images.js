const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/imageController');
const { requireLogin } = require('../middleware/auth');

// GET    /api/images/:id   -> the photo file (used in <img src="...">)
// DELETE /api/images/:id   -> remove one photo     owner / Admin / Developer
// (uploading is POST /api/products/:id/images)
router.get('/:id', requireLogin, ctrl.show);
router.delete('/:id', requireLogin, ctrl.remove);

module.exports = router;
