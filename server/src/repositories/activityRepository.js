function createActivityRepository(db) {
  return {
    async scenarioDetails(ids) {
      if (!ids.length) return [];
      const { rows } = await db.query(`
        SELECT s.id, s.kind, c.name AS cycle, c.id AS cycle_id, ce.label AS caller, ee.label AS callee
        FROM vrs_scenarios s
        JOIN test_cycles c ON c.id = s.cycle_id
        JOIN endpoints ce ON ce.id = s.caller_endpoint_id
        JOIN endpoints ee ON ee.id = s.callee_endpoint_id
        WHERE s.id = ANY($1::int[])`, [ids]);
      return rows.map((r) => ({ id: r.id, kind: r.kind, cycle: r.cycle, cycleId: r.cycle_id, caller: r.caller, callee: r.callee }));
    },
    async recentResults(limit = 20) {
      const { rows } = await db.query(`
        SELECT r.id, r.created_at AS "at", u.name AS tester, c.name AS cycle, s.kind,
               ce.label AS caller, ee.label AS callee, r.call_results AS "callResults", r.final_disposition AS "finalDisposition"
        FROM vrs_results r
        JOIN vrs_scenarios s ON s.id = r.scenario_id
        JOIN test_cycles c ON c.id = s.cycle_id
        JOIN endpoints ce ON ce.id = s.caller_endpoint_id
        JOIN endpoints ee ON ee.id = s.callee_endpoint_id
        LEFT JOIN users u ON u.id = r.tester_id
        ORDER BY r.created_at DESC, r.id DESC LIMIT $1`, [limit]);
      return rows;
    },
    async resultsToday() {
      const { rows } = await db.query(`
        SELECT u.name, u.initials, count(*)::int AS results
        FROM vrs_results r JOIN users u ON u.id = r.tester_id
        WHERE r.created_at >= date_trunc('day', now())
        GROUP BY u.id ORDER BY results DESC, u.name`);
      return rows;
    },
  };
}

module.exports = { createActivityRepository };
