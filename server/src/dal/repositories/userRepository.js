const COLUMNS = 'id, name, initials, email, role, active, created_at AS "createdAt"';

function createUserRepository(db) {
  return {
    async list({ activeOnly = false } = {}) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM users ${activeOnly ? 'WHERE active' : ''} ORDER BY active DESC, lower(name)`);
      return rows;
    },
    async findById(id) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
      return rows[0] || null;
    },
    async findByNameOrInitials(name, initials) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM users WHERE lower(name) = lower($1) OR ($2::text IS NOT NULL AND initials = $2) LIMIT 1`,
        [name, initials]);
      return rows[0] || null;
    },
    async create({ name, initials, email, role }) {
      const { rows } = await db.query(
        `INSERT INTO users (name, initials, email, role) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [name, initials, email, role]);
      return rows[0];
    },
    async update(id, changes) {
      const keys = Object.keys(changes);
      const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
      const { rows } = await db.query(
        `UPDATE users SET ${sets} WHERE id = $1 RETURNING ${COLUMNS}`, [id, ...keys.map((k) => changes[k])]);
      return rows[0] || null;
    },
  };
}

module.exports = { createUserRepository };
