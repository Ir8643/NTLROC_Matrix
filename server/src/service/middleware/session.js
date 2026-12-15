const { unauthenticated } = require('../../common/errors');

const COOKIE = 'sid';

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// HTTP side of sessions: the cookie. Who the session belongs to is up to the business layer.
function sessionMiddleware(sessions) {
  return {
    async load(req, res, next) {
      try {
        const sid = readCookie(req, COOKIE);
        const user = await sessions.resolve(sid);
        if (user) {
          req.sessionId = sid;
          req.user = user;
        }
        next();
      } catch (err) {
        next(err);
      }
    },
    setCookie(res, sessionId) {
      res.setHeader('Set-Cookie', `${COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessions.ttlSeconds()}`);
    },
    clearCookie(res) {
      res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    },
  };
}

function requireUser(req, res, next) {
  return next(req.user ? undefined : unauthenticated());
}

module.exports = { sessionMiddleware, requireUser };
