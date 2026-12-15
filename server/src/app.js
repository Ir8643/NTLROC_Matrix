const express = require('express');
const { errorHandler } = require('./middleware/errors');
const { createSessions } = require('./middleware/session');
const { healthRouter } = require('./routes/health');
const { sessionRouter } = require('./routes/session');
const { usersRouter } = require('./routes/users');
const { cyclesRouter } = require('./routes/cycles');
const { createCycleService } = require('./services/cycleService');
const { createUserService } = require('./services/userService');
const { createEndpointService } = require('./services/endpointService');
const { createScenarioService } = require('./services/scenarioService');
const { endpointsRouter } = require('./routes/endpoints');
const { createActivityService } = require('./services/activityService');
const { activityRouter } = require('./routes/activity');
const { createAuditService } = require('./services/auditService');
const { auditRouter } = require('./routes/audit');
const { scenariosRouter } = require('./routes/scenarios');

// Tiers: routes (HTTP) -> services (rules) -> repositories (SQL).
// Dependencies are passed in so tests can supply their own database and Redis.
function createApp({ pool, redis }) {
  const userService = createUserService({ pool });
  const activityService = createActivityService({ pool, redis });
  const services = {
    redis,
    activityService,
    userService,
    cycleService: createCycleService({ pool }),
    endpointService: createEndpointService({ pool }),
    auditService: createAuditService({ pool }),
    scenarioService: createScenarioService({ pool, onResult: (event) => activityService.resultRecorded(event) }),
    sessions: createSessions({ redis, users: userService }),
  };

  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter({ pool, redis }));
  app.use('/api', services.sessions.load);
  app.use('/api/session', sessionRouter(services));
  app.use('/api/users', usersRouter(services));
  app.use('/api/cycles', cyclesRouter(services));
  app.use('/api/endpoints', endpointsRouter(services));
  app.use('/api/scenarios', scenariosRouter(services));
  app.use('/api/activity', activityRouter(services));
  app.use('/api/audit', auditRouter(services));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
