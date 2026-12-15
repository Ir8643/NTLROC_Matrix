const { withTransaction } = require('../db/pool');
const { createCycleRepository } = require('../repositories/cycleRepository');
const { createEndpointRepository } = require('../repositories/endpointRepository');
const { createScenarioRepository } = require('../repositories/scenarioRepository');
const { createVersionRepository } = require('../repositories/versionRepository');
const { notFound, badRequest } = require('../middleware/errors');
const { onlyKeys, requiredText, oneOf, isoDate, positiveInt } = require('./validate');

function toCycle(row) {
  const { total, done, passed, failed, start_date: startDate, end_date: endDate, ...rest } = row;
  return { ...rest, startDate, endDate, progress: { total, done, passed, failed, remaining: total - done } };
}

function createCycleService({ pool }) {
  const cycles = createCycleRepository(pool);

  async function get(id) {
    const row = await cycles.findById(id);
    if (!row) throw notFound('Cycle not found');
    return toCycle(row);
  }

  async function requireCycle(id) {
    const cycle = await cycles.exists(id);
    if (!cycle) throw notFound('Cycle not found');
    return cycle;
  }

  return {
    async list() {
      return (await cycles.list()).map(toCycle);
    },
    get,

    // Creates a cycle. For VRS, every ordered pair of the chosen endpoints becomes a
    // scenario for each kind; copyScopeFrom carries over scope and app versions.
    async create(actor, body) {
      onlyKeys(body, ['name', 'program', 'kinds', 'endpointIds', 'copyScopeFrom', 'startDate', 'endDate']);
      const name = requiredText(body.name, 'name', { max: 60 });
      const program = oneOf(body.program, 'program', ['VRS', 'IPCTS']);
      const startDate = isoDate(body.startDate, 'startDate');
      const endDate = isoDate(body.endDate, 'endDate');
      if (startDate && endDate && endDate < startDate) throw badRequest('endDate is before startDate');

      let kinds = [];
      let endpointIds = [];
      let copyScopeFrom = null;
      if (program === 'VRS') {
        if (!Array.isArray(body.kinds) || !body.kinds.length) throw badRequest('Pick at least one of P2P or VM');
        kinds = [...new Set(body.kinds.map((k) => oneOf(k, 'kinds', ['P2P', 'VM'])))];
        if (!Array.isArray(body.endpointIds) || !body.endpointIds.length) throw badRequest('Pick at least one endpoint');
        endpointIds = [...new Set(body.endpointIds.map((id) => positiveInt(id, 'endpointIds')))];
        if ((await createEndpointRepository(pool).findByIds(endpointIds)).length !== endpointIds.length) {
          throw badRequest('One or more endpoints do not exist');
        }
        if (body.copyScopeFrom !== undefined && body.copyScopeFrom !== null) {
          copyScopeFrom = positiveInt(body.copyScopeFrom, 'copyScopeFrom');
          const source = await cycles.exists(copyScopeFrom);
          if (!source || source.program !== 'VRS') throw badRequest('copyScopeFrom must be an existing VRS cycle');
        }
      }

      const id = await withTransaction(pool, actor.id, async (db) => {
        const cycleId = await createCycleRepository(db).create({ name, program, startDate, endDate });
        if (program === 'VRS') {
          await createScenarioRepository(db).generate({ cycleId, kinds, endpointIds, copyScopeFrom });
          if (copyScopeFrom) {
            await createVersionRepository(db).copyLatest({ fromCycleId: copyScopeFrom, toCycleId: cycleId, endpointIds, userId: actor.id });
          }
        }
        return cycleId;
      });
      return get(id);
    },

    async update(actor, id, body) {
      onlyKeys(body, ['name', 'status', 'startDate', 'endDate']);
      const changes = {};
      if ('name' in body) changes.name = requiredText(body.name, 'name', { max: 60 });
      if ('status' in body) changes.status = oneOf(body.status, 'status', ['planned', 'active', 'closed']);
      if ('startDate' in body) changes.startDate = isoDate(body.startDate, 'startDate');
      if ('endDate' in body) changes.endDate = isoDate(body.endDate, 'endDate');
      if (!Object.keys(changes).length) throw badRequest('Nothing to change');
      const found = await withTransaction(pool, actor.id, (db) => createCycleRepository(db).update(id, changes));
      if (!found) throw notFound('Cycle not found');
      return get(id);
    },

    async versions(id) {
      await requireCycle(id);
      return createVersionRepository(pool).listForCycle(id);
    },

    async recordVersion(actor, id, body) {
      onlyKeys(body, ['endpointId', 'version']);
      await requireCycle(id);
      const endpointId = positiveInt(body.endpointId, 'endpointId');
      const version = requiredText(body.version, 'version', { max: 60 });
      const used = (await createVersionRepository(pool).listForCycle(id)).some((v) => v.endpoint.id === endpointId);
      if (!used) throw badRequest('That endpoint is not part of this cycle');
      await withTransaction(pool, actor.id, (db) =>
        createVersionRepository(db).record({ cycleId: id, endpointId, version, userId: actor.id }));
      return { endpointId, version };
    },

    async scenarios(id, query) {
      await requireCycle(id);
      const filters = {};
      if (query.kind) filters.kind = oneOf(query.kind, 'kind', ['P2P', 'VM']);
      if (query.status) filters.status = oneOf(query.status, 'status', ['untested', 'passed', 'failed', 'out_of_scope']);
      if (query.assignee) filters.assigneeId = positiveInt(Number(query.assignee), 'assignee');
      return createScenarioRepository(pool).listForCycle(id, filters);
    },
  };
}

module.exports = { createCycleService };
