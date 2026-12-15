const { notFound } = require('../middleware/errors');

function toCycle(row) {
  const { total, done, passed, failed, start_date: startDate, end_date: endDate, ...rest } = row;
  return { ...rest, startDate, endDate, progress: { total, done, passed, failed, remaining: total - done } };
}

function createCycleService({ cycles }) {
  return {
    async list() {
      return (await cycles.list()).map(toCycle);
    },
    async get(id) {
      const row = await cycles.findById(id);
      if (!row) throw notFound('Cycle not found');
      return toCycle(row);
    },
  };
}

module.exports = { createCycleService };
