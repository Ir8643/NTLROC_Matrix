const { notFound, validation } = require('../common/errors');
const { requireAdmin } = require('./permissions');
const { onlyKeys, requiredText, oneOf, isoDate, positiveInt } = require('./validate');

function toCycle(row) {
  const { total, done, passed, failed, start_date: startDate, end_date: endDate, ...rest } = row;
  return { ...rest, startDate, endDate, progress: { total, done, passed, failed, remaining: total - done } };
}

// Test cycles, the VRS matrix inside each one, and app versions per endpoint.
function createCycleManager(dal) {
  async function get(id) {
    const row = await dal.cycles.findById(id);
    if (!row) throw notFound('Cycle not found');
    return toCycle(row);
  }

  async function requireCycle(id) {
    const cycle = await dal.cycles.exists(id);
    if (!cycle) throw notFound('Cycle not found');
    return cycle;
  }

  return {
    list: async () => (await dal.cycles.list()).map(toCycle),
    get,

    // For VRS, every ordered pair of the chosen endpoints becomes a scenario for each kind.
    // copyScopeFrom carries over the earlier cycle's scope and app versions.
    async create(actor, body) {
      requireAdmin(actor);
      onlyKeys(body, ['name', 'program', 'kinds', 'endpointIds', 'copyScopeFrom', 'startDate', 'endDate']);
      const name = requiredText(body.name, 'name', { max: 60 });
      const program = oneOf(body.program, 'program', ['VRS', 'IPCTS']);
      const startDate = isoDate(body.startDate, 'startDate');
      const endDate = isoDate(body.endDate, 'endDate');
      if (startDate && endDate && endDate < startDate) throw validation('endDate is before startDate');

      let kinds = [];
      let endpointIds = [];
      let copyScopeFrom = null;
      if (program === 'VRS') {
        if (!Array.isArray(body.kinds) || !body.kinds.length) throw validation('Pick at least one of P2P or VM');
        kinds = [...new Set(body.kinds.map((k) => oneOf(k, 'kinds', ['P2P', 'VM'])))];
        if (!Array.isArray(body.endpointIds) || !body.endpointIds.length) throw validation('Pick at least one endpoint');
        endpointIds = [...new Set(body.endpointIds.map((id) => positiveInt(id, 'endpointIds')))];
        if ((await dal.endpoints.findByIds(endpointIds)).length !== endpointIds.length) {
          throw validation('One or more endpoints do not exist');
        }
        if (body.copyScopeFrom !== undefined && body.copyScopeFrom !== null) {
          copyScopeFrom = positiveInt(body.copyScopeFrom, 'copyScopeFrom');
          const source = await dal.cycles.exists(copyScopeFrom);
          if (!source || source.program !== 'VRS') throw validation('copyScopeFrom must be an existing VRS cycle');
        }
      }

      const id = await dal.transaction(actor.id, async (tx) => {
        const cycleId = await tx.cycles.create({ name, program, startDate, endDate });
        if (program === 'VRS') {
          await tx.scenarios.generate({ cycleId, kinds, endpointIds, copyScopeFrom });
          if (copyScopeFrom) {
            await tx.versions.copyLatest({ fromCycleId: copyScopeFrom, toCycleId: cycleId, endpointIds, userId: actor.id });
          }
        }
        return cycleId;
      });
      return get(id);
    },

    async update(actor, id, body) {
      requireAdmin(actor);
      onlyKeys(body, ['name', 'status', 'startDate', 'endDate']);
      const changes = {};
      if ('name' in body) changes.name = requiredText(body.name, 'name', { max: 60 });
      if ('status' in body) changes.status = oneOf(body.status, 'status', ['planned', 'active', 'closed']);
      if ('startDate' in body) changes.startDate = isoDate(body.startDate, 'startDate');
      if ('endDate' in body) changes.endDate = isoDate(body.endDate, 'endDate');
      if (!Object.keys(changes).length) throw validation('Nothing to change');
      const found = await dal.transaction(actor.id, (tx) => tx.cycles.update(id, changes));
      if (!found) throw notFound('Cycle not found');
      return get(id);
    },

    async versions(id) {
      await requireCycle(id);
      return dal.versions.listForCycle(id);
    },

    // Anyone signed in can update a version; the previous one stays in the history.
    async recordVersion(actor, id, body) {
      onlyKeys(body, ['endpointId', 'version']);
      await requireCycle(id);
      const endpointId = positiveInt(body.endpointId, 'endpointId');
      const version = requiredText(body.version, 'version', { max: 60 });
      const used = (await dal.versions.listForCycle(id)).some((v) => v.endpoint.id === endpointId);
      if (!used) throw validation('That endpoint is not part of this cycle');
      await dal.transaction(actor.id, (tx) => tx.versions.record({ cycleId: id, endpointId, version, userId: actor.id }));
      return { endpointId, version };
    },

    async scenarios(id, query) {
      await requireCycle(id);
      const filters = {};
      if (query.kind) filters.kind = oneOf(query.kind, 'kind', ['P2P', 'VM']);
      if (query.status) filters.status = oneOf(query.status, 'status', ['untested', 'passed', 'failed', 'out_of_scope']);
      if (query.assignee) filters.assigneeId = positiveInt(Number(query.assignee), 'assignee');
      return dal.scenarios.listForCycle(id, filters);
    },
  };
}

module.exports = { createCycleManager };
