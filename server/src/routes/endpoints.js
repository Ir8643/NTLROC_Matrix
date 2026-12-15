const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser, requireAdmin } = require('../middleware/session');

function endpointsRouter({ endpointService }) {
  const router = express.Router();
  router.get('/', requireUser, asyncHandler(async (req, res) => res.json(await endpointService.list())));
  router.post('/', requireAdmin, asyncHandler(async (req, res) => res.status(201).json(await endpointService.create(req.user, req.body))));
  return router;
}

module.exports = { endpointsRouter };
