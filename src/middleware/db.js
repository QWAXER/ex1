const { getDb } = require('../db');

async function dbMiddleware(ctx, next) {
  ctx.db = getDb();
  await next();
}

module.exports = dbMiddleware;
