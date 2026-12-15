const { notFound, validation } = require('../common/errors');
const { parseCallResults } = require('./domain/callResults');
const { onlyKeys, optionalText, isoDate, oneOf } = require('./validate');

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Scope, assignment and test results for VRS scenarios.
// onResult runs after a result is saved (the activity manager uses it).
function createScenarioManager(dal, { onResult = async () => {} } = {}) {
  async function requireScenario(id) {
    const s = await dal.scenarios.findById(id);
    if (!s) throw notFound('Scenario not found');
    return s;
  }

  return {
    // Admins change scope and assign anyone; testers may only claim or release for themselves.
    async update(actor, id, body) {
      onlyKeys(body, ['inScope', 'assignedTo']);
      await requireScenario(id);
      const changes = {};
      if ('inScope' in body) {
        if (actor.role !== 'admin') throw validation('Only admins can change scope');
        if (typeof body.inScope !== 'boolean') throw validation('inScope must be true or false');
        changes.inScope = body.inScope;
      }
      if ('assignedTo' in body) {
        const target = body.assignedTo;
        if (target !== null && !Number.isInteger(target)) throw validation('assignedTo must be a person id or null');
        if (actor.role !== 'admin' && target !== null && target !== actor.id) {
          throw validation('You can only assign scenarios to yourself');
        }
        if (target !== null) {
          const person = await dal.users.findById(target);
          if (!person || !person.active) throw validation('That person does not exist or is inactive');
        }
        changes.assignedTo = target;
      }
      if (!Object.keys(changes).length) throw validation('Nothing to change');
      await dal.transaction(actor.id, (tx) => tx.scenarios.update(id, changes));
      return { id, ...changes };
    },

    // Records an attempt by the signed-in tester. The final disposition defaults to the last call.
    async addResult(actor, id, body) {
      onlyKeys(body, ['callResults', 'finalDisposition', 'notes', 'testDate']);
      const scenario = await requireScenario(id);
      if (!scenario.inScope) throw validation('This scenario is out of scope');
      let calls;
      try {
        calls = parseCallResults(body.callResults);
      } catch (err) {
        throw validation(err.message);
      }
      if (!calls) throw validation('Enter at least one call result, e.g. P or FPP');
      const finalDisposition = body.finalDisposition === undefined
        ? calls.results.slice(-1)
        : oneOf(body.finalDisposition, 'finalDisposition', ['P', 'F']);
      const result = await dal.transaction(actor.id, (tx) => tx.scenarios.addResult({
        scenarioId: id,
        testerId: actor.id,
        testDate: isoDate(body.testDate, 'testDate') || today(),
        callResults: calls.results,
        finalDisposition,
        notes: optionalText(body.notes, 'notes', { max: 2000 }),
      }));
      await onResult({ actor, scenarioId: id, cycleId: scenario.cycleId, result });
      return result;
    },

    async results(id) {
      await requireScenario(id);
      return dal.scenarios.results(id);
    },
  };
}

module.exports = { createScenarioManager };
