const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/productController');
const images = require('../controllers/imageController');
const { requireLogin, requireVerified } = require('../middleware/auth');

// a photo arrives as the raw file bytes (not JSON), at most 5 MB
const rawPhoto = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' });

// GET    /api/products?q=&category=&sort=   -> marketplace search
// GET    /api/products/mine                 -> my listings
// POST   /api/products                      -> new listing            verified user
// GET    /api/products/:id                  -> details + photos
// PATCH  /api/products/:id                  -> edit                   owner / Admin / Developer
// DELETE /api/products/:id                  -> delete unsold listing  owner / Admin / Developer
// POST   /api/products/:id/images           -> upload one photo       owner / Admin / Developer
router.get('/', requireLogin, ctrl.list);
router.get('/mine', requireLogin, ctrl.mine);
router.post('/', requireLogin, requireVerified, ctrl.create);
router.get('/:id', requireLogin, ctrl.get);
router.patch('/:id', requireLogin, ctrl.update);
router.delete('/:id', requireLogin, ctrl.remove);
router.post('/:id/images', requireLogin, rawPhoto, images.upload);

module.exports = router;
