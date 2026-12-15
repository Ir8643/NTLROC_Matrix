// Versions are append-only; the newest row per endpoint and cycle is the current one.
function createVersionRepository(db) {
  return {
    // Every endpoint used in the cycle, with its current and previous version.
    async listForCycle(cycleId) {
      const { rows } = await db.query(`
        WITH used AS (
          SELECT caller_endpoint_id AS endpoint_id FROM vrs_scenarios WHERE cycle_id = $1
          UNION SELECT callee_endpoint_id FROM vrs_scenarios WHERE cycle_id = $1
        ),
        ranked AS (
          SELECT v.*, row_number() OVER (PARTITION BY v.endpoint_id ORDER BY v.recorded_at DESC, v.id DESC) AS n
          FROM endpoint_versions v WHERE v.cycle_id = $1
        )
        SELECT e.id AS endpoint_id, e.label, p.name AS provider,
               cur.version, prev.version AS previous_version, cur.recorded_at, u.name AS recorded_by
        FROM used
        JOIN endpoints e ON e.id = used.endpoint_id
        JOIN providers p ON p.id = e.provider_id
        LEFT JOIN ranked cur ON cur.endpoint_id = e.id AND cur.n = 1
        LEFT JOIN ranked prev ON prev.endpoint_id = e.id AND prev.n = 2
        LEFT JOIN users u ON u.id = cur.recorded_by
        ORDER BY p.name, e.label`, [cycleId]);
      return rows.map((r) => ({
        endpoint: { id: r.endpoint_id, label: r.label, provider: r.provider },
        version: r.version,
        previousVersion: r.previous_version,
        recordedAt: r.recorded_at,
        recordedBy: r.recorded_by,
      }));
    },
    async record({ cycleId, endpointId, version, userId }) {
      const { rows } = await db.query(
        `INSERT INTO endpoint_versions (cycle_id, endpoint_id, version, recorded_by) VALUES ($1, $2, $3, $4) RETURNING id`,
        [cycleId, endpointId, version, userId]);
      return rows[0];
    },
    // Copies the current version of each endpoint from one cycle into another.
    async copyLatest({ fromCycleId, toCycleId, endpointIds, userId }) {
      await db.query(`
        INSERT INTO endpoint_versions (cycle_id, endpoint_id, version, recorded_by)
        SELECT DISTINCT ON (endpoint_id) $2::int, endpoint_id, version, $4::int
        FROM endpoint_versions WHERE cycle_id = $1 AND endpoint_id = ANY($3::int[])
        ORDER BY endpoint_id, recorded_at DESC, id DESC`, [fromCycleId, toCycleId, endpointIds, userId]);
    },
  };
}

module.exports = { createVersionRepository };
