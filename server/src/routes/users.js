const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');
const { requireUser, requireAdmin } = require('../middleware/session');

function usersRouter({ userService }) {
  const router = express.Router();
  router.get('/', requireUser, asyncHandler(async (req, res) => res.json(await userService.list())));
  router.post('/', requireAdmin, asyncHandler(async (req, res) => res.status(201).json(await userService.create(req.user, req.body))));
  router.patch('/:id', requireAdmin, asyncHandler(async (req, res) =>
    res.json(await userService.update(req.user, parseId(req.params.id), req.body))));
  return router;
}

module.exports = { usersRouter };
