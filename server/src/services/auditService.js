const { createAuditRepository } = require('../repositories/auditRepository');
const { oneOf, positiveInt } = require('./validate');

const TABLES = ['users', 'test_cycles', 'endpoints', 'endpoint_versions', 'vrs_scenarios', 'vrs_results', 'ipcts_services', 'ipcts_test_calls'];
const HIDDEN = new Set(['id', 'created_at', 'pass_calls', 'fail_calls']);

function diff(oldData, newData) {
  if (!oldData || !newData) return [];
  return Object.keys(newData)
    .filter((k) => !HIDDEN.has(k) && JSON.stringify(oldData[k]) !== JSON.stringify(newData[k]))
    .map((field) => ({ field, from: oldData[field], to: newData[field] }));
}

function createAuditService({ pool }) {
  return {
    async list(query) {
      const num = (v, f) => (v === undefined ? null : positiveInt(Number(v), f));
      const limit = Math.min(num(query.limit, 'limit') || 50, 200);
      const rows = await createAuditRepository(pool).list({
        table: query.table === undefined ? null : oneOf(query.table, 'table', TABLES),
        recordId: num(query.recordId, 'recordId'),
        actorId: num(query.actor, 'actor'),
        before: num(query.before, 'before'),
        limit,
      });
      const entries = rows.map(({ oldData, newData, firstId, ...e }) => ({
        ...e,
        id: Number(e.id),
        changes: e.count === 1 ? diff(oldData, newData) : [],
        data: e.count === 1 ? newData || oldData : null,
        firstId: Number(firstId),
      }));
      const last = entries[entries.length - 1];
      return { entries, nextBefore: entries.length === limit ? last.firstId : null };
    },
  };
}

module.exports = { createAuditService };
