const { notFound, validation } = require('../common/errors');

const STALE_MS = 4 * 60 * 60 * 1000; // forget a "testing now" marker after 4 hours

// "Who's testing what": current scenario per person, today's counts and recent results.
function createActivityManager(dal) {
  const store = dal.liveActivity;
  const announce = (type, actor, scenarioId = null) => store.publish({ type, user: actor.name, userId: actor.id, scenarioId });

  return {
    async start(actor, body) {
      const scenarioId = body && body.scenarioId;
      if (!Number.isInteger(scenarioId)) throw validation('scenarioId is required');
      const [scenario] = await dal.activity.scenarioDetails([scenarioId]);
      if (!scenario) throw notFound('Scenario not found');
      await store.set(actor.id, { scenarioId, startedAt: new Date().toISOString() });
      await announce('started', actor, scenarioId);
    },

    async stop(actor) {
      if (await store.remove(actor.id)) await announce('stopped', actor);
    },

    // Recording a result means that person is done with the scenario.
    async resultRecorded({ actor, scenarioId }) {
      const current = await store.get(actor.id);
      if (current && current.scenarioId === scenarioId) await store.remove(actor.id);
      await announce('result', actor, scenarioId);
    },

    async board() {
      const entries = (await store.all()).filter((e) => Date.now() - Date.parse(e.startedAt) < STALE_MS);
      const details = new Map((await dal.activity.scenarioDetails(entries.map((e) => e.scenarioId))).map((d) => [d.id, d]));
      const current = [];
      for (const e of entries) {
        const user = await dal.users.findById(e.userId);
        if (!user || !user.active || !details.has(e.scenarioId)) continue;
        current.push({
          user: { id: user.id, name: user.name, initials: user.initials },
          scenario: details.get(e.scenarioId),
          startedAt: e.startedAt,
        });
      }
      current.sort((a, b) => a.user.name.localeCompare(b.user.name));
      return { current, recent: await dal.activity.recentResults(), today: await dal.activity.resultsToday() };
    },

    // Calls listener on every change; returns a function that stops listening.
    subscribe: (listener) => store.subscribe(listener),
  };
}

module.exports = { createActivityManager };
