const { connect, close, getDb } = require('../src/db');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  await connect();

  const collection = getDb().collection('users');
  const now = new Date();

  const inserted = await collection.insertOne({
    name: 'Демонстрационный Пользователь',
    email: `demo-${Date.now()}@example.com`,
    group_name: 'ББМО-01-23',
    age: 21,
    course: 2,
    role: 'user',
    password_hash: null,
    avatar: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    refresh_token_hash: null,
    refresh_token_expires_at: null,
  });

  console.log(`[DEMO] insert ${inserted.insertedId}`);
  await sleep(1500);

  await collection.updateOne(
    { _id: inserted.insertedId },
    { $set: { age: 22, updated_at: new Date() } }
  );

  console.log(`[DEMO] update ${inserted.insertedId}`);
  await sleep(1500);

  await collection.deleteOne({ _id: inserted.insertedId });

  console.log(`[DEMO] delete ${inserted.insertedId}`);
  await sleep(1000);
}

main()
  .catch((error) => {
    console.error('Ошибка демонстрации:', error.message);
    process.exitCode = 1;
  })
  .finally(close);
