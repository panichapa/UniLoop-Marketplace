const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/orderController');
const { requireLogin, requireVerified } = require('../middleware/auth');

// GET    /api/orders                -> orders where I am the buyer or the seller
// POST   /api/orders                -> request to buy   body { product_id, meeting_location, meeting_at }
// GET    /api/orders/:id
// PATCH  /api/orders/:id            -> buyer changes pickup place/time while pending
// POST   /api/orders/:id/accept     -> seller accepts
// POST   /api/orders/:id/confirm    -> CALL sp_confirm_handover(?, ?)
// POST   /api/orders/:id/cancel     -> before anyone confirmed; trigger makes the product available
// DELETE /api/orders/:id            -> buyer deletes a cancelled request
router.get('/', requireLogin, ctrl.list);
router.post('/', requireLogin, requireVerified, ctrl.create);
router.get('/:id', requireLogin, ctrl.get);
router.patch('/:id', requireLogin, ctrl.updateMeeting);
router.post('/:id/accept', requireLogin, ctrl.accept);
router.post('/:id/confirm', requireLogin, ctrl.confirm);
router.post('/:id/cancel', requireLogin, ctrl.cancel);
router.delete('/:id', requireLogin, ctrl.remove);

module.exports = router;
