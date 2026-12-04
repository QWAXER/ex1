const { createClient, dbName } = require('./lib/mongo');

function line(doc, fields) {
  const parts = fields.map((field) => `${field}=${JSON.stringify(doc[field])}`);
  return `  ${parts.join(', ')}`;
}

async function main() {
  const client = createClient();

  try {
    await client.connect();
    const db = client.db(dbName);
    const students = db.collection('students');

    await students.drop().catch(() => {});
    await students.createIndex({ group_name: 1 });

    console.log('=== Коллекция students (группа ББМО-01-23) ===');

    console.log('\n--- INSERT ---');
    const first = {
      name: 'Иван',
      group_name: 'ББМО-01-23',
      course: 2,
      grade: 4.5,
      tags: [],
      temp: true,
      created_at: new Date(),
    };
    const one = await students.insertOne(first);
    console.log(`✔ Вставлен: insertedId=ObjectId("${one.insertedId}")`);

    const three = await students.insertMany([
      { name: 'Мария', group_name: 'ББМО-01-23', course: 2, grade: 3.8, tags: [], temp: true, created_at: new Date() },
      { name: 'Петр', group_name: 'ББМО-01-23', course: 2, grade: 4.2, tags: [], temp: true, created_at: new Date() },
      { name: 'Анна', group_name: 'ББМО-01-23', course: 2, grade: 2.4, tags: [], temp: true, created_at: new Date() },
    ]);
    console.log(
      `✔ Вставлено 3 документа: insertedIds={${Object.values(three.insertedIds)
        .map((id) => `ObjectId("${id}")`)
        .join(', ')}}`
    );

    await students.insertMany([
      { name: 'Олег', group_name: 'ББМО-01-23', course: 2, grade: 4.8, tags: [], temp: true, created_at: new Date() },
      { name: 'Елена', group_name: 'ББМО-02-23', course: 3, grade: 2.9, tags: [], temp: true, created_at: new Date() },
      { name: 'Дмитрий', group_name: 'ББМО-02-23', course: 3, grade: 3.5, tags: [], temp: true, created_at: new Date() },
      { name: 'Ольга', group_name: 'ББМО-02-23', course: 3, grade: 4.1, tags: [], temp: true, created_at: new Date() },
      { name: 'Сергей', group_name: 'ББМО-03-23', course: 4, grade: 2.1, tags: [], temp: true, created_at: new Date() },
      { name: 'Татьяна', group_name: 'ББМО-03-23', course: 4, grade: 4.9, tags: [], temp: true, created_at: new Date() },
    ]);

    console.log('\n--- SELECT ---');
    const all = await students.find({}).sort({ _id: 1 }).toArray();
    console.log(`Все документы (${all.length}):`);
    all.forEach((doc) => {
      console.log(line(doc, ['name', 'group_name', 'grade']));
    });

    const filtered = await students
      .find({ group_name: 'ББМО-01-23' })
      .sort({ grade: -1 })
      .toArray();
    console.log(`\nС фильтром по группе (${filtered.length}):`);
    filtered.forEach((doc) => {
      console.log(line(doc, ['name', 'group_name', 'grade']));
    });

    const sorted = await students.find({}).sort({ grade: -1 }).limit(3).toArray();
    console.log('\nСортировка по grade (топ-3):');
    sorted.forEach((doc) => {
      console.log(line(doc, ['name', 'grade']));
    });

    const page = await students.find({}).sort({ name: 1 }).limit(3).skip(2).toArray();
    console.log('\nПагинация limit=3 skip=2:');
    page.forEach((doc) => {
      console.log(line(doc, ['name', 'group_name']));
    });

    const found = await students.findOne({ _id: one.insertedId });
    console.log('\nfindOne по _id:');
    console.log(line(found, ['name', 'group_name', 'grade']));

    console.log('\n--- UPDATE ---');
    const setResult = await students.updateOne(
      { _id: one.insertedId },
      { $set: { grade: 4.7 } }
    );
    console.log(
      `✔ updateOne ($set): matchedCount=${setResult.matchedCount}, modifiedCount=${setResult.modifiedCount}`
    );

    const incResult = await students.updateMany(
      { group_name: 'ББМО-01-23' },
      { $inc: { course: 1 } }
    );
    console.log(
      `✔ updateMany ($inc course+1): matchedCount=${incResult.matchedCount}, modifiedCount=${incResult.modifiedCount}`
    );

    const unsetResult = await students.updateOne(
      { _id: one.insertedId },
      { $unset: { temp: '' } }
    );
    console.log(
      `✔ updateOne ($unset): matchedCount=${unsetResult.matchedCount}, modifiedCount=${unsetResult.modifiedCount}`
    );

    const pushResult = await students.updateOne(
      { _id: one.insertedId },
      { $push: { tags: 'отличник' } }
    );
    console.log(
      `✔ updateOne ($push): matchedCount=${pushResult.matchedCount}, modifiedCount=${pushResult.modifiedCount}`
    );

    console.log('\n--- DELETE ---');
    const deleteOneResult = await students.deleteOne({ _id: one.insertedId });
    console.log(`✔ deleteOne: deletedCount=${deleteOneResult.deletedCount}`);

    const deleteManyResult = await students.deleteMany({ grade: { $lt: 3 } });
    console.log(`✔ deleteMany (grade < 3): deletedCount=${deleteManyResult.deletedCount}`);

    console.log('\n--- ПРОЕКЦИЯ ---');
    const full = await students.find({}).toArray();
    const projected = await students
      .find({}, { projection: { name: 1, grade: 1, _id: 0 } })
      .toArray();

    console.log('Полная выборка:');
    full.forEach((doc) => {
      console.log(`  ${JSON.stringify(doc)}`);
    });
    console.log('С проекцией (только name, grade):');
    projected.forEach((doc) => {
      console.log(`  ${JSON.stringify(doc)}`);
    });

    const fullSize = Buffer.byteLength(JSON.stringify(full));
    const projectedSize = Buffer.byteLength(JSON.stringify(projected));
    console.log(`Размер полной выборки: ${fullSize} байт`);
    console.log(`Размер проекции: ${projectedSize} байт`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
