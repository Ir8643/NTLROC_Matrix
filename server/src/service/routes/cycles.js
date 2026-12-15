const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function cyclesRouter({ business: { cycles } }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await cycles.list())));
  router.post('/', asyncHandler(async (req, res) => res.status(201).json(await cycles.create(req.user, req.body))));
  router.get('/:id', asyncHandler(async (req, res) => res.json(await cycles.get(parseId(req.params.id)))));
  router.patch('/:id', asyncHandler(async (req, res) => res.json(await cycles.update(req.user, parseId(req.params.id), req.body))));
  router.get('/:id/scenarios', asyncHandler(async (req, res) => res.json(await cycles.scenarios(parseId(req.params.id), req.query))));
  router.get('/:id/versions', asyncHandler(async (req, res) => res.json(await cycles.versions(parseId(req.params.id)))));
  router.post('/:id/versions', asyncHandler(async (req, res) =>
    res.status(201).json(await cycles.recordVersion(req.user, parseId(req.params.id), req.body))));
  return router;
}

module.exports = { cyclesRouter };
