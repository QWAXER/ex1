const { createClient, dbName } = require('./lib/mongo');

const TOTAL = Number(process.env.LARGE_COUNT || 1000000);
const BATCH_SIZE = 10000;
const GROUPS = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];
const FIRST_NAMES = [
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
  'Петров',
  'Сидоров',
  'Смирнова',
  'Кузнецов',
  'Попова',
  'Соколов',
  'Лебедева',
  'Козлов',
  'Новикова',
  'Морозов',
];
const CURATORS = ['Иванов И.И.', 'Петров П.П.', 'Сидоров С.С.'];

function mb(bytes) {
  return Math.round(bytes / 1024 / 1024);
}

function timesWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'раз';
  }
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) {
    return 'раза';
  }
  return 'раз';
}

function buildDoc(index) {
  let name;
  if (index < 15) {
    name = `Иван ${LAST_NAMES[index % LAST_NAMES.length]} ${index}`;
  } else {
    const shifted = index - 15;
    name = `${FIRST_NAMES[shifted % FIRST_NAMES.length]} ${
      LAST_NAMES[Math.floor(shifted / FIRST_NAMES.length) % LAST_NAMES.length]
    } ${index}`;
  }

  return {
    name,
    group_name: GROUPS[index % GROUPS.length],
    course: (index % 4) + 1,
    grade: Number((2.5 + ((index * 7) % 26) / 10).toFixed(1)),
    email: `student${index}@example.com`,
    created_at: new Date(Date.now() - index * 1000),
  };
}

async function ensureData(db) {
  const students = db.collection('students');
  const count = await students.estimatedDocumentCount();

  if (count >= TOTAL) {
    console.log(`Коллекция students уже содержит ${count} документов`);
    return students;
  }

  console.log(`Генерация ${TOTAL} документов...`);
  await students.drop().catch(() => {});

  for (let start = 0; start < TOTAL; start += BATCH_SIZE) {
    const end = Math.min(start + BATCH_SIZE, TOTAL);
    const docs = [];

    for (let index = start; index < end; index += 1) {
      docs.push(buildDoc(index));
    }

    await students.insertMany(docs, { ordered: false });

    if (end % 100000 === 0 || end === TOTAL) {
      console.log(`  вставлено ${end}`);
    }
  }

  return students;
}

async function seedGroups(db) {
  const groups = db.collection('groups');

  await groups.bulkWrite(
    GROUPS.map((name, index) => ({
      updateOne: {
        filter: { name },
        update: { $set: { name, curator: CURATORS[index] } },
        upsert: true,
      },
    }))
  );
}

async function iterateCursor(students) {
  const started = process.hrtime.bigint();
  const before = process.memoryUsage().heapUsed;
  let peak = before;
  let count = 0;

  const cursor = students
    .find({}, { projection: { _id: 0, name: 1, group_name: 1, grade: 1 } })
    .batchSize(1000);

  for await (const doc of cursor) {
    count += 1;
    if (count % 100000 === 0) {
      const used = process.memoryUsage().heapUsed;
      if (used > peak) {
        peak = used;
      }
      console.log(`[CURSOR] Получено: ${count}`);
    }
  }

  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  return { count, seconds, memory: mb(peak - before) };
}

async function cursorNext(students) {
  const cursor = students.find({}).limit(3);

  for (let index = 0; index < 3; index += 1) {
    const doc = await cursor.next();
    if (doc) {
      console.log(`  next(): ${doc.name}`);
    }
  }

  await cursor.close();
}

async function limitedToArray(students) {
  const limit = Math.min(TOTAL, 100000);
  const before = process.memoryUsage().heapUsed;
  const docs = await students.find({}).limit(limit).toArray();
  const after = process.memoryUsage().heapUsed;
  const count = docs.length;
  docs.length = 0;
  return { count, memory: Math.max(0, mb(after - before)) };
}

async function explainQuery(students) {
  const result = await students
    .find({ group_name: GROUPS[0], grade: { $gte: 4 } })
    .explain('executionStats');

  return {
    milliseconds: result.executionStats.executionTimeMillis,
    docsExamined: result.executionStats.totalDocsExamined,
    keysExamined: result.executionStats.totalKeysExamined,
  };
}

async function main() {
  const client = createClient();

  try {
    await client.connect();
    const db = client.db(dbName);
    const students = await ensureData(db);

    await seedGroups(db);
    await students.dropIndexes().catch(() => {});

    if (process.argv.includes('--to-array')) {
      console.log(`\n=== toArray() для ${TOTAL} документов ===`);
      const before = process.memoryUsage().heapUsed;
      const docs = await students.find({}).toArray();
      const after = process.memoryUsage().heapUsed;
      console.log(`✔ Загружено документов: ${docs.length}`);
      console.log(`Память: +${mb(after - before)} МБ`);
      docs.length = 0;
      return;
    }

    console.log('\n=== Курсоры ===');
    console.log('Итерация через for await (batchSize=1000):');
    const streamed = await iterateCursor(students);
    console.log(`  Получено ${streamed.count} документов за ${streamed.seconds.toFixed(2)} сек`);
    console.log(`  Пик памяти: ${streamed.memory} МБ`);

    console.log('\nЧерез cursor.next():');
    await cursorNext(students);

    console.log('\nЧерез toArray() с ограничением 100000:');
    const limited = await limitedToArray(students);
    console.log(`  Загружено ${limited.count} документов, память: +${limited.memory} МБ`);
    console.log('  Полный toArray() для 1000000 документов может привести к JavaScript heap out of memory');

    console.log('\n=== Агрегации ===');
    const averages = await students
      .aggregate([
        { $group: { _id: '$group_name', average: { $avg: '$grade' } } },
        { $sort: { _id: 1 } },
      ])
      .toArray();
    console.log('Средний балл по группам:');
    averages.forEach((item) => {
      console.log(`  ${item._id}: ${Number(item.average).toFixed(2)}`);
    });

    const courses = await students
      .aggregate([
        { $group: { _id: '$course', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .toArray();
    console.log('\nКоличество по курсам:');
    courses.forEach((item) => {
      console.log(`  ${item._id} курс: ${item.count}`);
    });

    const top = await students.find({}).sort({ grade: -1 }).limit(10).toArray();
    console.log('\nТоп-10 студентов по оценке:');
    top.forEach((doc) => {
      console.log(`  ${doc.name}: ${doc.grade}`);
    });

    const lookup = await students
      .aggregate([
        { $group: { _id: '$group_name', students: { $sum: 1 } } },
        {
          $lookup: {
            from: 'groups',
            localField: '_id',
            foreignField: 'name',
            as: 'group',
          },
        },
        { $unwind: '$group' },
        {
          $project: {
            _id: 0,
            group_name: '$_id',
            students: 1,
            curator: '$group.curator',
          },
        },
        { $sort: { group_name: 1 } },
      ])
      .toArray();
    console.log('\n$lookup (JOIN с groups):');
    lookup.forEach((item) => {
      console.log(
        `  { group_name: "${item.group_name}", students: ${item.students}, curator: "${item.curator}" }`
      );
    });

    console.log('\n=== Индексы ===');
    const withoutIndex = await explainQuery(students);
    console.log('explain() без индекса:');
    console.log(`  executionTimeMillis: ${withoutIndex.milliseconds}`);
    console.log(`  totalDocsExamined: ${withoutIndex.docsExamined}`);

    const created = [];
    created.push((await students.createIndex({ group_name: 1 })));
    created.push((await students.createIndex({ group_name: 1, grade: -1 })));
    created.push((await students.createIndex({ email: 1 }, { unique: true })));
    created.push((await students.createIndex({ name: 'text' })));
    console.log(`✔ Созданы индексы: ${created.join(', ')}`);

    const withIndex = await explainQuery(students);
    console.log('\nexplain() с индексом:');
    console.log(`  executionTimeMillis: ${withIndex.milliseconds}`);
    console.log(`  totalDocsExamined: ${withIndex.docsExamined}`);
    const speedup =
      withIndex.milliseconds === 0
        ? '> 1'
        : Math.round(withoutIndex.milliseconds / withIndex.milliseconds);
    console.log(`  ✔ Ускорение в ${speedup} ${timesWord(Number(speedup))}`);

    console.log('\n=== Текстовый поиск ===');
    const textCount = await students.countDocuments({ $text: { $search: 'Иван' } });
    const textDocs = await students
      .find(
        { $text: { $search: 'Иван' } },
        {
          projection: {
            score: { $meta: 'textScore' },
            name: 1,
            group_name: 1,
          },
        }
      )
      .sort({ score: { $meta: 'textScore' } })
      .limit(5)
      .toArray();

    console.log('Создан текстовый индекс: name_text');
    console.log(`find({ $text: { $search: "Иван" } }):`);
    console.log(`  Найдено: ${textCount} документов`);
    textDocs.forEach((doc, index) => {
      console.log(
        `  Топ-${index + 1}: score=${Number(doc.score).toFixed(2)}, name="${doc.name}"`
      );
    });
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
