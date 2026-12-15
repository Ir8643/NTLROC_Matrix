const { validation, forbidden } = require('../common/errors');

// Prototype sign-in: pick your name. Only active people can sign in, and a session for
// someone who has since been deactivated stops working straight away.
function createSessionManager(dal) {
  return {
    ttlSeconds: () => dal.sessions.TTL_SECONDS,

    async signIn(userId) {
      if (!Number.isInteger(userId)) throw validation('userId is required');
      const user = await dal.users.findById(userId);
      if (!user || !user.active) throw forbidden('That person cannot sign in');
      return { sessionId: await dal.sessions.create(user.id), user };
    },

    async resolve(sessionId) {
      if (!sessionId) return null;
      const userId = await dal.sessions.touch(sessionId);
      const user = userId ? await dal.users.findById(userId) : null;
      return user && user.active ? user : null;
    },

    async signOut(sessionId) {
      if (sessionId) await dal.sessions.remove(sessionId);
    },
  };
}

module.exports = { createSessionManager };
