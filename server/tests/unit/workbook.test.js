const fs = require('fs');
const os = require('os');
const path = require('path');
const ExcelJS = require('exceljs');
const { readWorkbook } = require('../../src/import/workbook');

let dir;
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-')); });
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

test('reads every sheet of an .xlsx file as rows keyed by header', async () => {
  const wb = new ExcelJS.Workbook();
  const p2p = wb.addWorksheet('P2P RIT');
  p2p.addRow(['Caller Scenario', 'Callee Scenario', 'Test Date', 'Pass Calls']);
  p2p.addRow(['Purple (OneVP / None / None)', 'Tive (None / iOS / None)', new Date(Date.UTC(2026, 9, 15)), { formula: '1+1', result: 2 }]);
  p2p.addRow([]);
  wb.addWorksheet('Empty');
  const file = path.join(dir, 'matrix.xlsx');
  await wb.xlsx.writeFile(file);

  const sheets = await readWorkbook(file);
  expect(Object.keys(sheets)).toEqual(['P2P RIT', 'Empty']);
  expect(sheets['P2P RIT']).toEqual([
    { 'Caller Scenario': 'Purple (OneVP / None / None)', 'Callee Scenario': 'Tive (None / iOS / None)', 'Test Date': '10/15/2026', 'Pass Calls': '2' },
  ]);
  expect(sheets.Empty).toEqual([]);
});

test('reads a .csv export as a single sheet named after the file', async () => {
  const file = path.join(dir, 'VM RIT.csv');
  fs.writeFileSync(file, 'Caller Scenario,Notes/Observations\n"Purple (OneVP / None / None)","pixelation, minor"\n');
  const sheets = await readWorkbook(file);
  expect(sheets).toEqual({ 'VM RIT': [{ 'Caller Scenario': 'Purple (OneVP / None / None)', 'Notes/Observations': 'pixelation, minor' }] });
});

test('keeps the first column when a header repeats', async () => {
  const file = path.join(dir, 'dupes.csv');
  fs.writeFileSync(file, 'Tester,Final Disposition,,Tester\nTE,P,,XX\n');
  const sheets = await readWorkbook(file);
  expect(sheets.dupes).toEqual([{ Tester: 'TE', 'Final Disposition': 'P' }]);
});
