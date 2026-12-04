const { config, createPool, Client } = require('./lib/db');

const badPassword = process.argv.includes('--bad-password');
const badHost = process.argv.includes('--bad-host');

const password = badPassword ? 'wrong-password' : config.password;
const host = badHost ? '127.0.0.1' : config.host;
const port = badHost ? 9999 : config.port;

function printError(error) {
  if (error.code === 'ECONNREFUSED') {
    console.log(`[ECONNREFUSED] Сервер недоступен: ${host}:${port}`);
  } else if (error.code === '28P01') {
    console.log(`[28P01] Неверный пароль для пользователя ${config.user}`);
  } else if (error.code === '3D000') {
    console.log(`[3D000] База данных ${config.database} не существует`);
  } else {
    console.log(`[${error.code || 'ERROR'}] ${error.message}`);
  }
}

async function singleConnection() {
  console.log('=== Одиночное соединение ===');
  const client = new Client({
    host,
    port,
    user: config.user,
    password,
    database: config.database,
    connectionTimeoutMillis: 5000,
  });

  try {
    await client.connect();
    console.log('✔ Подключение установлено');

    const { rows } = await client.query(
      'SELECT version() AS version, current_database() AS db, current_user AS user_name'
    );
    const row = rows[0];

    console.log(`Версия PostgreSQL: ${row.version.split(',')[0]}`);
    console.log(`Текущая БД: ${row.db}`);
    console.log(`Пользователь: ${row.user_name}@${host}`);
  } catch (error) {
    console.log('✖ Ошибка подключения');
    printError(error);
  } finally {
    try {
      await client.end();
      console.log('✖ Соединение закрыто');
    } catch (error) {
      console.log('✖ Соединение уже закрыто');
    }
  }
}

async function pooledConnection() {
  console.log('\n=== Пул соединений ===');
  const pool = createPool({ host, port, password });

  pool.on('error', (error) => {
    console.log(`[POOL ERROR] ${error.code || 'ERROR'}: ${error.message}`);
  });

  try {
    const clients = await Promise.all(
      Array.from({ length: pool.options.max }, () => pool.connect())
    );

    console.log(`✔ Пул создан (лимит: ${pool.options.max})`);
    console.log(`Соединений в пуле: ${pool.totalCount}`);

    clients.forEach((client) => client.release());

    const { rows } = await pool.query(
      'SELECT version() AS version, current_database() AS db, current_user AS user_name'
    );
    const row = rows[0];

    console.log(`Версия PostgreSQL: ${row.version.split(',')[0]}`);
    console.log(`Текущая БД: ${row.db}`);
    console.log(`Пользователь: ${row.user_name}@${host}`);
    console.log('✔ Пул готов к работе');
  } catch (error) {
    console.log('✖ Ошибка пула');
    printError(error);
  } finally {
    await pool.end();
  }
}

async function main() {
  await singleConnection();
  await pooledConnection();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
