const { withTransaction } = require('../db/pool');
const { formatEndpointLabel } = require('./endpointLabel');

// Finds a person by name or initials (case-insensitive), creating them if new.
// Short all-caps values such as "TE" are treated as initials.
async function findOrCreateUser(client, value, created) {
  const { rows } = await client.query(
    'SELECT id FROM users WHERE lower(name) = lower($1) OR upper(initials) = upper($1) LIMIT 1', [value]);
  if (rows.length) return rows[0].id;
  const looksLikeInitials = /^[A-Z]{1,4}$/.test(value);
  const { rows: [user] } = await client.query(
    'INSERT INTO users (name, initials) VALUES ($1, $2) RETURNING id', [value, looksLikeInitials ? value : null]);
  created.add(value);
  return user.id;
}

async function findOrCreateCycle(client, program, name) {
  const { rows } = await client.query(
    `INSERT INTO test_cycles (program, name) VALUES ($1, $2)
     ON CONFLICT (program, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [program, name]);
  return rows[0].id;
}

async function findOrCreateEndpoint(client, endpoint, cache, counter) {
  const label = formatEndpointLabel(endpoint);
  if (cache.has(label)) return cache.get(label);
  const existing = await client.query('SELECT id FROM endpoints WHERE label = $1', [label]);
  let id;
  if (existing.rows.length) {
    id = existing.rows[0].id;
  } else {
    const { rows: [provider] } = await client.query(
      `INSERT INTO providers (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [endpoint.provider]);
    const { rows: [row] } = await client.query(
      `INSERT INTO endpoints (provider_id, product, os, browser, label) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [provider.id, endpoint.product, endpoint.os, endpoint.browser, label]);
    id = row.id;
    counter.endpoints += 1;
  }
  cache.set(label, id);
  return id;
}

// Loads parsed VRS long-form rows (see vrsLongForm.js) into a cycle.
// Safe to run repeatedly on newer exports: existing scenarios and identical results are skipped.
async function importVrsCycle(pool, { cycleName, scenarios, actorId = null }) {
  return withTransaction(pool, actorId, async (client) => {
    const counter = { endpoints: 0, scenarios: 0, results: 0 };
    const newUsers = new Set();
    const endpointCache = new Map();
    const cycleId = await findOrCreateCycle(client, 'VRS', cycleName);

    for (const s of scenarios) {
      const callerId = await findOrCreateEndpoint(client, s.caller, endpointCache, counter);
      const calleeId = await findOrCreateEndpoint(client, s.callee, endpointCache, counter);
      const inserted = await client.query(
        `INSERT INTO vrs_scenarios (cycle_id, kind, caller_endpoint_id, callee_endpoint_id, sort_order, source_sheet, source_cell)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (cycle_id, kind, caller_endpoint_id, callee_endpoint_id) DO NOTHING RETURNING id`,
        [cycleId, s.kind, callerId, calleeId, s.sortOrder, s.sourceSheet, s.sourceCell]);
      let scenarioId;
      if (inserted.rows.length) {
        scenarioId = inserted.rows[0].id;
        counter.scenarios += 1;
      } else {
        const { rows } = await client.query(
          'SELECT id FROM vrs_scenarios WHERE cycle_id = $1 AND kind = $2 AND caller_endpoint_id = $3 AND callee_endpoint_id = $4',
          [cycleId, s.kind, callerId, calleeId]);
        scenarioId = rows[0].id;
      }

      if (!s.result) continue;
      const r = s.result;
      const testerId = r.tester ? await findOrCreateUser(client, r.tester, newUsers) : null;
      const duplicate = await client.query(
        `SELECT 1 FROM vrs_results WHERE scenario_id = $1
           AND tester_id IS NOT DISTINCT FROM $2 AND test_date IS NOT DISTINCT FROM $3
           AND call_results IS NOT DISTINCT FROM $4 AND final_disposition IS NOT DISTINCT FROM $5`,
        [scenarioId, testerId, r.testDate, r.callResults, r.finalDisposition]);
      if (duplicate.rows.length) continue;
      await client.query(
        `INSERT INTO vrs_results (scenario_id, tester_id, test_date, call_results, final_disposition, notes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [scenarioId, testerId, r.testDate, r.callResults, r.finalDisposition, r.notes]);
      counter.results += 1;
    }

    return { cycleId, ...counter, newUsers: [...newUsers].sort() };
  });
}

// Loads parsed IP CTS rows (see ipctsSheet.js). Test call numbers are unique, so a
// re-import updates existing calls in place and the audit log keeps the old values.
async function importIpctsCalls(pool, { cycleName, calls, actorId = null }) {
  return withTransaction(pool, actorId, async (client) => {
    const counter = { calls: 0, updated: 0, services: 0 };
    const newUsers = new Set();
    const cycleId = await findOrCreateCycle(client, 'IPCTS', cycleName);

    for (const c of calls) {
      let serviceId = null;
      if (c.service.key) {
        const existing = await client.query('SELECT id FROM ipcts_services WHERE service_key = $1', [c.service.key]);
        if (existing.rows.length) {
          serviceId = existing.rows[0].id;
        } else {
          const { rows: [svc] } = await client.query(
            'INSERT INTO ipcts_services (service_key, provider, platform, configuration) VALUES ($1, $2, $3, $4) RETURNING id',
            [c.service.key, c.service.provider, c.service.platform, c.service.configuration]);
          serviceId = svc.id;
          counter.services += 1;
        }
      }
      const reviewerId = c.reviewer ? await findOrCreateUser(client, c.reviewer, newUsers) : null;
      const values = [cycleId, c.testCallNumber, serviceId, reviewerId, c.clipName, c.calledAt, c.caId,
        c.callStatus, c.issue, c.switchToCa, c.notes];

      const existing = await client.query('SELECT id FROM ipcts_test_calls WHERE test_call_number = $1', [c.testCallNumber]);
      let callId;
      if (existing.rows.length) {
        callId = existing.rows[0].id;
        const { rowCount } = await client.query(
          `UPDATE ipcts_test_calls SET cycle_id = $1, service_id = $3, reviewer_id = $4, clip_name = $5, called_at = $6,
             ca_id = $7, call_status = $8, issue = $9, switch_to_ca = $10, notes = $11
           WHERE test_call_number = $2 AND (cycle_id, service_id, reviewer_id, clip_name, called_at, ca_id, call_status, issue, switch_to_ca, notes)
             IS DISTINCT FROM ($1, $3, $4, $5, $6::timestamp, $7, $8, $9, $10, $11)`, values);
        counter.updated += rowCount;
      } else {
        const { rows: [row] } = await client.query(
          `INSERT INTO ipcts_test_calls (cycle_id, test_call_number, service_id, reviewer_id, clip_name, called_at, ca_id,
             call_status, issue, switch_to_ca, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`, values);
        callId = row.id;
        counter.calls += 1;
      }

      for (const owner of c.owners) {
        const ownerId = await findOrCreateUser(client, owner, newUsers);
        await client.query(
          'INSERT INTO ipcts_call_owners (test_call_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [callId, ownerId]);
      }
    }

    return { cycleId, ...counter, newUsers: [...newUsers].sort() };
  });
}

module.exports = { importVrsCycle, importIpctsCalls, findOrCreateUser };
