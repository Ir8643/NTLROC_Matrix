const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');
const { requireUser, requireAdmin } = require('../middleware/session');

function cyclesRouter({ cycleService }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await cycleService.list())));
  router.post('/', requireAdmin, asyncHandler(async (req, res) => res.status(201).json(await cycleService.create(req.user, req.body))));
  router.get('/:id', asyncHandler(async (req, res) => res.json(await cycleService.get(parseId(req.params.id)))));
  router.patch('/:id', requireAdmin, asyncHandler(async (req, res) =>
    res.json(await cycleService.update(req.user, parseId(req.params.id), req.body))));
  router.get('/:id/scenarios', asyncHandler(async (req, res) =>
    res.json(await cycleService.scenarios(parseId(req.params.id), req.query))));
  router.get('/:id/versions', asyncHandler(async (req, res) => res.json(await cycleService.versions(parseId(req.params.id)))));
  router.post('/:id/versions', asyncHandler(async (req, res) =>
    res.status(201).json(await cycleService.recordVersion(req.user, parseId(req.params.id), req.body))));
  return router;
}

module.exports = { cyclesRouter };
