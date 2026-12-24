// validate.js - small input checks shared by the controllers.
// Each returns the clean value, or null when the input is not acceptable.

const isPosInt = (v) => Number.isInteger(v) && v > 0;

// text between min and max characters (after trimming)
function cleanText(v, max, min = 1) {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length >= min && t.length <= max ? t : null;
}

// price in THB: greater than 0, up to 2 decimals
function cleanPrice(v) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(v))) return null;
  const n = Number(v);
  return n > 0 && n <= 99999999.99 ? n : null;
}

// '2026-11-02T14:30' from <input type="datetime-local"> -> '2026-11-02 14:30:00', must be in the future
function cleanMeetingTime(v) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v))) return null;
  if (new Date(v) <= new Date()) return null;
  return v.replace('T', ' ') + ':00';
}

module.exports = { isPosInt, cleanText, cleanPrice, cleanMeetingTime };
