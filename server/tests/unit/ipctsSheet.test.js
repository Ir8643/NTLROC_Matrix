const { parseIpctsRows, parseCallTimestamp } = require('../../src/import/ipctsSheet');

const H = {
  num: 'Test Call #', owner: 'Owner (Team Member Making the Test Call)', reviewer: 'Reviewer (Team Member Reviewing the Recording)',
  name: 'Test Call Name (DO NOT TYPE IN THIS COLUMN)', when: 'Test Call Date & Time (REPLACE THE DDHHMM)',
  clip: 'Test Clip Name (DO NOT TYPE IN THIS Column)', service: 'Provider Service for Test Call Name', provider: 'Provider',
  platform: 'Platform', config: 'Configuration', ca: 'CA ID#', status: 'Call status \n(good/bad)',
  issue: 'If Call Status is Bad, explain the issue', switchCa: 'Switch to CA?\n(yes/no)', notes: 'Notes',
};

function row(v) {
  return {
    [H.num]: v.num, [H.owner]: v.owner, [H.reviewer]: v.reviewer ?? '', [H.name]: '', [H.when]: v.when ?? '',
    [H.clip]: v.clip ?? '143ASLInterpret', [H.service]: v.service ?? 'captioncall_wireline', [H.provider]: v.provider ?? 'CaptionCall',
    [H.platform]: v.platform ?? 'Wireline', [H.config]: v.config ?? 'Wired Ethernet and PSTN', [H.ca]: v.ca ?? 'N/A',
    [H.status]: v.status ?? 'Good', [H.issue]: v.issue ?? '', [H.switchCa]: v.switchCa ?? '', [H.notes]: v.notes ?? '',
  };
}

describe('parseCallTimestamp', () => {
  test('reads YYYYMMDDhhmmss and the shorter YYYYMMDDhhmm form', () => {
    expect(parseCallTimestamp('20261211085700')).toBe('2026-12-11T08:57:00');
    expect(parseCallTimestamp('202612111200')).toBe('2026-12-11T12:00:00');
  });
  test('returns null for anything else', () => {
    expect(parseCallTimestamp('DDHHMM')).toBeNull();
    expect(parseCallTimestamp('')).toBeNull();
  });
});

describe('parseIpctsRows', () => {
  test('maps a sheet row to a test call', () => {
    const { calls, errors } = parseIpctsRows([
      row({ num: '143004', owner: 'Alexis', reviewer: 'Tony', when: '20261211085600', service: 'clearcaptions_wireline',
        provider: 'ClearCaptions Odin AI', ca: '11078 - 3469', notes: 'CA 3469 show 1:33' }),
    ]);
    expect(errors).toEqual([]);
    expect(calls).toEqual([{
      testCallNumber: 143004,
      owners: ['Alexis'],
      reviewer: 'Tony',
      calledAt: '2026-12-11T08:56:00',
      clipName: '143ASLInterpret',
      service: { key: 'clearcaptions_wireline', provider: 'ClearCaptions Odin AI', platform: 'Wireline', configuration: 'Wired Ethernet and PSTN' },
      caId: '11078 - 3469',
      callStatus: 'good',
      issue: null,
      switchToCa: null,
      notes: 'CA 3469 show 1:33',
    }]);
  });

  test('splits shared owners, reads bad status and yes/no', () => {
    const { calls } = parseIpctsRows([
      row({ num: '143034', owner: 'Alexis/Adam', status: 'Bad', issue: 'Wrong application', switchCa: 'yes', ca: 'N/A' }),
    ]);
    expect(calls[0].owners).toEqual(['Alexis', 'Adam']);
    expect(calls[0].callStatus).toBe('bad');
    expect(calls[0].issue).toBe('Wrong application');
    expect(calls[0].switchToCa).toBe(true);
    expect(calls[0].caId).toBeNull();
  });

  test('skips rows without a test call number and reports unknown status', () => {
    const { calls, errors } = parseIpctsRows([
      row({ num: '', owner: '' }),
      row({ num: '143050', owner: 'Tony', status: 'maybe' }),
    ]);
    expect(calls).toEqual([]);
    expect(errors).toEqual([{ row: 3, message: expect.stringMatching(/call status/i) }]);
  });
});
