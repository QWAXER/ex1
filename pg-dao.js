const { pool } = require('./lib/db');
const { StudentDAO } = require('./lib/student-dao');

function formatGrade(value) {
  return value === null ? 'NULL' : Number(value).toFixed(2);
}

async function createTable() {
  await pool.query('DROP TABLE IF EXISTS students CASCADE');
  await pool.query(`
    CREATE TABLE students (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      group_name VARCHAR(20) NOT NULL,
      course INT NOT NULL,
      grade NUMERIC(3,2),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function buildStudents() {
  const groups = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];
  const firstNames = [
    'Алексей',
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
  const lastNames = [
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

  const names = [];
  for (const first of firstNames) {
    for (const last of lastNames) {
      names.push(`${first} ${last}`);
    }
  }
  names[0] = 'Иван Иванов';
  names[14] = 'Иван Петров';
  names[41] = 'Иван Сидоров';

  return names.map((name, index) => {
    const groupName = index < 40 ? groups[0] : index < 75 ? groups[1] : groups[2];
    const course = index < 30 ? 1 : index < 65 ? 2 : index < 85 ? 3 : 4;
    let grade = 3.0 + ((index * 7) % 21) / 10;
    if (index === 0) {
      grade = 2.5;
    }
    if (index === 99) {
      grade = 5.0;
    }
    return [name, groupName, course, Number(grade.toFixed(2))];
  });
}

async function seedStudents() {
  const students = buildStudents();
  const values = [];
  const placeholders = students
    .map((student, index) => {
      const base = index * student.length;
      values.push(...student);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    })
    .join(', ');

  await pool.query('TRUNCATE students RESTART IDENTITY');
  await pool.query(
    `INSERT INTO students (name, group_name, course, grade) VALUES ${placeholders}`,
    values
  );
}

function printStudent(row) {
  console.log(
    `  id=${row.id}, name=${row.name}, group=${row.group_name}, grade=${formatGrade(row.grade)}`
  );
}

async function main() {
  const dao = new StudentDAO(pool);

  try {
    await createTable();
    await seedStudents();

    console.log('=== StudentDAO (группа ББМО-01-23) ===');

    console.log('\n--- Создание с валидацией ---');
    try {
      const created = await dao.create({
        name: 'Иван',
        group_name: 'ББМО-01-23',
        course: 2,
        grade: 4.5,
      });
      console.log(`✔ Создан: id=${created.id}, name=${created.name}`);
      await dao.delete(created.id);
    } catch (error) {
      console.log(`✖ Ошибка: ${error.message}`);
    }

    try {
      await dao.create({ name: 'И', group_name: 'ББМО-01-23', course: 2, grade: 4.0 });
    } catch (error) {
      console.log(`✖ Ошибка: ${error.message}`);
    }

    try {
      await dao.create({ name: 'Иван', group_name: 'ББМО-1-23', course: 2, grade: 4.0 });
    } catch (error) {
      console.log(`✖ Ошибка: ${error.message}`);
    }

    console.log('\n--- Пагинация ---');
    const page = await dao.findAll({ limit: 5, offset: 0 });
    console.log(`findAll({ limit: 5, offset: 0 }):`);
    console.log(`  Всего: ${page.total}, Страница: ${page.page}/${page.pages}`);
    page.data.forEach(printStudent);

    console.log('\n--- Фильтры ---');
    const byGroupAndCourse = await dao.findAll({
      group_name: 'ББМО-01-23',
      course: 2,
    });
    console.log(`findAll({ group_name: 'ББМО-01-23', course: 2 }):`);
    console.log(`  Найдено: ${byGroupAndCourse.total} студентов`);

    const byGrade = await dao.findAll({ grade_min: 4.0, grade_max: 5.0 });
    console.log(`\nfindAll({ grade_min: 4.0, grade_max: 5.0 }):`);
    console.log(`  Найдено: ${byGrade.total} студентов`);

    console.log('\n--- Поиск ---');
    const found = await dao.search('Иван');
    console.log(`search('Иван'):`);
    console.log(`  Найдено: ${found.length} студента`);
    found.forEach((row) => {
      console.log(`  id=${row.id}, name=${row.name}`);
    });

    console.log('\n--- Статистика ---');
    const stats = await dao.getStats();
    console.log(`Всего студентов:       ${stats.total}`);
    console.log(`Средний балл:          ${Number(stats.averageGrade).toFixed(2)}`);
    console.log(`Минимальная оценка:    ${formatGrade(stats.minGrade)}`);
    console.log(`Максимальная оценка:   ${formatGrade(stats.maxGrade)}`);

    console.log('\nПо группам:');
    Object.entries(stats.byGroup).forEach(([groupName, count]) => {
      console.log(`  ${groupName}: ${count}`);
    });

    console.log('\nПо курсам:');
    Object.entries(stats.byCourse).forEach(([course, count]) => {
      console.log(`  ${course} курс: ${count}`);
    });
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
