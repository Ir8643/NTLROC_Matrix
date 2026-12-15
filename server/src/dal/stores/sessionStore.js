const crypto = require('crypto');

const TTL_SECONDS = 60 * 60 * 12; // a working day

// Sessions live in Redis as session:<id> -> user id.
function createSessionStore(redis) {
  return {
    TTL_SECONDS,
    async create(userId) {
      const id = crypto.randomBytes(24).toString('base64url');
      await redis.set(`session:${id}`, String(userId), { EX: TTL_SECONDS });
      return id;
    },
    // Returns the user id for a session and extends it, or null.
    async touch(id) {
      const userId = await redis.get(`session:${id}`);
      if (!userId) return null;
      await redis.expire(`session:${id}`, TTL_SECONDS);
      return Number(userId);
    },
    async remove(id) {
      await redis.del(`session:${id}`);
    },
  };
}

module.exports = { createSessionStore };
