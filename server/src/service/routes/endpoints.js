const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function endpointsRouter({ business: { endpoints } }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await endpoints.list())));
  router.post('/', asyncHandler(async (req, res) => res.status(201).json(await endpoints.create(req.user, req.body))));
  return router;
}

module.exports = { endpointsRouter };
