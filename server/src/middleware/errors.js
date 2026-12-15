class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const notFound = (what = 'Not found') => new HttpError(404, what);
const badRequest = (message) => new HttpError(400, message);

// Lets async route handlers throw instead of calling next(err).
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('id must be a positive whole number');
  return id;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.code === '23505') return res.status(409).json({ error: 'That already exists' });
  if (err.code === '23514' || err.code === '22P02') return res.status(400).json({ error: 'Invalid value' });
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong' });
}

module.exports = { HttpError, notFound, badRequest, asyncHandler, parseId, errorHandler };
