const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function activityRouter({ activityService, redis }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await activityService.board())));
  router.post('/', asyncHandler(async (req, res) => { await activityService.start(req.user, req.body); res.status(204).end(); }));
  router.delete('/', asyncHandler(async (req, res) => { await activityService.stop(req.user); res.status(204).end(); }));

  // Server-sent events: the board reloads whenever a message arrives.
  router.get('/stream', asyncHandler(async (req, res) => {
    const subscriber = redis.duplicate();
    await subscriber.connect();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    await subscriber.subscribe(activityService.CHANNEL, (message) => res.write(`event: activity\ndata: ${message}\n\n`));
    res.write('event: ready\ndata: {}\n\n');
    const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      subscriber.quit().catch(() => {});
    });
  }));
  return router;
}

module.exports = { activityRouter };
