const config = require('../config');
const { metrics } = require('../config/db');

const store = new Map();

function cacheKey(ctx) {
  return `${ctx.method}:${ctx.url}`;
}

module.exports = async (ctx, next) => {
  if (ctx.method !== 'GET') {
    store.clear();
    await next();
    return;
  }

  if (ctx.path === '/api/cache/stats' || ctx.path === '/api/metrics') {
    await next();
    return;
  }

  const key = cacheKey(ctx);
  const entry = store.get(key);

  if (entry && entry.expires > Date.now()) {
    metrics.cacheHits += 1;
    ctx.set('X-Cache', 'HIT');
    ctx.status = entry.status;
    ctx.body = entry.body;
    return;
  }

  if (entry) {
    store.delete(key);
  }

  metrics.cacheMisses += 1;
  await next();

  if (ctx.status === 200 && ctx.body !== undefined) {
    store.set(key, {
      status: ctx.status,
      body: ctx.body,
      expires: Date.now() + config.cacheTtlMs,
    });
    ctx.set('X-Cache', 'MISS');
  }
};

module.exports.store = store;
