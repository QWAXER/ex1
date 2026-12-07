const Koa = require('koa');
const bodyParser = require('koa-bodyparser');

const config = require('./config');
const { pool } = require('./config/db');
const errorMiddleware = require('./middleware/error');
const loggerMiddleware = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const cacheMiddleware = require('./middleware/cache');
const studentsRouter = require('./routes/students');
const groupsRouter = require('./routes/groups');
const systemRouter = require('./routes/system');
const { up } = require('./migration-runner');
const { ensureSchema } = require('./schema');
const { seed } = require('./seed');

const app = new Koa();

app.use(errorMiddleware);
app.use(loggerMiddleware);
app.use(dbMiddleware);
app.use(bodyParser({ jsonLimit: config.bodyLimit }));
app.use(cacheMiddleware);

app.use(studentsRouter.routes());
app.use(studentsRouter.allowedMethods());
app.use(groupsRouter.routes());
app.use(groupsRouter.allowedMethods());
app.use(systemRouter.routes());
app.use(systemRouter.allowedMethods());

async function bootstrap() {
  console.log(`[INFO] Пул PostgreSQL создан (лимит: ${config.db.max})`);

  const applied = await up();
  await ensureSchema(pool);
  const seeded = await seed(pool);

  console.log(`[INFO] Миграции применены: ${applied}`);
  if (seeded.students > 0) {
    console.log(`[INFO] Добавлено студентов: ${seeded.students}`);
  }

  const groups = await pool.query('SELECT name FROM groups ORDER BY name');
  groups.rows.forEach((row) => {
    console.log(`[INFO] Группа: ${row.name}`);
  });

  app.listen(config.port, () => {
    console.log(`[INFO] Koa-сервер запущен на порту ${config.port}`);
  });
}

process.on('SIGINT', async () => {
  await pool.end();
  process.exit(0);
});

bootstrap().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exitCode = 1;
});
