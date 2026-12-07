const metrics = require('./metrics');

const TTL = Number(process.env.CACHE_TTL_MS || 60000);
const store = new Map();

function get(key) {
  const item = store.get(key);
  if (!item) {
    return null;
  }
  if (Date.now() > item.expiresAt) {
    store.delete(key);
    return null;
  }
  return item.value;
}

function set(key, value) {
  store.set(key, { value, expiresAt: Date.now() + TTL });
}

function clear() {
  store.clear();
}

function size() {
  return store.size;
}

async function middleware(ctx, next) {
  const cacheable = ctx.method === 'GET' && ctx.path.startsWith('/api/students');

  if (!cacheable) {
    await next();
    return;
  }

  const key = ctx.originalUrl;
  const cached = get(key);

  if (cached) {
    metrics.state.cacheHits += 1;
    ctx.set('X-Cache', 'HIT');
    ctx.body = cached;
    return;
  }

  await next();

  if (ctx.status === 200 && ctx.body !== undefined) {
    set(key, ctx.body);
    metrics.state.cacheMisses += 1;
    ctx.set('X-Cache', 'MISS');
  }
}

module.exports = { get, set, clear, size, middleware, TTL };
