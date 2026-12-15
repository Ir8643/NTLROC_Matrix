const crypto = require('crypto');
const { HttpError } = require('./errors');

const COOKIE = 'sid';
const TTL_SECONDS = 60 * 60 * 12; // a working day

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Sessions live in Redis as session:<id> -> user id. The user row is loaded on each
// request so a deactivated person is signed out straight away.
function createSessions({ redis, users }) {
  async function load(req, res, next) {
    try {
      const sid = readCookie(req, COOKIE);
      if (sid) {
        const userId = await redis.get(`session:${sid}`);
        const user = userId ? await users.findById(Number(userId)) : null;
        if (user && user.active) {
          req.sessionId = sid;
          req.user = user;
          await redis.expire(`session:${sid}`, TTL_SECONDS);
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  }

  async function start(res, userId) {
    const sid = crypto.randomBytes(24).toString('base64url');
    await redis.set(`session:${sid}`, String(userId), { EX: TTL_SECONDS });
    res.setHeader('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_SECONDS}`);
  }

  async function end(req, res) {
    if (req.sessionId) await redis.del(`session:${req.sessionId}`);
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  }

  return { load, start, end };
}

function requireUser(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Please sign in'));
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Please sign in'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Only admins can do that'));
  return next();
}

module.exports = { createSessions, requireUser, requireAdmin };
