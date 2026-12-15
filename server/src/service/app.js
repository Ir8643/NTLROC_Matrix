const express = require('express');
const { errorHandler } = require('./middleware/errors');
const { sessionMiddleware } = require('./middleware/session');
const { healthRouter } = require('./routes/health');
const { sessionRouter } = require('./routes/session');
const { usersRouter } = require('./routes/users');
const { cyclesRouter } = require('./routes/cycles');
const { endpointsRouter } = require('./routes/endpoints');
const { scenariosRouter } = require('./routes/scenarios');
const { activityRouter } = require('./routes/activity');
const { auditRouter } = require('./routes/audit');

// Service layer: the HTTP API. Routes read the request, call the business layer and
// write the response. No SQL, Redis or business rules live here.
function createService(business) {
  const session = sessionMiddleware(business.sessions);
  const deps = { business, session };

  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter(deps));
  app.use('/api', session.load);
  app.use('/api/session', sessionRouter(deps));
  app.use('/api/users', usersRouter(deps));
  app.use('/api/cycles', cyclesRouter(deps));
  app.use('/api/endpoints', endpointsRouter(deps));
  app.use('/api/scenarios', scenariosRouter(deps));
  app.use('/api/activity', activityRouter(deps));
  app.use('/api/audit', auditRouter(deps));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}

module.exports = { createService };
