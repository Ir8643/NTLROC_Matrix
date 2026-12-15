const { Pool, types } = require('pg');

// Keep DATE columns as 'YYYY-MM-DD' strings instead of shifting them into a time zone.
types.setTypeParser(1082, (value) => value);

function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  return new Pool({ connectionString });
}

// Runs fn inside a transaction. When actorId is given, the audit trigger records it.
async function withTransaction(pool, actorId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (actorId) await client.query("SELECT set_config('app.user_id', $1, true)", [String(actorId)]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { createPool, withTransaction };
