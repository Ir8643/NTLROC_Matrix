// SQL used when loading spreadsheet exports. Every method is idempotent so a newer
// export can be imported over an older one.
function createImportRepository(db) {
  return {
    // Matches a person by name or initials (case-insensitive), creating them if new.
    async findOrCreateUser(value, initials) {
      const { rows } = await db.query(
        'SELECT id FROM users WHERE lower(name) = lower($1) OR upper(initials) = upper($1) LIMIT 1', [value]);
      if (rows.length) return { id: rows[0].id, created: false };
      const { rows: [user] } = await db.query(
        'INSERT INTO users (name, initials) VALUES ($1, $2) RETURNING id', [value, initials]);
      return { id: user.id, created: true };
    },

    async findOrCreateCycle(program, name) {
      const existing = await db.query('SELECT id FROM test_cycles WHERE program = $1 AND name = $2', [program, name]);
      if (existing.rows.length) return existing.rows[0].id;
      const { rows } = await db.query('INSERT INTO test_cycles (program, name) VALUES ($1, $2) RETURNING id', [program, name]);
      return rows[0].id;
    },

    async findOrCreateEndpoint({ provider, product, os, browser, label }) {
      const existing = await db.query('SELECT id FROM endpoints WHERE label = $1', [label]);
      if (existing.rows.length) return { id: existing.rows[0].id, created: false };
      const { rows: [p] } = await db.query(
        `INSERT INTO providers (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [provider]);
      const { rows: [e] } = await db.query(
        'INSERT INTO endpoints (provider_id, product, os, browser, label) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [p.id, product, os, browser, label]);
      return { id: e.id, created: true };
    },

    async findOrCreateScenario({ cycleId, kind, callerId, calleeId, sortOrder, sourceSheet, sourceCell }) {
      const inserted = await db.query(
        `INSERT INTO vrs_scenarios (cycle_id, kind, caller_endpoint_id, callee_endpoint_id, sort_order, source_sheet, source_cell)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (cycle_id, kind, caller_endpoint_id, callee_endpoint_id) DO NOTHING RETURNING id`,
        [cycleId, kind, callerId, calleeId, sortOrder, sourceSheet, sourceCell]);
      if (inserted.rows.length) return { id: inserted.rows[0].id, created: true };
      const { rows } = await db.query(
        'SELECT id FROM vrs_scenarios WHERE cycle_id = $1 AND kind = $2 AND caller_endpoint_id = $3 AND callee_endpoint_id = $4',
        [cycleId, kind, callerId, calleeId]);
      return { id: rows[0].id, created: false };
    },

    // Adds a result unless an identical one is already there. Returns true if added.
    async addResultIfNew({ scenarioId, testerId, testDate, callResults, finalDisposition, notes }) {
      const duplicate = await db.query(
        `SELECT 1 FROM vrs_results WHERE scenario_id = $1
           AND tester_id IS NOT DISTINCT FROM $2 AND test_date IS NOT DISTINCT FROM $3
           AND call_results IS NOT DISTINCT FROM $4 AND final_disposition IS NOT DISTINCT FROM $5`,
        [scenarioId, testerId, testDate, callResults, finalDisposition]);
      if (duplicate.rows.length) return false;
      await db.query(
        `INSERT INTO vrs_results (scenario_id, tester_id, test_date, call_results, final_disposition, notes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [scenarioId, testerId, testDate, callResults, finalDisposition, notes]);
      return true;
    },

    async findOrCreateService({ key, provider, platform, configuration }) {
      const existing = await db.query('SELECT id FROM ipcts_services WHERE service_key = $1', [key]);
      if (existing.rows.length) return { id: existing.rows[0].id, created: false };
      const { rows: [svc] } = await db.query(
        'INSERT INTO ipcts_services (service_key, provider, platform, configuration) VALUES ($1, $2, $3, $4) RETURNING id',
        [key, provider, platform, configuration]);
      return { id: svc.id, created: true };
    },

    // Inserts a test call, or updates it in place if its number exists and anything changed.
    async upsertIpctsCall(c) {
      const values = [c.cycleId, c.testCallNumber, c.serviceId, c.reviewerId, c.clipName, c.calledAt, c.caId,
        c.callStatus, c.issue, c.switchToCa, c.notes];
      const existing = await db.query('SELECT id FROM ipcts_test_calls WHERE test_call_number = $1', [c.testCallNumber]);
      if (existing.rows.length) {
        const { rowCount } = await db.query(
          `UPDATE ipcts_test_calls SET cycle_id = $1, service_id = $3, reviewer_id = $4, clip_name = $5, called_at = $6,
             ca_id = $7, call_status = $8, issue = $9, switch_to_ca = $10, notes = $11
           WHERE test_call_number = $2 AND (cycle_id, service_id, reviewer_id, clip_name, called_at, ca_id, call_status, issue, switch_to_ca, notes)
             IS DISTINCT FROM ($1, $3, $4, $5, $6::timestamp, $7, $8, $9, $10, $11)`, values);
        return { id: existing.rows[0].id, created: false, updated: rowCount > 0 };
      }
      const { rows: [row] } = await db.query(
        `INSERT INTO ipcts_test_calls (cycle_id, test_call_number, service_id, reviewer_id, clip_name, called_at, ca_id,
           call_status, issue, switch_to_ca, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`, values);
      return { id: row.id, created: true, updated: false };
    },

    async addOwner(callId, userId) {
      await db.query('INSERT INTO ipcts_call_owners (test_call_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [callId, userId]);
    },
  };
}

module.exports = { createImportRepository };
