const COLUMNS = `e.id, p.name AS provider, e.product, e.os, e.browser, e.label, e.active`;

function createEndpointRepository(db) {
  return {
    async list() {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM endpoints e JOIN providers p ON p.id = e.provider_id ORDER BY p.name, e.label`);
      return rows;
    },
    async findByIds(ids) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM endpoints e JOIN providers p ON p.id = e.provider_id WHERE e.id = ANY($1::int[])`, [ids]);
      return rows;
    },
    async create({ provider, product, os, browser, label }) {
      const { rows: [p] } = await db.query(
        `INSERT INTO providers (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [provider]);
      const { rows: [e] } = await db.query(
        `INSERT INTO endpoints (provider_id, product, os, browser, label) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [p.id, product, os, browser, label]);
      return (await this.findByIds([e.id]))[0];
    },
  };
}

module.exports = { createEndpointRepository };
