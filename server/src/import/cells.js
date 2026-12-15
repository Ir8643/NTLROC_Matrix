// Small helpers for reading spreadsheet cells.
function text(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function textOrNull(value) {
  const t = text(value);
  return t === '' ? null : t;
}

// Accepts M/D/YYYY (or M/D/YY) strings and Date objects; returns YYYY-MM-DD or null.
function parseUsDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text(value));
  if (!match) return null;
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  return `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`;
}

// Header lookup that ignores case, line breaks and extra spaces.
function normaliseHeader(h) {
  return text(h).toLowerCase().replace(/\s+/g, ' ');
}

function getter(row) {
  const byHeader = new Map(Object.entries(row).map(([k, v]) => [normaliseHeader(k), v]));
  return (header) => byHeader.get(normaliseHeader(header));
}

module.exports = { text, textOrNull, parseUsDate, getter };
