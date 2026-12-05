const config = require('../config');

const headerValue = encodeURIComponent(config.groupName);

async function groupMiddleware(ctx, next) {
  ctx.set('X-Group', headerValue);
  await next();
}

module.exports = groupMiddleware;
