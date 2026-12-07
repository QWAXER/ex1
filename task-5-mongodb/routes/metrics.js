const Router = require('@koa/router');
const metrics = require('../middleware/metrics');
const cache = require('../middleware/cache');
const { dbName } = require('../config/db');

const router = new Router();

router.get('/api/metrics', (ctx) => {
  const memory = process.memoryUsage();

  ctx.body = {
    ...metrics.snapshot(),
    database: dbName,
    cache: { size: cache.size(), ttlMs: cache.TTL },
    memory: {
      rssMb: Number((memory.rss / 1024 / 1024).toFixed(1)),
      heapUsedMb: Number((memory.heapUsed / 1024 / 1024).toFixed(1)),
    },
  };
});

module.exports = router;
