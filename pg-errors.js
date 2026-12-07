const QueryStream = require('pg-query-stream');
const { config, createPool, pool, Client } = require('./lib/db');

function mb(bytes) {
  return Math.round(bytes / 1024 / 1024);
}

function errorCode(error) {
  return error.code || 'ERROR';
}

async function prepareTables() {
  await pool.query('DROP TABLE IF EXISTS child_demo CASCADE');
  await pool.query('DROP TABLE IF EXISTS parent_demo CASCADE');
  await pool.query('DROP TABLE IF EXISTS unique_demo CASCADE');
  await pool.query('DROP TABLE IF EXISTS tx_demo CASCADE');
  await pool.query('DROP TABLE IF EXISTS big_data CASCADE');

  await pool.query(`
    CREATE TABLE unique_demo (
      id SERIAL PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL
    )
  `);
  await pool.query('CREATE TABLE parent_demo (id INT PRIMARY KEY)');
  await pool.query(`
    CREATE TABLE child_demo (
      id SERIAL PRIMARY KEY,
      parent_id INT REFERENCES parent_demo(id)
    )
  `);
  await pool.query(`
    CREATE TABLE tx_demo (
      id SERIAL PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      amount NUMERIC(10,2) NOT NULL
    )
  `);
  await pool.query(`
    CREATE TABLE big_data (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      value INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function demoNetworkError() {
  const client = new Client({
    ...config,
    host: '127.0.0.1',
    port: 9999,
    connectionTimeoutMillis: 1000,
  });

  try {
    await client.connect();
  } catch (error) {
    console.log(`[ECONNREFUSED] Сервер недоступен: 127.0.0.1:9999`);
  } finally {
    try {
      await client.end();
    } catch (error) {
      console.log(`[${errorCode(error)}] Соединение уже закрыто`);
    }
  }
}

async function demoAuthError() {
  const client = new Client({
    ...config,
    password: 'wrong-password',
    connectionTimeoutMillis: 3000,
  });

  try {
    await client.connect();
  } catch (error) {
    console.log(`[${errorCode(error)}] Неверный пароль для пользователя ${config.user}`);
  } finally {
    try {
      await client.end();
    } catch (error) {
      console.log(`[${errorCode(error)}] Соединение уже закрыто`);
    }
  }
}

async function demoParseError() {
  try {
    await pool.query('SELECT * FRM unique_demo');
  } catch (error) {
    console.log(`[${errorCode(error)}] Синтаксическая ошибка: SELECT * FRM students`);
  }
}

async function demoDuplicateError() {
  await pool.query("INSERT INTO unique_demo (code, name) VALUES ('A', 'Первая запись')");

  try {
    await pool.query("INSERT INTO unique_demo (code, name) VALUES ('A', 'Вторая запись')");
  } catch (error) {
    console.log(`[${errorCode(error)}] Дублирование ключа: code=A`);
  }
}

async function demoNullError() {
  try {
    await pool.query("INSERT INTO unique_demo (code, name) VALUES ('B', NULL)");
  } catch (error) {
    console.log(`[${errorCode(error)}] NULL в NOT NULL столбце: name`);
  }
}

async function demoForeignKeyError() {
  await pool.query('INSERT INTO parent_demo (id) VALUES (1)');

  try {
    await pool.query('INSERT INTO child_demo (parent_id) VALUES (999)');
  } catch (error) {
    console.log(`[${errorCode(error)}] Нарушение внешнего ключа: parent_id=999`);
  }
}

async function demoPoolErrors() {
  console.log('\n=== Обработка ошибок пула ===');

  let resilientPool = createPool();
  const recreated = new Promise((resolve) => {
    resilientPool.once('error', async (error) => {
      console.log(`[POOL ERROR] ${error.code || 'PROTOCOL_CONNECTION_LOST'}`);
      console.log('[POOL] Пересоздание пула...');
      await resilientPool.end();
      resilientPool = createPool();
      console.log('✔ Пул пересоздан');
      resolve();
    });
  });

  resilientPool.emit(
    'error',
    Object.assign(new Error('Connection lost'), { code: 'PROTOCOL_CONNECTION_LOST' })
  );

  await recreated;
  await resilientPool.end();
}

async function prepareBigData() {
  await pool.query('TRUNCATE big_data RESTART IDENTITY');
  await pool.query(`
    INSERT INTO big_data (name, value)
    SELECT 'item ' || g, g
    FROM generate_series(1, 100000) AS g
  `);
}

async function streamBigData(total) {
  const client = await pool.connect();
  const started = process.hrtime.bigint();
  const before = process.memoryUsage().heapUsed;
  let peak = before;
  let count = 0;

  try {
    await new Promise((resolve, reject) => {
      const stream = client.query(new QueryStream('SELECT * FROM big_data ORDER BY id'));

      stream.on('data', () => {
        count += 1;
        const used = process.memoryUsage().heapUsed;
        if (used > peak) {
          peak = used;
        }
        if (count === 10000 || count === 50000 || count === total) {
          console.log(`[STREAM] Получено: ${count} (${Math.round((count / total) * 100)}%)`);
        }
      });
      stream.on('error', reject);
      stream.on('end', resolve);
    });

    const seconds = Number(process.hrtime.bigint() - started) / 1e9;
    return { count, seconds, memory: mb(peak - before) };
  } finally {
    client.release();
  }
}

async function fullSelect(total) {
  const before = process.memoryUsage().heapUsed;
  const result = await pool.query('SELECT * FROM big_data ORDER BY id');
  const after = process.memoryUsage().heapUsed;
  const rows = result.rows.length;
  result.rows.length = 0;
  return { rows, memory: Math.max(0, mb(after - before)), total };
}

async function demoStreaming() {
  console.log('\n=== Потоковый запрос ===');
  console.log('Генерация 100000 записей...');
  await prepareBigData();

  console.log('Чтение 100000 записей...');
  const streamed = await streamBigData(100000);
  console.log(`✔ Обработано за ${streamed.seconds.toFixed(2)} сек`);
  console.log(`Пик памяти (stream): ${streamed.memory} МБ`);

  console.log('\nСравнение: SELECT целиком');
  const full = await fullSelect(100000);
  console.log(`✔ Прочитано строк: ${full.rows}`);
  console.log(`Память (SELECT целиком): +${full.memory} МБ`);
  console.log('При большем объёме данных SELECT целиком приводит к JavaScript heap out of memory');
}

async function successTransaction() {
  console.log('\n=== Транзакция (успешная) ===');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    console.log('Начало транзакции');

    await client.query('INSERT INTO tx_demo (code, amount) VALUES ($1, $2)', [
      'TX-1',
      100,
    ]);
    console.log('✔ INSERT 1 выполнен');

    await client.query('INSERT INTO tx_demo (code, amount) VALUES ($1, $2)', [
      'TX-2',
      200,
    ]);
    console.log('✔ INSERT 2 выполнен');

    await client.query('COMMIT');
    console.log('✔ Commit выполнен');
  } catch (error) {
    await client.query('ROLLBACK');
    console.log('✖ Rollback выполнен');
    throw error;
  } finally {
    client.release();
    console.log('Соединение возвращено в пул');
  }
}

async function rollbackTransaction() {
  console.log('\n=== Транзакция (откат) ===');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    console.log('Начало транзакции');

    await client.query('INSERT INTO tx_demo (code, amount) VALUES ($1, $2)', [
      'TX-3',
      300,
    ]);
    console.log('✔ INSERT 1 выполнен');

    await client.query('INSERT INTO tx_demo (code, amount) VALUES ($1, $2)', [
      'TX-4',
      400,
    ]);
    console.log('✔ INSERT 2 выполнен');

    await client.query('INSERT INTO tx_demo (code, amount) VALUES ($1, $2)', [
      'TX-1',
      500,
    ]);
    console.log('✔ INSERT 3 выполнен');

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.log(`✖ INSERT 3 не выполнен (${errorCode(error)})`);
    console.log('Rollback выполнен');
  } finally {
    client.release();
    console.log('Соединение возвращено в пул');
  }

  const count = await pool.query('SELECT COUNT(*)::int AS count FROM tx_demo');
  console.log(`Строк в tx_demo после отката: ${count.rows[0].count}`);
}

async function main() {
  pool.on('error', (error) => {
    console.log(`[POOL ERROR] ${errorCode(error)}: ${error.message}`);
  });

  try {
    await prepareTables();

    console.log('=== Демонстрация ошибок ===');
    await demoNetworkError();
    await demoAuthError();
    await demoParseError();
    await demoDuplicateError();
    await demoNullError();
    await demoForeignKeyError();

    await demoPoolErrors();
    await demoStreaming();
    await successTransaction();
    await rollbackTransaction();
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
