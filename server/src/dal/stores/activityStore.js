const KEY = 'activity:current';
const CHANNEL = 'activity';

// Each person's "testing now" scenario lives in a Redis hash; changes are published on a
// Redis channel so every open board can update.
function createActivityStore(redis) {
  return {
    async set(userId, entry) {
      await redis.hSet(KEY, String(userId), JSON.stringify(entry));
    },
    async get(userId) {
      const raw = await redis.hGet(KEY, String(userId));
      return raw ? JSON.parse(raw) : null;
    },
    async remove(userId) {
      return (await redis.hDel(KEY, String(userId))) > 0;
    },
    async all() {
      return Object.entries(await redis.hGetAll(KEY)).map(([userId, raw]) => ({ userId: Number(userId), ...JSON.parse(raw) }));
    },
    async publish(message) {
      await redis.publish(CHANNEL, JSON.stringify(message));
    },
    // Calls listener(message) for every change until the returned function is called.
    async subscribe(listener) {
      const subscriber = redis.duplicate();
      await subscriber.connect();
      await subscriber.subscribe(CHANNEL, (raw) => listener(JSON.parse(raw)));
      return () => subscriber.quit().catch(() => {});
    },
  };
}

module.exports = { createActivityStore };
