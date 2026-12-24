const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/reviewController');
const { requireLogin } = require('../middleware/auth');

// GET    /api/reviews/mine   -> reviews I wrote
// POST   /api/reviews        -> body { order_id, rating, comment }   buyer of a completed order
// PATCH  /api/reviews/:id    -> author only
// DELETE /api/reviews/:id    -> author, Admin or Developer
router.get('/mine', requireLogin, ctrl.mine);
router.post('/', requireLogin, ctrl.create);
router.patch('/:id', requireLogin, ctrl.update);
router.delete('/:id', requireLogin, ctrl.remove);

module.exports = router;
