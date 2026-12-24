// errors.js - turns any error into a safe message for the browser.
// Database details (table names, SQL, err.message) are never sent back; they go to the server console only.

// Use inside a try block: throw httpError(409, 'This item is no longer available.')
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function sendError(res, err) {
  if (err.status) {                                   // our own httpError
    return res.status(err.status).json({ error: err.message });
  }
  if (err.sqlState === '45000') {                     // SIGNAL from our procedure / trigger
    return res.status(409).json({ error: err.sqlMessage });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'That record already exists or the item is no longer available.' });
  }
  if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(409).json({ error: 'This record is linked to other records, so it is kept for history.' });
  }
  if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    return res.status(409).json({ error: 'This change is not allowed for the record’s current state.' });
  }
  console.error('Request failed:', err.code || err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

module.exports = { httpError, sendError };
