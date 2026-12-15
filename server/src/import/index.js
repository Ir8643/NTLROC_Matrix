const { readWorkbook } = require('./workbook');
const { parseVrsLongFormRows } = require('./vrsLongForm');
const { parseIpctsRows } = require('./ipctsSheet');

function vrsKindForSheet(name) {
  if (/\bP2P\b/i.test(name)) return 'P2P';
  if (/\bVM\b/i.test(name)) return 'VM';
  return null;
}

// Reads spreadsheet exports and hands the parsed rows to the business layer's
// import manager (business.imports), which does the saving.

// Imports a VRS long-form workbook (.xlsx with "P2P ..." and "VM ..." sheets)
// or a single-sheet .csv export, for which `kind` must be given.
async function importVrsFile(imports, { file, cycleName, kind = null, actorId = null }) {
  const workbook = await readWorkbook(file);
  const names = Object.keys(workbook);
  const sheets = [];
  const scenarios = [];

  for (const name of names) {
    const sheetKind = file.toLowerCase().endsWith('.csv') ? kind : vrsKindForSheet(name);
    if (!sheetKind) {
      if (file.toLowerCase().endsWith('.csv')) {
        throw new Error('A .csv export holds one sheet: pass --kind P2P or --kind VM');
      }
      continue;
    }
    const parsed = parseVrsLongFormRows(workbook[name], { kind: sheetKind });
    sheets.push({ sheet: name, kind: sheetKind, rows: parsed.scenarios.length, errors: parsed.errors });
    scenarios.push(...parsed.scenarios);
  }

  const summary = await imports.vrsCycle({ cycleName, scenarios, actorId });
  return { sheets, summary };
}

// Imports every sheet of an IP CTS workbook whose header has a "Test Call #" column.
async function importIpctsFile(imports, { file, cycleName, actorId = null }) {
  const workbook = await readWorkbook(file);
  const sheets = [];
  const calls = [];

  for (const [name, rows] of Object.entries(workbook)) {
    if (!rows.length || !Object.keys(rows[0]).some((h) => h.trim().toLowerCase() === 'test call #')) continue;
    const parsed = parseIpctsRows(rows);
    sheets.push({ sheet: name, rows: parsed.calls.length, errors: parsed.errors });
    calls.push(...parsed.calls);
  }

  const summary = await imports.ipctsCalls({ cycleName, calls, actorId });
  return { sheets, summary };
}

module.exports = { importVrsFile, importIpctsFile };
