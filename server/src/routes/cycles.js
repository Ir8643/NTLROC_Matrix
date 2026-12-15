const express = require('express');
const { asyncHandler, parseId } = require('../middleware/errors');

function cyclesRouter({ cycleService }) {
  const router = express.Router();
  router.get('/', asyncHandler(async (req, res) => res.json(await cycleService.list())));
  router.get('/:id', asyncHandler(async (req, res) => res.json(await cycleService.get(parseId(req.params.id)))));
  return router;
}

module.exports = { cyclesRouter };
