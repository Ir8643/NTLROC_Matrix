const { withTransaction } = require('../db/pool');
const { createScenarioRepository } = require('../repositories/scenarioRepository');
const { createUserRepository } = require('../repositories/userRepository');
const { parseCallResults } = require('../import/callResults');
const { notFound, badRequest } = require('../middleware/errors');
const { onlyKeys, optionalText, isoDate, oneOf } = require('./validate');

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// onResult is called after a result is saved, so the live board can update.
function createScenarioService({ pool, onResult = async () => {} }) {
  const scenarios = createScenarioRepository(pool);

  async function requireScenario(id) {
    const s = await scenarios.findById(id);
    if (!s) throw notFound('Scenario not found');
    return s;
  }

  return {
    // Admins change scope and assign anyone; testers may only claim or release scenarios for themselves.
    async update(actor, id, body) {
      onlyKeys(body, ['inScope', 'assignedTo']);
      await requireScenario(id);
      const changes = {};
      if ('inScope' in body) {
        if (actor.role !== 'admin') throw badRequest('Only admins can change scope');
        if (typeof body.inScope !== 'boolean') throw badRequest('inScope must be true or false');
        changes.inScope = body.inScope;
      }
      if ('assignedTo' in body) {
        const target = body.assignedTo;
        if (target !== null && !Number.isInteger(target)) throw badRequest('assignedTo must be a person id or null');
        if (actor.role !== 'admin' && target !== null && target !== actor.id) {
          throw badRequest('You can only assign scenarios to yourself');
        }
        if (target !== null) {
          const person = await createUserRepository(pool).findById(target);
          if (!person || !person.active) throw badRequest('That person does not exist or is inactive');
        }
        changes.assignedTo = target;
      }
      if (!Object.keys(changes).length) throw badRequest('Nothing to change');
      await withTransaction(pool, actor.id, (db) => createScenarioRepository(db).update(id, changes));
      return { id, ...changes };
    },

    // Records an attempt by the signed-in tester. finalDisposition defaults to the last call.
    async addResult(actor, id, body) {
      onlyKeys(body, ['callResults', 'finalDisposition', 'notes', 'testDate']);
      const scenario = await requireScenario(id);
      if (!scenario.inScope) throw badRequest('This scenario is out of scope');
      let calls;
      try {
        calls = parseCallResults(body.callResults);
      } catch (err) {
        throw badRequest(err.message);
      }
      if (!calls) throw badRequest('Enter at least one call result, e.g. P or FPP');
      const finalDisposition = body.finalDisposition === undefined
        ? calls.results.slice(-1)
        : oneOf(body.finalDisposition, 'finalDisposition', ['P', 'F']);
      const result = await withTransaction(pool, actor.id, (db) => createScenarioRepository(db).addResult({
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
      return scenarios.results(id);
    },
  };
}

module.exports = { createScenarioService };
