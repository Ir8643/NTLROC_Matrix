const { text, textOrNull, getter } = require('./cells');

const COLUMNS = {
  number: 'Test Call #',
  owner: 'Owner (Team Member Making the Test Call)',
  reviewer: 'Reviewer (Team Member Reviewing the Recording)',
  when: 'Test Call Date & Time (REPLACE THE DDHHMM)',
  clip: 'Test Clip Name (DO NOT TYPE IN THIS Column)',
  service: 'Provider Service for Test Call Name',
  provider: 'Provider',
  platform: 'Platform',
  configuration: 'Configuration',
  caId: 'CA ID#',
  status: 'Call status (good/bad)',
  issue: 'If Call Status is Bad, explain the issue',
  switchToCa: 'Switch to CA? (yes/no)',
  notes: 'Notes',
};

// "20261211085700" or "202612111200" -> "2026-12-11T08:57:00" (local time, no zone).
function parseCallTimestamp(value) {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?$/.exec(text(value));
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  return `${y}-${mo}-${d}T${h}:${mi}:${s || '00'}`;
}

function yesNo(value) {
  const t = text(value).toLowerCase();
  if (t === 'yes' || t === 'y') return true;
  if (t === 'no' || t === 'n') return false;
  return null;
}

// Parses rows from an IP CTS clip sheet (e.g. "143 ASL Interpret").
function parseIpctsRows(rows) {
  const calls = [];
  const errors = [];

  rows.forEach((raw, index) => {
    const rowNumber = index + 2;
    const get = getter(raw);
    const number = Number.parseInt(text(get(COLUMNS.number)), 10);
    if (Number.isNaN(number)) return;

    const status = text(get(COLUMNS.status)).toLowerCase();
    if (status && !['good', 'bad'].includes(status)) {
      errors.push({ row: rowNumber, message: `Call status must be good or bad, got "${get(COLUMNS.status)}"` });
      return;
    }

    const caId = textOrNull(get(COLUMNS.caId));
    calls.push({
      testCallNumber: number,
      owners: text(get(COLUMNS.owner)).split('/').map((o) => o.trim()).filter(Boolean),
      reviewer: textOrNull(get(COLUMNS.reviewer)),
      calledAt: parseCallTimestamp(get(COLUMNS.when)),
      clipName: textOrNull(get(COLUMNS.clip)),
      service: {
        key: textOrNull(get(COLUMNS.service)),
        provider: textOrNull(get(COLUMNS.provider)),
        platform: textOrNull(get(COLUMNS.platform)),
        configuration: textOrNull(get(COLUMNS.configuration)),
      },
      caId: caId && caId.toUpperCase() === 'N/A' ? null : caId,
      callStatus: status || null,
      issue: textOrNull(get(COLUMNS.issue)),
      switchToCa: yesNo(get(COLUMNS.switchToCa)),
      notes: textOrNull(get(COLUMNS.notes)),
    });
  });

  return { calls, errors };
}

module.exports = { parseIpctsRows, parseCallTimestamp };
