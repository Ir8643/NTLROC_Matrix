const { AppError, validation } = require('../../common/errors');

const STATUS = { validation: 400, unauthenticated: 401, forbidden: 403, not_found: 404, conflict: 409 };

// Lets async route handlers throw instead of calling next(err).
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw validation('id must be a positive whole number');
  return id;
}

// Turns errors from the business layer into HTTP status codes.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError && STATUS[err.code]) return res.status(STATUS[err.code]).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong' });
}

module.exports = { asyncHandler, parseId, errorHandler };
