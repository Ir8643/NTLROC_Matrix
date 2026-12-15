const fs = require('fs');
const os = require('os');
const path = require('path');
const ExcelJS = require('exceljs');
const { freshDatabase } = require('../helpers/db');
const { businessFor } = require('../helpers/business');
const { importVrsFile, importIpctsFile } = require('../../src/import');

let pool;
let dir;
beforeAll(async () => {
  pool = await freshDatabase();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
});
afterAll(async () => {
  await pool.end();
  fs.rmSync(dir, { recursive: true, force: true });
});

const vrsHeader = ['Organization', 'Source Sheet', 'Source Cell', 'Caller Scenario', 'Callee Scenario', 'Tester', 'Test Date',
  'Final Disposition', 'Test Call Results', 'Pass Calls', 'Fail Calls', 'Test Calls Made', 'Notes/Observations', 'Org. Sort'];

test('imports the P2P and VM sheets of a long-form workbook and ignores the rest', async () => {
  const wb = new ExcelJS.Workbook();
  for (const name of ['P2P RIT', 'VM RIT']) {
    const ws = wb.addWorksheet(name);
    ws.addRow(vrsHeader);
    ws.addRow(['RIT', 'S', 'Q4', 'Convo (Convo Call/ iOS / None)', 'Purple (OneVP / None / None)', 'TE', '10/15/2026', 'P', 'PP', 2, 0, 2, '', 1]);
    ws.addRow(['RIT', 'S', 'Q5', 'bad label', 'Purple (OneVP / None / None)', 'TE', '10/15/2026', 'P', 'P', 1, 0, 1, '', 2]);
  }
  wb.addWorksheet('Count').addRow(['Total', 726]);
  const file = path.join(dir, 'long.xlsx');
  await wb.xlsx.writeFile(file);

  const report = await importVrsFile(businessFor(pool).imports, { file, cycleName: 'SeptDec2026' });
  expect(report.sheets).toEqual([
    { sheet: 'P2P RIT', kind: 'P2P', rows: 1, errors: [{ row: 3, message: expect.stringMatching(/bad label/) }] },
    { sheet: 'VM RIT', kind: 'VM', rows: 1, errors: [{ row: 3, message: expect.stringMatching(/bad label/) }] },
  ]);
  expect(report.summary).toMatchObject({ scenarios: 2, results: 2 });
});

test('a single-sheet .csv export needs the kind to be given', async () => {
  const file = path.join(dir, 'export.csv');
  fs.writeFileSync(file, `${vrsHeader.join(',')}\nRIT,S,Q4,Tive (None / iOS / None),Purple (OneVP / None / None),IR,10/16/2026,P,P,1,0,1,,1\n`);
  await expect(importVrsFile(businessFor(pool).imports, { file, cycleName: 'SeptDec2026' })).rejects.toThrow(/--kind/);
  const report = await importVrsFile(businessFor(pool).imports, { file, cycleName: 'SeptDec2026', kind: 'VM' });
  expect(report.summary).toMatchObject({ scenarios: 1, results: 1 });
});

test('imports every IP CTS clip sheet in a workbook', async () => {
  const wb = new ExcelJS.Workbook();
  const header = ['Test Call #', 'Owner (Team Member Making the Test Call)', 'Reviewer (Team Member Reviewing the Recording)',
    'Test Call Date & Time (REPLACE THE DDHHMM)', 'Test Clip Name (DO NOT TYPE IN THIS Column)', 'Provider Service for Test Call Name',
    'Provider', 'Platform', 'Configuration', 'CA ID#', 'Call status \n(good/bad)'];
  const a = wb.addWorksheet('143 ASL Interpret');
  a.addRow(header);
  a.addRow([143000, 'Alexis', 'Tony', '20261211085700', '143ASLInterpret', 'nagish_iOS', 'Nagish ASR', 'iOS', 'Wi-Fi over Broadband', 'N/A', 'Good']);
  const b = wb.addWorksheet('144 Weather');
  b.addRow(header);
  b.addRow([144000, 'Carly', 'Tony', '20261211095700', '144Weather', 'nagish_iOS', 'Nagish ASR', 'iOS', 'Wi-Fi over Broadband', 'N/A', 'Bad']);
  wb.addWorksheet('Notes').addRow(['just notes']);
  const file = path.join(dir, 'ipcts.xlsx');
  await wb.xlsx.writeFile(file);

  const report = await importIpctsFile(businessFor(pool).imports, { file, cycleName: 'Dec 2026' });
  expect(report.sheets.map((s) => [s.sheet, s.rows])).toEqual([['143 ASL Interpret', 1], ['144 Weather', 1]]);
  expect(report.summary).toMatchObject({ calls: 2, services: 1 });
});
