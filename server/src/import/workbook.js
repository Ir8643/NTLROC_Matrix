const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { parse } = require('csv-parse/sync');

// Cell values become plain strings; dates become M/D/YYYY to match what the sheets show.
function cellText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return `${value.getUTCMonth() + 1}/${value.getUTCDate()}/${value.getUTCFullYear()}`;
  }
  if (typeof value === 'object') {
    if ('result' in value) return cellText(value.result);
    if ('richText' in value) return value.richText.map((t) => t.text).join('');
    if ('text' in value) return String(value.text);
  }
  return String(value);
}

function sheetRows(worksheet) {
  const rows = [];
  let headers = null;
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = [];
    for (let c = 1; c <= row.cellCount; c += 1) values[c - 1] = cellText(row.getCell(c).value).trim();
    if (!headers) {
      headers = values;
      return;
    }
    if (values.every((v) => v === '')) return;
    const record = {};
    headers.forEach((h, i) => { if (h && !(h in record)) record[h] = values[i] ?? ''; });
    rows.push(record);
  });
  return rows;
}

// The long-form VRS table repeats some headers (a second Tester/Test Date block);
// the first column with a given header wins.
// Returns { sheetName: [ { header: value } ] } for an .xlsx workbook or a .csv export.
async function readWorkbook(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.csv') {
    const [headers = [], ...body] = parse(fs.readFileSync(file), { skip_empty_lines: true, bom: true, relax_column_count: true });
    const rows = body.map((values) => {
      const record = {};
      headers.forEach((h, i) => { if (h && !(h in record)) record[h] = (values[i] ?? '').trim(); });
      return record;
    });
    return { [path.basename(file, ext)]: rows };
  }
  if (ext !== '.xlsx') throw new Error(`Only .xlsx and .csv files can be imported, got ${ext || 'no extension'}`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheets = {};
  wb.eachSheet((ws) => { sheets[ws.name] = sheetRows(ws); });
  return sheets;
}

module.exports = { readWorkbook };
