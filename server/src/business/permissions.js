const { forbidden, unauthenticated } = require('../common/errors');

function requireSignedIn(actor) {
  if (!actor) throw unauthenticated();
}

function requireAdmin(actor) {
  requireSignedIn(actor);
  if (actor.role !== 'admin') throw forbidden('Only admins can do that');
}

module.exports = { requireSignedIn, requireAdmin };
