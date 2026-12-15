const { freshDatabase } = require('../helpers/db');
const { migrate } = require('../../src/db/migrate');
const { withTransaction } = require('../../src/db/pool');

let pool;
beforeAll(async () => { pool = await freshDatabase(); });
afterAll(async () => { await pool.end(); });

async function seedScenario() {
  const { rows: [cycle] } = await pool.query("INSERT INTO test_cycles (name, program) VALUES ('C1', 'VRS') RETURNING id");
  const { rows: [prov] } = await pool.query("INSERT INTO providers (name) VALUES ('Purple') RETURNING id");
  const { rows: [ep] } = await pool.query(
    "INSERT INTO endpoints (provider_id, product, label) VALUES ($1, 'OneVP', 'Purple (OneVP / None / None)') RETURNING id", [prov.id]);
  const { rows: [sc] } = await pool.query(
    "INSERT INTO vrs_scenarios (cycle_id, kind, caller_endpoint_id, callee_endpoint_id) VALUES ($1, 'P2P', $2, $2) RETURNING id",
    [cycle.id, ep.id]);
  return { cycleId: cycle.id, endpointId: ep.id, scenarioId: sc.id };
}

test('migrations can be run again without changes', async () => {
  await expect(migrate(pool)).resolves.toBeUndefined();
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM schema_migrations');
  expect(rows[0].n).toBe(1);
});

test('pass and fail counts are computed from the P/F string', async () => {
  const { scenarioId } = await seedScenario();
  const { rows: [r] } = await pool.query(
    "INSERT INTO vrs_results (scenario_id, call_results, final_disposition) VALUES ($1, 'FPPF', 'P') RETURNING pass_calls, fail_calls",
    [scenarioId]);
  expect(r).toEqual({ pass_calls: 2, fail_calls: 2 });
  await expect(pool.query("INSERT INTO vrs_results (scenario_id, call_results) VALUES ($1, 'PX')", [scenarioId]))
    .rejects.toThrow(/check constraint/);
});

test('changes are written to the audit log with the acting user', async () => {
  const { rows: [user] } = await pool.query("INSERT INTO users (name, initials) VALUES ('Tony', 'TE') RETURNING id");
  const { rows: [cycle] } = await withTransaction(pool, user.id, (c) =>
    c.query("INSERT INTO test_cycles (name, program) VALUES ('Audit cycle', 'VRS') RETURNING id"));
  await withTransaction(pool, user.id, (c) =>
    c.query("UPDATE test_cycles SET status = 'closed' WHERE id = $1", [cycle.id]));

  const { rows } = await pool.query(
    "SELECT action, actor_id, old_data->>'status' AS before, new_data->>'status' AS after FROM audit_log WHERE table_name = 'test_cycles' AND record_id = $1 ORDER BY id",
    [cycle.id]);
  expect(rows).toEqual([
    { action: 'INSERT', actor_id: user.id, before: null, after: 'active' },
    { action: 'UPDATE', actor_id: user.id, before: 'active', after: 'closed' },
  ]);
});
