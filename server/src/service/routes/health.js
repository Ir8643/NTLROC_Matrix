const express = require('express');
const { asyncHandler } = require('../middleware/errors');

function healthRouter({ business }) {
  const router = express.Router();
  router.get('/', asyncHandler(async (req, res) => {
    const health = await business.health();
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  }));
  return router;
}

module.exports = { healthRouter };
