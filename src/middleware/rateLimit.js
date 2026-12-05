const config = require('../config');

const buckets = new Map();

function createRateLimit(options = {}) {
  const max = Number(options.max || config.rateLimit.max);
  const windowMs = Number(options.windowMs || config.rateLimit.windowMs);

  return async (ctx, next) => {
    if (!ctx.path.startsWith('/api/')) {
      await next();
      return;
    }

    const key = ctx.ip || 'unknown';
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(max - bucket.count, 0);
    const retryAfter = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);

    ctx.set('X-RateLimit-Limit', String(max));
    ctx.set('X-RateLimit-Remaining', String(remaining));
    ctx.set('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      ctx.set('Retry-After', String(retryAfter));
      ctx.status = 429;
      ctx.body = { error: 'Too many requests', status: 429 };
      return;
    }

    await next();
  };
}

function resetRateLimit() {
  buckets.clear();
}

module.exports = createRateLimit;
module.exports.reset = resetRateLimit;
