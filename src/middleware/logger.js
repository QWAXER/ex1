const logger = require('../utils/logger');

async function loggerMiddleware(ctx, next) {
  const startedAt = process.hrtime.bigint();

  try {
    await next();
  } finally {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

    logger.info(
      {
        method: ctx.method,
        path: ctx.path,
        status: ctx.status,
        durationMs: Number(durationMs.toFixed(2)),
        ip: ctx.ip,
      },
      `${ctx.method} ${ctx.path} ${ctx.status}`
    );
  }
}

module.exports = loggerMiddleware;
