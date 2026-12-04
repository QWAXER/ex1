const { Pool } = require('pg');
const config = require('./index');

const pool = new Pool(config.db);

const metrics = {
  queries: 0,
  totalTime: 0,
  errors: 0,
  cacheHits: 0,
  cacheMisses: 0,
};

function queryText(args) {
  const first = args[0];
  if (typeof first === 'string') {
    return first.replace(/\s+/g, ' ').trim();
  }
  if (first && typeof first === 'object' && first.text) {
    return first.text.replace(/\s+/g, ' ').trim();
  }
  return 'query';
}

function logQuery(args, milliseconds, error) {
  const suffix = error ? ` ERROR ${error.code || ''}` : '';
  const text = queryText(args);
  const display = text.length > 220 ? `${text.slice(0, 220)}...` : text;
  console.log(
    `[${new Date().toISOString()}] ${display} (${milliseconds.toFixed(1)}ms)${suffix}`
  );
}

function instrumentClient(client) {
  if (client.__instrumented) {
    return client;
  }

  const originalQuery = client.query.bind(client);
  const originalRelease = client.release.bind(client);

  client.query = async (...args) => {
    const started = process.hrtime.bigint();
    try {
      const result = await originalQuery(...args);
      const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
      metrics.queries += 1;
      metrics.totalTime += milliseconds;
      logQuery(args, milliseconds);
      return result;
    } catch (error) {
      const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
      metrics.queries += 1;
      metrics.errors += 1;
      metrics.totalTime += milliseconds;
      logQuery(args, milliseconds, error);
      throw error;
    }
  };

  client.release = (...args) => {
    client.query = originalQuery;
    client.release = originalRelease;
    delete client.__instrumented;
    return originalRelease(...args);
  };

  client.__instrumented = true;
  return client;
}

const originalPoolQuery = pool.query.bind(pool);
pool.query = async (...args) => {
  const started = process.hrtime.bigint();
  try {
    const result = await originalPoolQuery(...args);
    const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
    metrics.queries += 1;
    metrics.totalTime += milliseconds;
    logQuery(args, milliseconds);
    return result;
  } catch (error) {
    const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
    metrics.queries += 1;
    metrics.errors += 1;
    metrics.totalTime += milliseconds;
    logQuery(args, milliseconds, error);
    throw error;
  }
};

pool.on('error', (error) => {
  console.log(`[POOL ERROR] ${error.code || 'ERROR'}: ${error.message}`);
});

module.exports = { pool, metrics, instrumentClient };
