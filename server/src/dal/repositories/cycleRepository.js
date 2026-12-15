// Data access for test cycles. Progress counts the latest result of each in-scope
// VRS scenario, and each IP CTS call with a good/bad status.
const CYCLE_WITH_PROGRESS = `
  WITH latest AS (
    SELECT DISTINCT ON (r.scenario_id) r.scenario_id, r.final_disposition
    FROM vrs_results r
    ORDER BY r.scenario_id, r.test_date DESC NULLS LAST, r.created_at DESC, r.id DESC
  ),
  vrs AS (
    SELECT s.cycle_id,
           count(*)::int AS total,
           count(l.scenario_id)::int AS done,
           count(*) FILTER (WHERE l.final_disposition = 'P')::int AS passed,
           count(*) FILTER (WHERE l.final_disposition = 'F')::int AS failed
    FROM vrs_scenarios s LEFT JOIN latest l ON l.scenario_id = s.id
    WHERE s.in_scope
    GROUP BY s.cycle_id
  ),
  ipcts AS (
    SELECT cycle_id,
           count(*)::int AS total,
           count(call_status)::int AS done,
           count(*) FILTER (WHERE call_status = 'good')::int AS passed,
           count(*) FILTER (WHERE call_status = 'bad')::int AS failed
    FROM ipcts_test_calls GROUP BY cycle_id
  )
  SELECT c.id, c.name, c.program, c.status, c.start_date, c.end_date,
         coalesce(v.total, i.total, 0) AS total,
         coalesce(v.done, i.done, 0) AS done,
         coalesce(v.passed, i.passed, 0) AS passed,
         coalesce(v.failed, i.failed, 0) AS failed
  FROM test_cycles c
  LEFT JOIN vrs v ON v.cycle_id = c.id AND c.program = 'VRS'
  LEFT JOIN ipcts i ON i.cycle_id = c.id AND c.program = 'IPCTS'`;

function createCycleRepository(db) {
  return {
    async list() {
      const { rows } = await db.query(`${CYCLE_WITH_PROGRESS} ORDER BY c.name`);
      return rows;
    },
    async create({ name, program, startDate, endDate }) {
      const { rows } = await db.query(
        'INSERT INTO test_cycles (name, program, start_date, end_date) VALUES ($1, $2, $3, $4) RETURNING id',
        [name, program, startDate, endDate]);
      return rows[0].id;
    },
    async update(id, changes) {
      const columns = { name: 'name', status: 'status', startDate: 'start_date', endDate: 'end_date' };
      const keys = Object.keys(changes);
      const sets = keys.map((k, i) => `${columns[k]} = $${i + 2}`).join(', ');
      const { rowCount } = await db.query(`UPDATE test_cycles SET ${sets} WHERE id = $1`, [id, ...keys.map((k) => changes[k])]);
      return rowCount > 0;
    },
    async exists(id) {
      const { rows } = await db.query('SELECT program FROM test_cycles WHERE id = $1', [id]);
      return rows[0] || null;
    },
    async findById(id) {
      const { rows } = await db.query(`${CYCLE_WITH_PROGRESS} WHERE c.id = $1`, [id]);
      return rows[0] || null;
    },
  };
}

module.exports = { createCycleRepository };
