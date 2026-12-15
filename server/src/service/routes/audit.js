const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function auditRouter({ business: { audit } }) {
  const router = express.Router();
  router.get('/', requireUser, asyncHandler(async (req, res) => res.json(await audit.list(req.query))));
  return router;
}

module.exports = { auditRouter };
