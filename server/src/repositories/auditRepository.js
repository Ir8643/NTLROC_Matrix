function createAuditRepository(db) {
  return {
    async list({ table, recordId, actorId, before, limit }) {
      const { rows } = await db.query(`
        SELECT a.id, a.table_name AS "table", a.record_id AS "recordId", a.action, a.changed_at AS "changedAt",
               u.name AS actor, a.old_data AS "oldData", a.new_data AS "newData"
        FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
        WHERE ($1::text IS NULL OR a.table_name = $1)
          AND ($2::int IS NULL OR a.record_id = $2)
          AND ($3::int IS NULL OR a.actor_id = $3)
          AND ($4::bigint IS NULL OR a.id < $4)
        ORDER BY a.id DESC LIMIT $5`, [table, recordId, actorId, before, limit]);
      return rows;
    },
  };
}

module.exports = { createAuditRepository };
