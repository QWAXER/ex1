const { connect, close, getDb } = require('../src/db');
const config = require('../src/config');

const FIRST_NAMES = [
  'Иван', 'Мария', 'Пётр', 'Анна', 'Сергей', 'Ольга', 'Дмитрий', 'Елена',
  'Алексей', 'Татьяна', 'Максим', 'Наталья', 'Артём', 'Ирина', 'Никита',
  'Светлана', 'Михаил', 'Юлия', 'Андрей', 'Ксения',
];

const LAST_NAMES = [
  'Иванов', 'Петров', 'Сидоров', 'Кузнецов', 'Смирнов', 'Попов', 'Лебедев',
  'Козлов', 'Новиков', 'Морозов', 'Волков', 'Соколов', 'Зайцев', 'Павлов',
  'Семёнов', 'Голубев', 'Виноградов', 'Богданов', 'Воробьёв', 'Фёдоров',
];

const GROUPS = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23', 'ББМО-04-23'];
const TOTAL = 100;

async function main() {
  await connect();

  const collection = getDb().collection('users');
  const existing = await collection.countDocuments({});

  if (existing >= TOTAL) {
    console.log(`В коллекции users уже ${existing} документов, сидирование не требуется`);
    return;
  }

  const now = Date.now();
  const docs = [];

  for (let index = existing; index < TOTAL; index += 1) {
    const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
    const lastName = LAST_NAMES[(index * 7) % LAST_NAMES.length];
    const createdAt = new Date(now - index * 3600 * 1000);

    docs.push({
      name: `${firstName} ${lastName}`,
      email: `user${index + 1}@example.com`,
      group_name: GROUPS[index % GROUPS.length],
      age: 17 + (index % 6),
      course: 1 + (index % 4),
      role: index === 0 ? 'admin' : 'user',
      password_hash: null,
      avatar: null,
      created_at: createdAt,
      updated_at: createdAt,
      deleted_at: null,
      refresh_token_hash: null,
      refresh_token_expires_at: null,
    });
  }

  if (docs.length > 0) {
    const result = await collection.insertMany(docs, { ordered: true });
    console.log(`Добавлено пользователей: ${result.insertedCount}`);
  }

  const total = await collection.countDocuments({});
  console.log(`Всего пользователей: ${total}`);
  console.log(`Группа: ${config.groupName}`);
}

main()
  .catch((error) => {
    console.error('Ошибка сидирования:', error.message);
    process.exitCode = 1;
  })
  .finally(close);
