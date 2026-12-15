// Rows written by one transaction share changed_at (now() is the transaction start), so
// bulk changes such as generating a matrix collapse into one entry with a count.
function createAuditRepository(db) {
  return {
    async list({ table, recordId, actorId, before, limit }) {
      const { rows } = await db.query(`
        WITH filtered AS (
          SELECT a.* FROM audit_log a
          WHERE ($1::text IS NULL OR a.table_name = $1)
            AND ($2::int IS NULL OR a.record_id = $2)
            AND ($3::int IS NULL OR a.actor_id = $3)
            AND ($4::bigint IS NULL OR a.id < $4)
        ),
        grouped AS (
          SELECT table_name, action, actor_id, changed_at, count(*)::int AS count, max(id) AS id, min(id) AS first_id
          FROM filtered GROUP BY table_name, action, actor_id, changed_at
          ORDER BY max(id) DESC LIMIT $5
        )
        SELECT g.id, g.first_id AS "firstId", g.count, g.table_name AS "table", a.record_id AS "recordId", g.action,
               g.changed_at AS "changedAt", u.name AS actor, a.old_data AS "oldData", a.new_data AS "newData"
        FROM grouped g
        JOIN audit_log a ON a.id = g.id
        LEFT JOIN users u ON u.id = g.actor_id
        ORDER BY g.id DESC`, [table, recordId, actorId, before, limit]);
      return rows;
    },
  };
}

module.exports = { createAuditRepository };
