const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/developerController');
const { requireDeveloper } = require('../middleware/auth');

// GET /api/developer/database   -> tables, stored procedures and triggers     Developer only
router.get('/database', requireDeveloper, ctrl.database);

module.exports = router;
