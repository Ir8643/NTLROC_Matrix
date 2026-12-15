const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function auditRouter({ auditService }) {
  const router = express.Router();
  router.get('/', requireUser, asyncHandler(async (req, res) => res.json(await auditService.list(req.query))));
  return router;
}

module.exports = { auditRouter };
