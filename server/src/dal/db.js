const { Pool, types } = require('pg');
const { conflict, validation } = require('../common/errors');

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
    throw translate(err);
  } finally {
    client.release();
  }
}

// Turns Postgres constraint errors into the shared error types, so callers above the
// data access layer never see driver details.
function translate(err) {
  if (err.code === '23505') return conflict('That already exists');
  if (err.code === '23514' || err.code === '22P02' || err.code === '23503') return validation('Invalid value');
  return err;
}

// A pool wrapper whose query() translates errors the same way.
function translating(pool) {
  return {
    query: (...args) => pool.query(...args).catch((err) => { throw translate(err); }),
  };
}

module.exports = { createPool, withTransaction, translating, translate };
