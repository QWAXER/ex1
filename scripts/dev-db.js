const fs = require('fs');
const path = require('path');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

async function main() {
  const dbPath = path.resolve(process.cwd(), '.mongo', 'dev-data');
  fs.mkdirSync(dbPath, { recursive: true });

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, name: 'rs0' },
    instanceOpts: [{ port: 27017, dbPath }],
  });

  console.log(`MongoDB replica set запущен: ${replSet.getUri('bbmo_01_23')}`);
  console.log('Данные сохраняются в .mongo/dev-data. Остановка: Ctrl+C');

  const shutdown = async () => {
    await replSet.stop({ doCleanup: false, force: false });
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Ошибка запуска MongoDB:', error.message);
  process.exit(1);
});
