const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const { connect, getDb, ensureIndexes, close, dbName } = require('../config/db');
const { schema } = require('../models/student');

async function main() {
  await connect();
  const db = getDb();
  const existing = await db.listCollections({ name: 'students' }).toArray();

  if (existing.length > 0) {
    await db.collection('students').drop();
    console.log('✔ Старая коллекция students удалена');
  }

  await db.createCollection('students', {
    validator: { $jsonSchema: schema },
    validationLevel: 'strict',
    validationAction: 'error',
  });

  const indexes = await ensureIndexes();

  console.log(`✔ База данных: ${dbName}`);
  console.log('✔ Коллекция students создана с JSON Schema-валидатором');
  console.log(`✔ Индексы: ${indexes.join(', ')}`);

  await close();
}

main().catch(async (error) => {
  console.error(`[ERROR] ${error.message}`);
  await close();
  process.exit(1);
});
