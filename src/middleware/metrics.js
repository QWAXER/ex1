const { httpRequestsTotal, httpRequestDuration } = require('../metrics');

function normalizePath(path) {
  return path
    .replace(/\/[0-9a-fA-F]{24}(?=\/|$)/g, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
}

async function metricsMiddleware(ctx, next) {
  const startedAt = process.hrtime.bigint();

  try {
    await next();
  } finally {
    const labels = {
      method: ctx.method,
      path: normalizePath(ctx.path),
      status: String(ctx.status),
    };

    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(
      labels,
      Number(process.hrtime.bigint() - startedAt) / 1e9
    );
  }
}

module.exports = metricsMiddleware;
module.exports.normalizePath = normalizePath;
