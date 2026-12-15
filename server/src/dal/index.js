const { withTransaction, translating } = require('./db');
const { createUserRepository } = require('./repositories/userRepository');
const { createCycleRepository } = require('./repositories/cycleRepository');
const { createEndpointRepository } = require('./repositories/endpointRepository');
const { createScenarioRepository } = require('./repositories/scenarioRepository');
const { createVersionRepository } = require('./repositories/versionRepository');
const { createActivityRepository } = require('./repositories/activityRepository');
const { createAuditRepository } = require('./repositories/auditRepository');
const { createImportRepository } = require('./repositories/importRepository');
const { createSessionStore } = require('./stores/sessionStore');
const { createActivityStore } = require('./stores/activityStore');

function repositories(db) {
  return {
    users: createUserRepository(db),
    cycles: createCycleRepository(db),
    endpoints: createEndpointRepository(db),
    scenarios: createScenarioRepository(db),
    versions: createVersionRepository(db),
    activity: createActivityRepository(db),
    audit: createAuditRepository(db),
    imports: createImportRepository(db),
  };
}

// Data access layer: the only code that talks to Postgres and Redis.
// Reads use the pool directly; writes go through transaction(actorId, fn), which hands fn
// repositories bound to one transaction and records actorId for the audit trigger.
function createDataAccess({ pool, redis = null }) {
  return {
    ...repositories(translating(pool)),
    transaction: (actorId, fn) => withTransaction(pool, actorId, (client) => fn(repositories(client))),
    sessions: redis && createSessionStore(redis),
    liveActivity: redis && createActivityStore(redis),
    async ping() {
      const check = async (fn) => { try { await fn(); return 'ok'; } catch { return 'down'; } };
      return {
        database: await check(() => pool.query('SELECT 1')),
        redis: redis ? await check(() => redis.ping()) : 'down',
      };
    },
  };
}

module.exports = { createDataAccess };
