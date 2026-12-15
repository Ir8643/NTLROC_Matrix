const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

// Prototype sign-in: pick your name. Meant for a lab PC on the team's own network.
function sessionRouter({ business, session }) {
  const router = express.Router();
  router.get('/people', asyncHandler(async (req, res) => res.json(await business.users.signInList())));
  router.get('/', requireUser, (req, res) => res.json(req.user));
  router.post('/', asyncHandler(async (req, res) => {
    const { sessionId, user } = await business.sessions.signIn(req.body && req.body.userId);
    session.setCookie(res, sessionId);
    res.json(user);
  }));
  router.delete('/', asyncHandler(async (req, res) => {
    await business.sessions.signOut(req.sessionId);
    session.clearCookie(res);
    res.status(204).end();
  }));
  return router;
}

module.exports = { sessionRouter };
