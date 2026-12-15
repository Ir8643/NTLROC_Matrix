#!/usr/bin/env node
// Adds a person, or promotes an existing one, from the command line. Use it to create
// the first admin:  npm run add-user -- "Enzo R" --initials IR --admin
const { parseArgs } = require('util');
const { createPool } = require('../src/db/pool');

(async () => {
  const { positionals: [name], values } = parseArgs({
    allowPositionals: true,
    options: { initials: { type: 'string' }, admin: { type: 'boolean', default: false } },
  });
  if (!name) {
    console.error('Usage: npm run add-user -- "Full Name" [--initials AB] [--admin]');
    process.exit(2);
  }
  const pool = createPool();
  try {
    const initials = values.initials ? values.initials.toUpperCase() : null;
    const role = values.admin ? 'admin' : 'tester';
    const existing = await pool.query(
      'SELECT id FROM users WHERE lower(name) = lower($1) OR ($2::text IS NOT NULL AND initials = $2)', [name, initials]);
    if (existing.rows.length) {
      await pool.query('UPDATE users SET name = $2, initials = coalesce($3, initials), role = $4, active = true WHERE id = $1',
        [existing.rows[0].id, name, initials, role]);
      console.log(`Updated ${name} (${role}).`);
    } else {
      await pool.query('INSERT INTO users (name, initials, role) VALUES ($1, $2, $3)', [name, initials, role]);
      console.log(`Added ${name} (${role}).`);
    }
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
