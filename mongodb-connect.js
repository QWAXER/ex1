const { createClient, badUri, dbName } = require('./lib/mongo');

function timeout(milliseconds) {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('Таймаут ожидания heartbeat')), milliseconds);
  });
}

async function main() {
  const useBadUri = process.argv.includes('--bad-uri');
  const client = createClient(
    useBadUri ? { uri: badUri(), serverSelectionTimeoutMS: 3000 } : {}
  );

  let heartbeats = 0;
  let resolveHeartbeat;
  const heartbeatPromise = new Promise((resolve) => {
    resolveHeartbeat = resolve;
  });

  client.on('serverHeartbeatSucceeded', () => {
    heartbeats += 1;
    console.log(`[HEARTBEAT] Успешно: ${new Date().toISOString()}`);
    if (heartbeats >= 2) {
      resolveHeartbeat();
    }
  });

  client.on('serverHeartbeatFailed', (event) => {
    const message = event.failure ? event.failure.message : 'неизвестная ошибка';
    console.log(`[HEARTBEAT] Ошибка: ${message}`);
  });

  try {
    console.log('=== Подключение к MongoDB ===');
    await client.connect();
    console.log('✔ Подключение установлено');

    const admin = client.db('admin').admin();
    const db = client.db(dbName);

    await db.command({ ping: 1 });

    const buildInfo = await admin.command({ buildInfo: 1 });
    const status = await db.command({ connectionStatus: 1 });
    const user = status.authInfo.authenticatedUsers[0];

    console.log(`Версия MongoDB: ${buildInfo.version}`);
    console.log(`База данных: ${dbName}`);
    console.log(`Пользователь: ${user ? `${user.user}@${user.db}` : 'без аутентификации'}`);

    console.log('\n=== Информация о сервере ===');
    const databases = await admin.listDatabases();
    console.log('Список БД:');
    databases.databases.forEach((database) => {
      console.log(`  - ${database.name}`);
    });

    const collections = await db.listCollections().toArray();
    console.log(`\nКоллекции в ${dbName}:`);
    if (collections.length === 0) {
      console.log('  (пусто — БД создана лениво)');
    } else {
      collections.forEach((collection) => {
        console.log(`  - ${collection.name}`);
      });
    }

    console.log('\n=== Heartbeat ===');
    await Promise.race([heartbeatPromise, timeout(8000)]);
    console.log('✔ Соединение стабильно');
  } catch (error) {
    console.log('✖ Ошибка подключения');
    console.log(`[ERROR] ${error.name}: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
    console.log('\n✖ Соединение закрыто');
  }
}

main();
