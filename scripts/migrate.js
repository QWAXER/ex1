const { connect, close, getDb } = require('../src/db');
const migration = require('../migrations/001-users-indexes');

async function main() {
  await connect();

  const collection = getDb().collection('users');

  const deletedAt = await collection.updateMany(
    { deleted_at: { $exists: false } },
    { $set: { deleted_at: null } }
  );

  const roles = await collection.updateMany(
    { role: { $exists: false } },
    { $set: { role: 'user' } }
  );

  const avatars = await collection.updateMany(
    { avatar: { $exists: false } },
    { $set: { avatar: null } }
  );

  await migration.up(getDb());

  console.log(`deleted_at: ${deletedAt.modifiedCount}`);
  console.log(`role: ${roles.modifiedCount}`);
  console.log(`avatar: ${avatars.modifiedCount}`);
  console.log('Миграция завершена');
}

main()
  .catch((error) => {
    console.error('Ошибка миграции:', error.message);
    process.exitCode = 1;
  })
  .finally(close);
