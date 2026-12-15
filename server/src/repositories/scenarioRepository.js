function createScenarioRepository(db) {
  return {
    // Creates every ordered caller/callee pair. With copyScopeFrom, a pair that existed in
    // that cycle keeps its in-scope flag; a pair of two endpoints that were both in that cycle
    // but never paired was out of scope there (imports only hold in-scope pairs); a pair
    // with a new endpoint starts in scope.
    async generate({ cycleId, kinds, endpointIds, copyScopeFrom }) {
      const { rowCount } = await db.query(`
        WITH source_endpoints AS (
          SELECT caller_endpoint_id AS id FROM vrs_scenarios WHERE cycle_id = $4
          UNION SELECT callee_endpoint_id FROM vrs_scenarios WHERE cycle_id = $4
        )
        INSERT INTO vrs_scenarios (cycle_id, kind, caller_endpoint_id, callee_endpoint_id, in_scope, sort_order)
        SELECT $1, k.kind, caller.id, callee.id,
               CASE WHEN prev.id IS NOT NULL THEN prev.in_scope
                    WHEN known_caller.id IS NOT NULL AND known_callee.id IS NOT NULL THEN false
                    ELSE true END,
               row_number() OVER (PARTITION BY k.kind ORDER BY caller.ord, callee.ord)
        FROM unnest($2::text[]) AS k(kind)
        CROSS JOIN unnest($3::int[]) WITH ORDINALITY AS caller(id, ord)
        CROSS JOIN unnest($3::int[]) WITH ORDINALITY AS callee(id, ord)
        LEFT JOIN vrs_scenarios prev
          ON prev.cycle_id = $4 AND prev.kind = k.kind
         AND prev.caller_endpoint_id = caller.id AND prev.callee_endpoint_id = callee.id
        LEFT JOIN source_endpoints known_caller ON known_caller.id = caller.id
        LEFT JOIN source_endpoints known_callee ON known_callee.id = callee.id`,
      [cycleId, kinds, endpointIds, copyScopeFrom || null]);
      return rowCount;
    },

    async listForCycle(cycleId, { kind, assigneeId, status } = {}) {
      const { rows } = await db.query(`
        WITH latest AS (
          SELECT DISTINCT ON (r.scenario_id) r.scenario_id, r.final_disposition, r.call_results, r.test_date,
                 r.notes, t.name AS tester, t.initials AS tester_initials
          FROM vrs_results r LEFT JOIN users t ON t.id = r.tester_id
          ORDER BY r.scenario_id, r.test_date DESC NULLS LAST, r.created_at DESC, r.id DESC
        ),
        attempts AS (SELECT scenario_id, count(*)::int AS n FROM vrs_results GROUP BY scenario_id)
        SELECT s.id, s.kind, s.in_scope, s.sort_order,
               ce.id AS caller_id, ce.label AS caller_label, ee.id AS callee_id, ee.label AS callee_label,
               a.id AS assignee_id, a.name AS assignee_name, a.initials AS assignee_initials,
               l.final_disposition, l.call_results, l.test_date, l.notes, l.tester, l.tester_initials,
               coalesce(at.n, 0) AS attempts
        FROM vrs_scenarios s
        JOIN endpoints ce ON ce.id = s.caller_endpoint_id
        JOIN endpoints ee ON ee.id = s.callee_endpoint_id
        LEFT JOIN users a ON a.id = s.assigned_to
        LEFT JOIN latest l ON l.scenario_id = s.id
        LEFT JOIN attempts at ON at.scenario_id = s.id
        WHERE s.cycle_id = $1
          AND ($2::text IS NULL OR s.kind = $2)
          AND ($3::int IS NULL OR s.assigned_to = $3)
          AND ($4::text IS NULL
               OR ($4 = 'untested' AND s.in_scope AND l.scenario_id IS NULL)
               OR ($4 = 'passed' AND s.in_scope AND l.final_disposition = 'P')
               OR ($4 = 'failed' AND s.in_scope AND l.final_disposition = 'F')
               OR ($4 = 'out_of_scope' AND NOT s.in_scope))
        ORDER BY s.kind, s.sort_order NULLS LAST, s.id`, [cycleId, kind || null, assigneeId || null, status || null]);
      return rows.map(toScenario);
    },

    async findById(id) {
      const { rows } = await db.query('SELECT id, cycle_id AS "cycleId", in_scope AS "inScope" FROM vrs_scenarios WHERE id = $1', [id]);
      return rows[0] || null;
    },

    async update(id, { inScope, assignedTo }) {
      const sets = [];
      const values = [id];
      if (inScope !== undefined) { values.push(inScope); sets.push(`in_scope = $${values.length}`); }
      if (assignedTo !== undefined) { values.push(assignedTo); sets.push(`assigned_to = $${values.length}`); }
      await db.query(`UPDATE vrs_scenarios SET ${sets.join(', ')} WHERE id = $1`, values);
    },

    async addResult({ scenarioId, testerId, testDate, callResults, finalDisposition, notes }) {
      const { rows } = await db.query(
        `INSERT INTO vrs_results (scenario_id, tester_id, test_date, call_results, final_disposition, notes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, test_date AS "testDate", call_results AS "callResults", pass_calls AS "passCalls",
                   fail_calls AS "failCalls", final_disposition AS "finalDisposition", notes`,
        [scenarioId, testerId, testDate, callResults, finalDisposition, notes]);
      return rows[0];
    },

    async results(scenarioId) {
      const { rows } = await db.query(
        `SELECT r.id, r.test_date AS "testDate", r.call_results AS "callResults", r.pass_calls AS "passCalls",
                r.fail_calls AS "failCalls", r.final_disposition AS "finalDisposition", r.notes,
                u.name AS tester, r.created_at AS "createdAt"
         FROM vrs_results r LEFT JOIN users u ON u.id = r.tester_id
         WHERE r.scenario_id = $1 ORDER BY r.test_date DESC NULLS LAST, r.created_at DESC, r.id DESC`, [scenarioId]);
      return rows;
    },
  };
}

function toScenario(r) {
  return {
    id: r.id,
    kind: r.kind,
    inScope: r.in_scope,
    caller: { id: r.caller_id, label: r.caller_label },
    callee: { id: r.callee_id, label: r.callee_label },
    assignee: r.assignee_id ? { id: r.assignee_id, name: r.assignee_name, initials: r.assignee_initials } : null,
    latest: r.final_disposition || r.call_results ? {
      finalDisposition: r.final_disposition, callResults: r.call_results, testDate: r.test_date,
      notes: r.notes, tester: r.tester, testerInitials: r.tester_initials,
    } : null,
    attempts: r.attempts,
  };
}

module.exports = { createScenarioRepository };
