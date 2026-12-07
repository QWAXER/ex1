const state = {
  startedAt: Date.now(),
  requests: 0,
  errors: 0,
  totalDuration: 0,
  cacheHits: 0,
  cacheMisses: 0,
  changeEvents: 0,
  wsClients: 0,
  transactions: 0,
  committed: 0,
  aborted: 0,
};

function snapshot() {
  const totalCache = state.cacheHits + state.cacheMisses;

  return {
    uptimeSeconds: Math.round((Date.now() - state.startedAt) / 1000),
    requests: state.requests,
    errors: state.errors,
    averageResponseTime:
      state.requests > 0 ? Number((state.totalDuration / state.requests).toFixed(2)) : 0,
    cacheHits: state.cacheHits,
    cacheMisses: state.cacheMisses,
    cacheHitRate: totalCache > 0 ? Number(((state.cacheHits / totalCache) * 100).toFixed(2)) : 0,
    changeEvents: state.changeEvents,
    wsClients: state.wsClients,
    transactions: state.transactions,
    committed: state.committed,
    aborted: state.aborted,
  };
}

async function middleware(ctx, next) {
  const started = process.hrtime.bigint();
  state.requests += 1;

  try {
    await next();
    if (ctx.status >= 400) {
      state.errors += 1;
    }
  } catch (error) {
    state.errors += 1;
    throw error;
  } finally {
    state.totalDuration += Number(process.hrtime.bigint() - started) / 1e6;
  }
}

module.exports = { state, snapshot, middleware };
