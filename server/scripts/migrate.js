#!/usr/bin/env node
const { createPool } = require('../src/db/pool');
const { migrate } = require('../src/db/migrate');

(async () => {
  const pool = createPool();
  try {
    await migrate(pool, { log: console.log });
    console.log('Database is up to date.');
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
