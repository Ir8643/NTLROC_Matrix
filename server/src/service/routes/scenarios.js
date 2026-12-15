const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function scenariosRouter({ business: { scenarios } }) {
  const router = express.Router();
  router.use(requireUser);
  router.patch('/:id', asyncHandler(async (req, res) => res.json(await scenarios.update(req.user, parseId(req.params.id), req.body))));
  router.get('/:id/results', asyncHandler(async (req, res) => res.json(await scenarios.results(parseId(req.params.id)))));
  router.post('/:id/results', asyncHandler(async (req, res) =>
    res.status(201).json(await scenarios.addResult(req.user, parseId(req.params.id), req.body))));
  return router;
}

module.exports = { scenariosRouter };
