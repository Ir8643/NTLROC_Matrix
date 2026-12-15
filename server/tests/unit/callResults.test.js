const { parseCallResults } = require('../../src/business/domain/callResults');

describe('parseCallResults', () => {
  test('counts passes and failures from a P/F string', () => {
    expect(parseCallResults('FPP')).toEqual({ results: 'FPP', passCalls: 2, failCalls: 1, totalCalls: 3 });
  });

  test('normalises case and strips spaces and commas', () => {
    expect(parseCallResults(' p, f p ')).toEqual({ results: 'PFP', passCalls: 2, failCalls: 1, totalCalls: 3 });
  });

  test('returns null for an empty cell (not tested yet)', () => {
    expect(parseCallResults('')).toBeNull();
    expect(parseCallResults(null)).toBeNull();
    expect(parseCallResults(undefined)).toBeNull();
  });

  test('rejects anything other than P and F', () => {
    expect(() => parseCallResults('PXF')).toThrow(/P and F/);
  });
});
