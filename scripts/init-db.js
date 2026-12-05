const { connect, close } = require('../src/db');
const User = require('../src/models/user');
const { hashPassword } = require('../src/utils/password');
const config = require('../src/config');

async function main() {
  await connect();
  console.log('MongoDB подключена');

  const email = 'admin@example.com';
  const existing = await User.findByEmail(email, { includeDeleted: true });

  if (existing) {
    console.log(`Администратор уже существует: ${email}`);
  } else {
    const admin = await User.create({
      name: 'Администратор',
      email,
      group_name: config.groupName,
      age: 30,
      course: 4,
      role: 'admin',
      password_hash: await hashPassword('admin123'),
    });

    console.log(`Создан администратор: ${admin.email} / admin123`);
  }

  const indexes = await User.collection().indexes();
  console.log(`Индексы: ${indexes.map((index) => index.name).join(', ')}`);
}

main()
  .catch((error) => {
    console.error('Ошибка инициализации:', error.message);
    process.exitCode = 1;
  })
  .finally(close);
