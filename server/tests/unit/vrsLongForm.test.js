const { parseVrsLongFormRows } = require('../../src/import/vrsLongForm');

const header = ['Organization', 'Source Sheet', 'Source Cell', 'Caller Scenario', 'Callee Scenario', 'Tester',
  'Test Date', 'Final Disposition', 'Test Call Results', 'Pass Calls', 'Fail Calls', 'Test Calls Made',
  'Notes/Observations', 'Org. Sort'];

function row(values) {
  return Object.fromEntries(header.map((h, i) => [h, values[i] ?? '']));
}

describe('parseVrsLongFormRows', () => {
  test('turns a tested row into a scenario with one result', () => {
    const { scenarios, errors } = parseVrsLongFormRows([
      row(['RIT', 'SeptDec2026_RIT', 'Q4', 'Convo (Convo Call/ iOS / None)', 'Purple (OneVP / None / None)',
        'TE', '10/15/2026', 'P', 'FPP', '2', '1', '3', 'minor pixelation on first call', '1']),
    ], { kind: 'P2P' });

    expect(errors).toEqual([]);
    expect(scenarios).toEqual([{
      kind: 'P2P',
      sourceSheet: 'SeptDec2026_RIT',
      sourceCell: 'Q4',
      sortOrder: 1,
      caller: { provider: 'Convo', product: 'Convo Call', os: 'iOS', browser: null },
      callee: { provider: 'Purple', product: 'OneVP', os: null, browser: null },
      result: {
        tester: 'TE',
        testDate: '2026-10-15',
        finalDisposition: 'P',
        callResults: 'FPP',
        notes: 'minor pixelation on first call',
      },
    }]);
  });

  test('keeps untested rows as scenarios without a result', () => {
    const { scenarios } = parseVrsLongFormRows([
      row(['RIT', 'SeptDec2026_RIT', 'R4', 'Convo (Convo Call/ iOS / None)', 'Sorenson (VP2 / None / None)', '', '', '', '', '0', '0', '0', '', '2']),
    ], { kind: 'VM' });
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0].kind).toBe('VM');
    expect(scenarios[0].result).toBeNull();
  });

  test('skips blank lines and reports bad rows with their row number', () => {
    const { scenarios, errors } = parseVrsLongFormRows([
      row([]),
      row(['RIT', 'S', 'A1', 'not a label', 'Purple (OneVP / None / None)', 'TE', '10/15/2026', 'P', 'P']),
      row(['RIT', 'S', 'A2', 'Purple (OneVP / None / None)', 'Purple (OneVP / None / None)', 'TE', '10/15/2026', 'X', 'P']),
      row(['RIT', 'S', 'A3', 'Purple (OneVP / None / None)', 'Purple (OneVP / None / None)', 'TE', '10/15/2026', 'P', 'PQ']),
    ], { kind: 'P2P' });
    expect(scenarios).toEqual([]);
    expect(errors.map((e) => e.row)).toEqual([3, 4, 5]);
    expect(errors[1].message).toMatch(/Final Disposition/);
  });
});
