const fs = require('fs');
const path = require('path');
const http = require('http');
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const helmet = require('koa-helmet');
const cors = require('@koa/cors');
const config = require('./src/config');
const { connect, close } = require('./src/db');
const logger = require('./src/utils/logger');
const errorMiddleware = require('./src/middleware/error');
const groupMiddleware = require('./src/middleware/group');
const loggerMiddleware = require('./src/middleware/logger');
const dbMiddleware = require('./src/middleware/db');
const sanitizeMiddleware = require('./src/middleware/sanitize');
const createRateLimit = require('./src/middleware/rateLimit');
const metricsMiddleware = require('./src/middleware/metrics');
const routes = require('./src/routes');
const { metricsHandler, healthHandler, readyHandler } = require('./src/metrics');
const { createWebSocketServer, closeWebSocketServer } = require('./src/websocket');

const app = new Koa();

app.proxy = true;

app.use(errorMiddleware);
app.use(groupMiddleware);
app.use(loggerMiddleware);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: (ctx) => {
      const origin = ctx.get('Origin');

      if (!origin || config.corsOrigins.includes(origin)) {
        return origin || '*';
      }

      return '';
    },
    allowHeaders: ['Content-Type', 'Authorization'],
    exposeHeaders: ['X-Group', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  })
);
app.use(
  bodyParser({
    enableTypes: ['json', 'form', 'text'],
    extendTypes: { text: ['text/csv'] },
    jsonLimit: '5mb',
    formLimit: '5mb',
    textLimit: '5mb',
  })
);
app.use(sanitizeMiddleware);
app.use(createRateLimit());
app.use(metricsMiddleware);
app.use(dbMiddleware);

app.use(async (ctx, next) => {
  if (!ctx.path.startsWith('/uploads/')) {
    await next();
    return;
  }

  const base = path.resolve(process.cwd(), config.uploadDir);
  const filePath = path.resolve(base, ctx.path.replace('/uploads/', ''));

  if (!filePath.startsWith(base) || !fs.existsSync(filePath)) {
    ctx.status = 404;
    ctx.body = { error: 'Not found', status: 404 };
    return;
  }

  ctx.type = path.extname(filePath);
  ctx.body = fs.createReadStream(filePath);
});

app.use(async (ctx, next) => {
  if (ctx.path === '/health') {
    await healthHandler(ctx);
    return;
  }

  if (ctx.path === '/ready') {
    await readyHandler(ctx);
    return;
  }

  if (ctx.path === '/metrics') {
    await metricsHandler(ctx);
    return;
  }

  await next();
});

app.use(routes.routes());
app.use(routes.allowedMethods());

let server = null;

async function start() {
  await connect();
  logger.info('MongoDB подключена');

  server = http.createServer(app.callback());

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, () => {
      server.off('error', reject);
      resolve();
    });
  });

  logger.info({ port: config.port }, 'Koa-сервер запущен');
  logger.info({ group: config.groupName }, `Группа: ${config.groupName}`);
  logger.info({ url: `http://localhost:${config.port}/api-docs` }, 'Swagger UI доступен');

  if (config.env !== 'test' && process.env.WS_ENABLED !== 'false') {
    createWebSocketServer();
  }

  return server;
}

async function stop() {
  await closeWebSocketServer();

  if (server) {
    await new Promise((resolve) => server.close(() => resolve()));
    server = null;
  }

  await close();
}

if (require.main === module) {
  start().catch((error) => {
    logger.error({ err: error }, 'Не удалось запустить приложение');
    process.exit(1);
  });

  const shutdown = () => {
    stop()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { app, start, stop };
