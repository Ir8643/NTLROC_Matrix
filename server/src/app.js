const express = require('express');
const { errorHandler } = require('./middleware/errors');
const { healthRouter } = require('./routes/health');
const { cyclesRouter } = require('./routes/cycles');
const { createCycleRepository } = require('./repositories/cycleRepository');
const { createCycleService } = require('./services/cycleService');

// Tiers: routes (HTTP) -> services (rules) -> repositories (SQL).
// Dependencies are passed in so tests can supply their own database and Redis.
function createApp({ pool, redis }) {
  const repositories = { cycles: createCycleRepository(pool) };
  const services = { cycleService: createCycleService(repositories) };

  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter({ pool, redis }));
  app.use('/api/cycles', cyclesRouter(services));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
