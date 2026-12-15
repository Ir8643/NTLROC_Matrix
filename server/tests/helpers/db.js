const { createPool } = require('../../src/db/pool');
const { migrate } = require('../../src/db/migrate');

const TEST_DB = process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:5432/ntlroc_test';

// Gives each test file a freshly migrated, empty database.
async function freshDatabase() {
  const pool = createPool(TEST_DB);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool);
  return pool;
}

module.exports = { freshDatabase };
