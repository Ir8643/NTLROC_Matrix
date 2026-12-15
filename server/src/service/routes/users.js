const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function usersRouter({ business: { users } }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await users.list())));
  router.post('/', asyncHandler(async (req, res) => res.status(201).json(await users.create(req.user, req.body))));
  router.patch('/:id', asyncHandler(async (req, res) => res.json(await users.update(req.user, parseId(req.params.id), req.body))));
  return router;
}

module.exports = { usersRouter };
