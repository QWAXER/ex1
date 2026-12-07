const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const { connect, getDb, close } = require('../config/db');

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function main() {
  await connect();
  const students = getDb().collection('students');
  const email = `demo-${Date.now()}@example.com`;

  const inserted = await students.insertOne({
    name: 'Демонстрационный Студент',
    group_name: 'ББМО-01-23',
    course: 2,
    grade: 4.3,
    email,
    created_at: new Date(),
  });
  console.log(`[DEMO] insert: ${inserted.insertedId}`);
  await sleep(1000);

  await students.updateOne({ _id: inserted.insertedId }, { $set: { grade: 5.0 } });
  console.log('[DEMO] update: grade=5.0');
  await sleep(1000);

  await students.deleteOne({ _id: inserted.insertedId });
  console.log('[DEMO] delete');
  await sleep(1000);

  await close();
}

main().catch(async (error) => {
  console.error(`[ERROR] ${error.message}`);
  await close();
  process.exit(1);
});
