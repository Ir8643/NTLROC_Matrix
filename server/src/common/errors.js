// Errors shared by every layer. The business and data access layers throw these;
// only the service layer decides what they mean in HTTP terms.
class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const validation = (message) => new AppError('validation', message);
const notFound = (message = 'Not found') => new AppError('not_found', message);
const conflict = (message = 'That already exists') => new AppError('conflict', message);
const forbidden = (message = 'Only admins can do that') => new AppError('forbidden', message);
const unauthenticated = (message = 'Please sign in') => new AppError('unauthenticated', message);

module.exports = { AppError, validation, notFound, conflict, forbidden, unauthenticated };
