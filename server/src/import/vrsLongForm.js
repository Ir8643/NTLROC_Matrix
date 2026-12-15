const { parseEndpointLabel } = require('../business/domain/endpointLabel');
const { parseCallResults } = require('../business/domain/callResults');
const { text, textOrNull, parseUsDate, getter } = require('./cells');

// Parses rows from the VRS long-form table ("P2P RIT" and "VM RIT" sheets).
// Each row is one caller/callee scenario; tested rows also carry a result.
function parseVrsLongFormRows(rows, { kind }) {
  const scenarios = [];
  const errors = [];

  rows.forEach((raw, index) => {
    const rowNumber = index + 2; // row 1 is the header
    const get = getter(raw);
    const callerLabel = text(get('Caller Scenario'));
    const calleeLabel = text(get('Callee Scenario'));
    if (!callerLabel && !calleeLabel) return;

    try {
      const caller = parseEndpointLabel(callerLabel);
      const callee = parseEndpointLabel(calleeLabel);
      const tester = textOrNull(get('Tester'));
      const calls = parseCallResults(get('Test Call Results'));
      const disposition = textOrNull(get('Final Disposition'));
      let result = null;

      if (tester || calls || disposition) {
        const finalDisposition = disposition && disposition.toUpperCase();
        if (finalDisposition && !['P', 'F'].includes(finalDisposition)) {
          throw new Error(`Final Disposition must be P or F, got "${disposition}"`);
        }
        result = {
          tester,
          testDate: parseUsDate(get('Test Date')),
          finalDisposition: finalDisposition || null,
          callResults: calls ? calls.results : null,
          notes: textOrNull(get('Notes/Observations')),
        };
      }

      const sort = Number.parseInt(text(get('Org. Sort')), 10);
      scenarios.push({
        kind,
        sourceSheet: textOrNull(get('Source Sheet')),
        sourceCell: textOrNull(get('Source Cell')),
        sortOrder: Number.isNaN(sort) ? null : sort,
        caller,
        callee,
        result,
      });
    } catch (err) {
      errors.push({ row: rowNumber, message: err.message });
    }
  });

  return { scenarios, errors };
}

module.exports = { parseVrsLongFormRows };
