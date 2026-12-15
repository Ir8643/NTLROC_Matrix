const express = require('express');
const { asyncHandler } = require('../middleware/errors');
const { requireUser } = require('../middleware/session');

function activityRouter({ business: { activity } }) {
  const router = express.Router();
  router.use(requireUser);
  router.get('/', asyncHandler(async (req, res) => res.json(await activity.board())));
  router.post('/', asyncHandler(async (req, res) => { await activity.start(req.user, req.body); res.status(204).end(); }));
  router.delete('/', asyncHandler(async (req, res) => { await activity.stop(req.user); res.status(204).end(); }));

  // Server-sent events: the board reloads whenever a message arrives.
  router.get('/stream', asyncHandler(async (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const unsubscribe = await activity.subscribe((message) => res.write(`event: activity\ndata: ${JSON.stringify(message)}\n\n`));
    res.write('event: ready\ndata: {}\n\n');
    const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }));
  return router;
}

module.exports = { activityRouter };
