const pool = require('../db');
const { sendError } = require('../errors');

// GET /api/developer/database   -> what is inside the database (read-only, no input from the browser)
exports.database = async (req, res) => {
  try {
    const [tables] = await pool.query('SHOW TABLES');
    const [procedures] = await pool.query('SHOW PROCEDURE STATUS WHERE Db = DATABASE()');
    const [triggers] = await pool.query('SHOW TRIGGERS');
    res.json({
      tables: tables.map((t) => Object.values(t)[0]),          // each row is { Tables_in_uniloop: 'users' }
      procedures: procedures.map((p) => p.Name),
      triggers: triggers.map((t) => ({ name: t.Trigger, timing: t.Timing, event: t.Event, table: t.Table })),
    });
  } catch (err) {
    sendError(res, err);
  }
};
