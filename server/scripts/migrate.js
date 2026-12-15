#!/usr/bin/env node
const { createPool } = require('../src/dal/db');
const { migrate } = require('../src/dal/migrate');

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
