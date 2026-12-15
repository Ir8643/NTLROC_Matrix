// "Test Call Results" holds one character per call made: P for pass, F for fail.
function parseCallResults(raw) {
  if (raw === null || raw === undefined) return null;
  const results = String(raw).toUpperCase().replace(/[\s,]/g, '');
  if (results === '') return null;
  if (!/^[PF]+$/.test(results)) {
    throw new Error(`Test call results may only contain P and F, got "${raw}"`);
  }
  const passCalls = results.split('').filter((c) => c === 'P').length;
  return { results, passCalls, failCalls: results.length - passCalls, totalCalls: results.length };
}

module.exports = { parseCallResults };
