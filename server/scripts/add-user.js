#!/usr/bin/env node
// Adds a person, or promotes an existing one, from the command line. Use it to create
// the first admin:  npm run add-user -- "Enzo R" --initials IR --admin
const { parseArgs } = require('util');
const { createPool } = require('../src/dal/db');
const { createDataAccess } = require('../src/dal');
const { createBusiness } = require('../src/business');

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
    const { created, user } = await createBusiness(createDataAccess({ pool })).users.ensure({
      name, initials: values.initials, admin: values.admin,
    });
    console.log(`${created ? 'Added' : 'Updated'} ${user.name} (${user.role}).`);
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
