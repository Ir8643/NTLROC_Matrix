const { parseEndpointLabel, formatEndpointLabel } = require('../../src/business/domain/endpointLabel');

describe('parseEndpointLabel', () => {
  test('splits provider, product, OS and browser', () => {
    expect(parseEndpointLabel('Purple (CloudVP / Windows / Chrome)')).toEqual({
      provider: 'Purple', product: 'CloudVP', os: 'Windows', browser: 'Chrome',
    });
  });

  test('treats "None" as null', () => {
    expect(parseEndpointLabel('Purple (OneVP / None / None)')).toEqual({
      provider: 'Purple', product: 'OneVP', os: null, browser: null,
    });
    expect(parseEndpointLabel('Tive (None / iOS / None)')).toEqual({
      provider: 'Tive', product: null, os: 'iOS', browser: null,
    });
  });

  test('tolerates the inconsistent spacing used in the sheets', () => {
    const a = parseEndpointLabel('Convo (Convo Call/ iOS / None)');
    const b = parseEndpointLabel('Convo (Convo  Call / iOS /None )');
    expect(a).toEqual({ provider: 'Convo', product: 'Convo Call', os: 'iOS', browser: null });
    expect(b).toEqual(a);
    expect(parseEndpointLabel('Sorenson (myMMXdb/ iOS / None)').product).toBe('myMMXdb');
  });

  test('rejects labels that are not in the expected shape', () => {
    expect(() => parseEndpointLabel('Purple')).toThrow(/endpoint label/i);
    expect(() => parseEndpointLabel('Purple (CloudVP / Windows)')).toThrow(/endpoint label/i);
    expect(() => parseEndpointLabel('')).toThrow(/endpoint label/i);
  });
});

describe('formatEndpointLabel', () => {
  test('produces one canonical label so duplicates collapse', () => {
    const parsed = parseEndpointLabel('Convo (Convo Call/ iOS / None)');
    expect(formatEndpointLabel(parsed)).toBe('Convo (Convo Call / iOS / None)');
  });
});
