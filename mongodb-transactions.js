const { createClient, dbName } = require('./lib/mongo');

function stamp() {
  return new Date().toISOString();
}

async function replicaSetInfo(client) {
  const admin = client.db('admin').admin();
  const hello = await admin.command({ hello: 1 });
  const status = await admin.command({ replSetGetStatus: 1 });
  const primary = status.members.find((member) => member.stateStr === 'PRIMARY');

  console.log('=== Реплика-сет ===');
  console.log(`✔ Реплика-сет: ${hello.setName}`);
  console.log(`✔ Primary: ${primary ? primary.name : hello.primary}`);
  console.log(
    `✔ Узлов в наборе: ${status.members.length} (${status.members
      .map((member) => member.stateStr)
      .join(', ')})`
  );
}

async function successfulTransaction(client, students) {
  const email = 'txn-success@example.com';
  await students.deleteMany({ email: { $in: [email] } });

  console.log('\n=== Транзакция (успех) ===');
  const session = client.startSession();

  try {
    session.startTransaction({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
    console.log('[SESSION] Сессия открыта');
    console.log('[BEGIN] Транзакция начата');

    const first = await students.insertOne(
      {
        name: 'Иван Транзакционный',
        group_name: 'ББМО-01-23',
        course: 2,
        grade: 4.2,
        email,
        created_at: new Date(),
      },
      { session }
    );
    console.log(`[INSERT] Документ 1: ${first.insertedId}`);

    const second = await students.insertOne(
      {
        name: 'Мария Транзакционная',
        group_name: 'ББМО-01-23',
        course: 2,
        grade: 4.0,
        email: 'txn-success-2@example.com',
        created_at: new Date(),
      },
      { session }
    );
    console.log(`[INSERT] Документ 2: ${second.insertedId}`);

    const updated = await students.updateOne(
      { _id: first.insertedId },
      { $set: { grade: 4.8 } },
      { session }
    );
    console.log(
      `[UPDATE] Документ 1: grade=4.8 (matched=${updated.matchedCount}, modified=${updated.modifiedCount})`
    );

    await session.commitTransaction();
    console.log('[COMMIT] Транзакция зафиксирована');
  } catch (error) {
    await session.abortTransaction();
    console.log(`[ABORT] Транзакция отменена: ${error.message}`);
    throw error;
  } finally {
    await session.endSession();
    console.log('[SESSION] Сессия закрыта');
  }

  const saved = await students.findOne({ email });
  console.log(
    `✔ Проверка после COMMIT: name="${saved.name}", grade=${saved.grade}, документов=${await students.countDocuments(
      { email }
    )}`
  );
}

async function abortedTransaction(client, students) {
  const email = 'txn-abort@example.com';
  await students.deleteMany({ email });
  const before = await students.countDocuments({ group_name: 'ББМО-01-23' });

  console.log('\n=== Транзакция (откат) ===');
  const session = client.startSession();

  try {
    session.startTransaction();
    console.log('[BEGIN] Транзакция начата');

    await students.insertOne(
      {
        name: 'Петр Откатываемый',
        group_name: 'ББМО-01-23',
        course: 2,
        grade: 3.9,
        email,
        created_at: new Date(),
      },
      { session }
    );
    console.log('[INSERT] Документ 3: вставлен');

    await students.insertOne(
      {
        name: 'Петр Дубликат',
        group_name: 'ББМО-01-23',
        course: 2,
        grade: 3.9,
        email,
        created_at: new Date(),
      },
      { session }
    );
    console.log('[INSERT] Документ 3 (дубликат): вставлен');
  } catch (error) {
    console.log(`[INSERT] Документ 3 (дубликат): ✖ ${error.codeName || error.message}`);
    await session.abortTransaction();
    console.log('[ABORT] Транзакция отменена');
  } finally {
    await session.endSession();
  }

  const after = await students.countDocuments({ group_name: 'ББМО-01-23' });
  const leaked = await students.countDocuments({ email });
  console.log(
    `✔ Проверка: документов в группе = ${after} (до транзакции ${before}), вставленных = ${leaked}`
  );
}

async function changeStreams(client, students) {
  console.log('\n=== Change Streams ===');
  console.log('[WATCH] Подписка на изменения коллекции students');

  const stream = students.watch(
    [{ $match: { operationType: { $in: ['insert', 'update', 'delete', 'replace'] } } }],
    { fullDocument: 'updateLookup' }
  );

  const received = [];
  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const reader = (async () => {
    for await (const change of stream) {
      received.push(change);
      const name =
        change.operationType === 'delete'
          ? change.documentKey._id
          : change.fullDocument && change.fullDocument.name;
      console.log(
        `[CHANGE] ${change.operationType}: ${
          change.operationType === 'delete'
            ? `_id=${name}`
            : `name="${name}", grade=${change.fullDocument.grade}`
        } (${stamp()})`
      );
      if (received.length >= 3) {
        resolveDone();
        break;
      }
    }
  })();

  await new Promise((resolve) => setTimeout(resolve, 500));

  const inserted = await students.insertOne({
    name: 'Наблюдаемый Студент',
    group_name: 'ББМО-01-23',
    course: 2,
    grade: 4.1,
    email: `watch-${Date.now()}@example.com`,
    created_at: new Date(),
  });
  await students.updateOne({ _id: inserted.insertedId }, { $set: { grade: 5.0 } });
  await students.deleteOne({ _id: inserted.insertedId });

  try {
    await Promise.race([
      done,
      new Promise((resolve, reject) =>
        setTimeout(() => reject(new Error('Таймаут ожидания событий Change Stream')), 10000)
      ),
    ]);
  } catch (error) {
    console.log(`[WATCH] ${error.message}`);
  }

  await stream.close();
  await reader.catch(() => {});
  console.log(`[WATCH] Stream закрыт, получено событий: ${received.length}`);
}

async function readPreferences() {
  console.log('\n=== Read Preference ===');
  const modes = ['primary', 'primaryPreferred', 'secondary', 'secondaryPreferred', 'nearest'];

  for (const readPreference of modes) {
    const probe = createClient({ readPreference, serverSelectionTimeoutMS: 2000 });
    const started = process.hrtime.bigint();

    try {
      await probe.connect();
      const count = await probe.db(dbName).collection('students').countDocuments({});
      const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
      console.log(
        `${readPreference.padEnd(18)} ${milliseconds.toFixed(0).padStart(3)} мс, документов: ${count}`
      );
    } catch (error) {
      const milliseconds = Number(process.hrtime.bigint() - started) / 1e6;
      console.log(
        `${readPreference.padEnd(18)} ${milliseconds.toFixed(0).padStart(3)} мс, недоступно: ${
          error.message.split('\n')[0]
        }`
      );
    } finally {
      await probe.close();
    }
  }
}

async function main() {
  const client = createClient();

  try {
    await client.connect();
    const db = client.db(dbName);
    const students = db.collection('students');

    await students.createIndex({ email: 1 }, { unique: true });

    await replicaSetInfo(client);
    await successfulTransaction(client, students);
    await abortedTransaction(client, students);
    await changeStreams(client, students);
    await readPreferences();
  } catch (error) {
    console.error(`[ERROR] ${error.name}: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
