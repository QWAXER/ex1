const config = require('../config');
const { metrics } = require('../config/db');
const cache = require('../middleware/cache');

module.exports = {
  cacheStats(ctx) {
    const total = metrics.cacheHits + metrics.cacheMisses;
    ctx.body = {
      size: cache.store.size,
      hits: metrics.cacheHits,
      misses: metrics.cacheMisses,
      hitRate: total === 0 ? 0 : Number((metrics.cacheHits / total).toFixed(2)),
      ttl: config.cacheTtlMs / 1000,
    };
  },

  metrics(ctx) {
    const total = metrics.cacheHits + metrics.cacheMisses;
    ctx.body = {
      queries: metrics.queries,
      avgTime: metrics.queries === 0 ? 0 : Number((metrics.totalTime / metrics.queries).toFixed(2)),
      errors: metrics.errors,
      cacheHitRate: total === 0 ? 0 : Number((metrics.cacheHits / total).toFixed(2)),
    };
  },
};
