const path = require('path');
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { connect, ensureIndexes, close, dbName } = require('./config/db');
const { startChangeStream } = require('./streams/change-stream');
const { createWebSocketServer } = require('./websocket');
const errorHandler = require('./middleware/error-handler');
const logger = require('./middleware/logger');
const metrics = require('./middleware/metrics');
const cache = require('./middleware/cache');
const studentsRouter = require('./routes/students');
const metricsRouter = require('./routes/metrics');

async function main() {
  await connect();
  console.log(`[INFO] MongoDB подключена: ${dbName}`);

  const indexes = await ensureIndexes();
  console.log(`[INFO] Индексы созданы: ${indexes.join(', ')}`);

  const app = new Koa();

  app.use(errorHandler);
  app.use(logger);
  app.use(bodyParser());
  app.use(metrics.middleware);
  app.use(cache.middleware);
  app.use(studentsRouter.routes());
  app.use(studentsRouter.allowedMethods());
  app.use(metricsRouter.routes());
  app.use(metricsRouter.allowedMethods());

  const port = Number(process.env.PORT || 3000);
  const wsPort = Number(process.env.WS_PORT || 3001);

  const ws = createWebSocketServer(wsPort);
  const stream = await startChangeStream(ws.broadcast);
  console.log('[INFO] Change Stream запущен');

  const server = app.listen(port, () => {
    console.log(`[INFO] Koa-сервер на порту ${port}`);
  });

  const shutdown = async () => {
    console.log('\n[INFO] Остановка сервера...');
    server.close();
    await stream.close();
    ws.wss.close();
    await close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(`[FATAL] ${error.stack}`);
  process.exit(1);
});
