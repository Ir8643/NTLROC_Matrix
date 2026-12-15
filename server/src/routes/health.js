const express = require('express');

function healthRouter({ pool, redis }) {
  const router = express.Router();
  router.get('/', async (req, res) => {
    const check = async (fn) => { try { await fn(); return 'ok'; } catch { return 'down'; } };
    const database = await check(() => pool.query('SELECT 1'));
    const cache = await check(() => redis.ping());
    const ok = database === 'ok' && cache === 'ok';
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', database, redis: cache });
  });
  return router;
}

module.exports = { healthRouter };
