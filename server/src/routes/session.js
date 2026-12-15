const express = require('express');
const { asyncHandler, badRequest, HttpError } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

// Prototype sign-in: pick your name. Meant for a lab PC on the team's own network.
function sessionRouter({ userService, sessions }) {
  const router = express.Router();
  router.get('/people', asyncHandler(async (req, res) => res.json(await userService.signInList())));
  router.get('/', requireUser, (req, res) => res.json(req.user));
  router.post('/', asyncHandler(async (req, res) => {
    const userId = req.body && req.body.userId;
    if (!Number.isInteger(userId)) throw badRequest('userId is required');
    const user = await userService.findById(userId);
    if (!user || !user.active) throw new HttpError(403, 'That person cannot sign in');
    await sessions.start(res, user.id);
    res.json(user);
  }));
  router.delete('/', asyncHandler(async (req, res) => {
    await sessions.end(req, res);
    res.status(204).end();
  }));
  return router;
}

module.exports = { sessionRouter };
