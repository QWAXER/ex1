const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const { connect, getDb, ensureIndexes, close } = require('../config/db');

const TOTAL = Number(process.env.SEED_COUNT || 1000);
const FIRST_NAMES = [
  'Иван',
  'Мария',
  'Петр',
  'Анна',
  'Олег',
  'Елена',
  'Дмитрий',
  'Ольга',
  'Сергей',
  'Татьяна',
];
const LAST_NAMES = [
  'Иванов',
  'Петров',
  'Сидорова',
  'Смирнова',
  'Кузнецов',
  'Попова',
  'Соколов',
  'Лебедева',
  'Козлов',
  'Новикова',
  'Морозов',
  'Филипенко',
];
const GROUPS = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];

function buildDoc(index) {
  return {
    name: `${FIRST_NAMES[index % FIRST_NAMES.length]} ${
      LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length]
    }`,
    group_name: GROUPS[index % GROUPS.length],
    course: 2 + (index % 3),
    grade: Number((2.5 + ((index * 7) % 26) / 10).toFixed(1)),
    email: `student${index}@example.com`,
    created_at: new Date(Date.now() - index * 60000),
  };
}

async function main() {
  await connect();
  await ensureIndexes();

  const students = getDb().collection('students');
  await students.deleteMany({});

  for (let start = 0; start < TOTAL; start += 500) {
    const end = Math.min(start + 500, TOTAL);
    const docs = [];

    for (let index = start; index < end; index += 1) {
      docs.push(buildDoc(index));
    }

    await students.insertMany(docs, { ordered: true });
    console.log(`  вставлено ${end} из ${TOTAL}`);
  }

  const total = await students.countDocuments({});
  const groups = await students
    .aggregate([{ $group: { _id: '$group_name', count: { $sum: 1 } } }, { $sort: { _id: 1 } }])
    .toArray();

  console.log(`✔ Коллекция students заполнена: ${total} документов`);
  groups.forEach((group) => {
    console.log(`  ${group._id}: ${group.count}`);
  });

  await close();
}

main().catch(async (error) => {
  console.error(`[ERROR] ${error.message}`);
  await close();
  process.exit(1);
});
