#!/usr/bin/env node
// Usage:
//   npm run import -- vrs   --cycle SeptDec2026 --file path/to/LongForm.xlsx
//   npm run import -- vrs   --cycle SeptDec2026 --file path/to/P2P.csv --kind P2P
//   npm run import -- ipcts --cycle "Dec 2026" --file path/to/RIT_NTID_Dec14_Complete.xlsx
const { parseArgs } = require('util');
const { createPool } = require('../src/dal/db');
const { createDataAccess } = require('../src/dal');
const { createBusiness } = require('../src/business');
const { importVrsFile, importIpctsFile } = require('../src/import');

const USAGE = 'Usage: npm run import -- <vrs|ipcts> --cycle <name> --file <path.xlsx|path.csv> [--kind P2P|VM]';

function printReport({ sheets, summary }) {
  for (const s of sheets) {
    console.log(`${s.sheet}${s.kind ? ` (${s.kind})` : ''}: ${s.rows} rows read, ${s.errors.length} skipped`);
    for (const e of s.errors) console.log(`  row ${e.row}: ${e.message}`);
  }
  console.log('Added:', JSON.stringify(summary));
}

(async () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { cycle: { type: 'string' }, file: { type: 'string' }, kind: { type: 'string' } },
  });
  const [program] = positionals;
  if (!['vrs', 'ipcts'].includes(program) || !values.cycle || !values.file) {
    console.error(USAGE);
    process.exit(2);
  }
  const pool = createPool();
  try {
    const { imports } = createBusiness(createDataAccess({ pool }));
    const options = { file: values.file, cycleName: values.cycle };
    const report = program === 'vrs'
      ? await importVrsFile(imports, { ...options, kind: values.kind ? values.kind.toUpperCase() : null })
      : await importIpctsFile(imports, options);
    printReport(report);
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
