const { createUserManager } = require('./users');
const { createSessionManager } = require('./sessions');
const { createEndpointManager } = require('./endpoints');
const { createCycleManager } = require('./cycles');
const { createScenarioManager } = require('./scenarios');
const { createActivityManager } = require('./activity');
const { createAuditManager } = require('./audit');
const { createImportManager } = require('./imports');

// Business layer: validation, permissions and workflows. It knows nothing about HTTP,
// SQL or Redis; it works only through the data access layer it is given.
function createBusiness(dal) {
  const activity = dal.liveActivity ? createActivityManager(dal) : null;
  return {
    users: createUserManager(dal),
    sessions: dal.sessions ? createSessionManager(dal) : null,
    endpoints: createEndpointManager(dal),
    cycles: createCycleManager(dal),
    scenarios: createScenarioManager(dal, { onResult: (event) => (activity ? activity.resultRecorded(event) : undefined) }),
    activity,
    audit: createAuditManager(dal),
    imports: createImportManager(dal),
    async health() {
      const status = await dal.ping();
      return { status: status.database === 'ok' && status.redis === 'ok' ? 'ok' : 'degraded', ...status };
    },
  };
}

module.exports = { createBusiness };
