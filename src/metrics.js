const client = require('prom-client');
const { getDb } = require('./db');
const pkg = require('../package.json');

const register = new client.Registry();

client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Общее количество HTTP-запросов',
  labelNames: ['method', 'path', 'status'],
  registers: [register],
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Длительность HTTP-запросов в секундах',
  labelNames: ['method', 'path', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

const mongodbUp = new client.Gauge({
  name: 'mongodb_up',
  help: 'Доступность MongoDB (1 — подключена, 0 — нет)',
  registers: [register],
});

const usersTotal = new client.Gauge({
  name: 'users_total',
  help: 'Количество активных пользователей',
  registers: [register],
});

async function metricsHandler(ctx) {
  ctx.set('Content-Type', register.contentType);
  ctx.body = await register.metrics();
}

async function healthHandler(ctx) {
  try {
    await getDb().command({ ping: 1 });
    const total = await getDb().collection('users').countDocuments({ deleted_at: null });
    mongodbUp.set(1);
    usersTotal.set(total);
    ctx.body = {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      db: 'connected',
      version: pkg.version,
      users: total,
    };
  } catch (error) {
    mongodbUp.set(0);
    ctx.status = 503;
    ctx.body = {
      status: 'error',
      uptime: Math.round(process.uptime()),
      db: 'disconnected',
      version: pkg.version,
    };
  }
}

async function readyHandler(ctx) {
  try {
    await getDb().command({ ping: 1 });
    ctx.body = { status: 'ready', db: 'connected' };
  } catch (error) {
    ctx.status = 503;
    ctx.body = { status: 'not ready', db: 'disconnected' };
  }
}

module.exports = {
  register,
  httpRequestsTotal,
  httpRequestDuration,
  mongodbUp,
  usersTotal,
  metricsHandler,
  healthHandler,
  readyHandler,
};
