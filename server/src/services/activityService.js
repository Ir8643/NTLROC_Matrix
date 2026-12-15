const { createActivityRepository } = require('../repositories/activityRepository');
const { createUserRepository } = require('../repositories/userRepository');
const { notFound, badRequest } = require('../middleware/errors');

const KEY = 'activity:current';
const CHANNEL = 'activity';
const STALE_MS = 4 * 60 * 60 * 1000; // forget a "testing now" marker after 4 hours

// "Who's testing what": each person's current scenario lives in a Redis hash, and every
// change is published on a Redis channel that the live board listens to.
function createActivityService({ pool, redis }) {
  const activity = createActivityRepository(pool);

  async function publish(type, actor, scenarioId = null) {
    await redis.publish(CHANNEL, JSON.stringify({ type, user: actor.name, userId: actor.id, scenarioId }));
  }

  return {
    CHANNEL,

    async start(actor, body) {
      const scenarioId = body && body.scenarioId;
      if (!Number.isInteger(scenarioId)) throw badRequest('scenarioId is required');
      const [scenario] = await activity.scenarioDetails([scenarioId]);
      if (!scenario) throw notFound('Scenario not found');
      await redis.hSet(KEY, String(actor.id), JSON.stringify({ scenarioId, startedAt: new Date().toISOString() }));
      await publish('started', actor, scenarioId);
    },

    async stop(actor) {
      const removed = await redis.hDel(KEY, String(actor.id));
      if (removed) await publish('stopped', actor);
    },

    // Called when someone records a result: they are done with that scenario.
    async resultRecorded({ actor, scenarioId }) {
      const raw = await redis.hGet(KEY, String(actor.id));
      if (raw && JSON.parse(raw).scenarioId === scenarioId) await redis.hDel(KEY, String(actor.id));
      await publish('result', actor, scenarioId);
    },

    async board() {
      const entries = Object.entries(await redis.hGetAll(KEY))
        .map(([userId, raw]) => ({ userId: Number(userId), ...JSON.parse(raw) }))
        .filter((e) => Date.now() - Date.parse(e.startedAt) < STALE_MS);
      const users = createUserRepository(pool);
      const details = new Map((await activity.scenarioDetails(entries.map((e) => e.scenarioId))).map((d) => [d.id, d]));
      const current = [];
      for (const e of entries) {
        const user = await users.findById(e.userId);
        if (!user || !user.active || !details.has(e.scenarioId)) continue;
        current.push({
          user: { id: user.id, name: user.name, initials: user.initials },
          scenario: details.get(e.scenarioId),
          startedAt: e.startedAt,
        });
      }
      current.sort((a, b) => a.user.name.localeCompare(b.user.name));
      return { current, recent: await activity.recentResults(), today: await activity.resultsToday() };
    },
  };
}

module.exports = { createActivityService };
