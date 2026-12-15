const { formatEndpointLabel } = require('./domain/endpointLabel');

// Short all-caps values such as "TE" are treated as initials.
const initialsFor = (value) => (/^[A-Z]{1,4}$/.test(value) ? value : null);

// Loads rows parsed from the spreadsheets. Safe to run again on a newer export:
// existing scenarios and identical results are skipped, and changed IP CTS calls are updated.
function createImportManager(dal) {
  async function person(tx, value, created) {
    const user = await tx.imports.findOrCreateUser(value, initialsFor(value));
    if (user.created) created.add(value);
    return user.id;
  }

  return {
    async vrsCycle({ cycleName, scenarios, actorId = null }) {
      return dal.transaction(actorId, async (tx) => {
        const counter = { endpoints: 0, scenarios: 0, results: 0 };
        const newUsers = new Set();
        const endpointIds = new Map();
        const endpoint = async (e) => {
          const label = formatEndpointLabel(e);
          if (!endpointIds.has(label)) {
            const found = await tx.imports.findOrCreateEndpoint({ ...e, label });
            if (found.created) counter.endpoints += 1;
            endpointIds.set(label, found.id);
          }
          return endpointIds.get(label);
        };
        const cycleId = await tx.imports.findOrCreateCycle('VRS', cycleName);

        for (const s of scenarios) {
          const scenario = await tx.imports.findOrCreateScenario({
            cycleId, kind: s.kind, callerId: await endpoint(s.caller), calleeId: await endpoint(s.callee),
            sortOrder: s.sortOrder, sourceSheet: s.sourceSheet, sourceCell: s.sourceCell,
          });
          if (scenario.created) counter.scenarios += 1;
          if (!s.result) continue;
          const r = s.result;
          const added = await tx.imports.addResultIfNew({
            scenarioId: scenario.id,
            testerId: r.tester ? await person(tx, r.tester, newUsers) : null,
            testDate: r.testDate, callResults: r.callResults, finalDisposition: r.finalDisposition, notes: r.notes,
          });
          if (added) counter.results += 1;
        }
        return { cycleId, ...counter, newUsers: [...newUsers].sort() };
      });
    },

    async ipctsCalls({ cycleName, calls, actorId = null }) {
      return dal.transaction(actorId, async (tx) => {
        const counter = { calls: 0, updated: 0, services: 0 };
        const newUsers = new Set();
        const cycleId = await tx.imports.findOrCreateCycle('IPCTS', cycleName);

        for (const c of calls) {
          let serviceId = null;
          if (c.service.key) {
            const service = await tx.imports.findOrCreateService(c.service);
            if (service.created) counter.services += 1;
            serviceId = service.id;
          }
          const call = await tx.imports.upsertIpctsCall({
            ...c, cycleId, serviceId, reviewerId: c.reviewer ? await person(tx, c.reviewer, newUsers) : null,
          });
          if (call.created) counter.calls += 1;
          if (call.updated) counter.updated += 1;
          for (const owner of c.owners) await tx.imports.addOwner(call.id, await person(tx, owner, newUsers));
        }
        return { cycleId, ...counter, newUsers: [...newUsers].sort() };
      });
    },
  };
}

module.exports = { createImportManager };
