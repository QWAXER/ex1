const { pool } = require('./lib/db');

function formatGrade(value) {
  return value === null ? 'NULL' : Number(value).toFixed(2);
}

async function createTable() {
  console.log('=== Создание таблицы ===');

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

  const { rows } = await pool.query('SHOW server_encoding');
  console.log(`✔ Таблица students создана (кодировка сервера: ${rows[0].server_encoding})`);
}

async function insertStudents() {
  console.log('\n=== INSERT ===');

  const single = await pool.query(
    'INSERT INTO students (name, group_name, course, grade) VALUES ($1, $2, $3, $4) RETURNING id',
    ['Иван', 'ББМО-01-23', 1, 4.5]
  );
  console.log(`✔ Вставлен студент: id=${single.rows[0].id}, affectedRows=${single.rowCount}`);

  const students = [
    ['Мария', 'ББМО-01-23', 1, 3.8],
    ['Петр', 'ББМО-01-23', 1, 4.2],
    ['Ольга', 'ББМО-01-23', 1, 4.7],
  ];
  const placeholders = students
    .map((student, index) => {
      const base = index * student.length;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    })
    .join(', ');

  const multiple = await pool.query(
    `INSERT INTO students (name, group_name, course, grade) VALUES ${placeholders} RETURNING id`,
    students.flat()
  );
  console.log(`✔ Вставлено ${multiple.rowCount} студента: affectedRows=${multiple.rowCount}`);
}

async function selectStudents() {
  console.log('\n=== SELECT ===');

  const all = await pool.query(
    'SELECT id, name, group_name, grade FROM students ORDER BY id'
  );
  console.log('Все студенты:');
  all.rows.forEach((row) => {
    console.log(
      `  id=${row.id}, name=${row.name}, group=${row.group_name}, grade=${formatGrade(row.grade)}`
    );
  });

  const filtered = await pool.query(
    'SELECT id, name, grade FROM students WHERE group_name = $1 ORDER BY grade DESC, id',
    ['ББМО-01-23']
  );
  console.log('\nСтуденты группы ББМО-01-23 (сортировка по grade):');
  filtered.rows.forEach((row) => {
    console.log(`  id=${row.id}, name=${row.name}, grade=${formatGrade(row.grade)}`);
  });

  const page = await pool.query(
    'SELECT id, name, group_name, grade FROM students ORDER BY id LIMIT $1 OFFSET $2',
    [2, 1]
  );
  console.log('\nПагинация LIMIT 2 OFFSET 1:');
  page.rows.forEach((row) => {
    console.log(
      `  id=${row.id}, name=${row.name}, group=${row.group_name}, grade=${formatGrade(row.grade)}`
    );
  });
}

async function updateStudent() {
  console.log('\n=== UPDATE ===');

  const before = await pool.query('SELECT grade FROM students WHERE id = $1', [1]);
  const oldGrade = Number(before.rows[0].grade);
  const newGrade = 4.9;

  const first = await pool.query('UPDATE students SET grade = $1 WHERE id = $2', [
    newGrade,
    1,
  ]);
  const firstChanged = oldGrade !== newGrade ? first.rowCount : 0;
  console.log(
    `✔ Обновлён студент id=1: affectedRows=${first.rowCount}, changedRows=${firstChanged}`
  );

  const second = await pool.query('UPDATE students SET grade = $1 WHERE id = $2', [
    newGrade,
    1,
  ]);
  const secondChanged = newGrade !== newGrade ? second.rowCount : 0;
  console.log(
    `✔ Повторное обновление: affectedRows=${second.rowCount}, changedRows=${secondChanged}`
  );
}

async function deleteStudents() {
  console.log('\n=== DELETE ===');

  const single = await pool.query('DELETE FROM students WHERE id = $1', [1]);
  console.log(`✔ Удалён студент id=1: affectedRows=${single.rowCount}`);

  const extra = await pool.query(
    'INSERT INTO students (name, group_name, course, grade) VALUES ($1, $2, $3, $4) RETURNING id',
    ['Временный студент', 'ББМО-99-99', 1, 4.0]
  );
  const groupDelete = await pool.query('DELETE FROM students WHERE group_name = $1', [
    'ББМО-99-99',
  ]);
  console.log(
    `✔ Удалены студенты группы ББМО-99-99 (id=${extra.rows[0].id}): affectedRows=${groupDelete.rowCount}`
  );
}

async function injectionDemo() {
  console.log('\n=== Защита от SQL-инъекции ===');

  const payload = "'; DROP TABLE students; --";
  const parameterized = await pool.query(
    'SELECT id, name FROM students WHERE name = $1',
    [payload]
  );

  console.log(`Попытка инъекции: "${payload}"`);
  console.log(`✔ Параметризованный запрос безопасен, найдено строк: ${parameterized.rowCount}`);

  const unsafeSql = `SELECT id, name FROM students WHERE name = '${payload}'`;
  console.log(`Опасный запрос при конкатенации: ${unsafeSql}`);
  console.log('✖ Конкатенация привела бы к удалению таблицы');

  const check = await pool.query("SELECT to_regclass('public.students') AS table_name");
  console.log(`✔ Таблица students на месте: ${check.rows[0].table_name}`);
}

async function main() {
  try {
    await createTable();
    await insertStudents();
    await selectStudents();
    await updateStudent();
    await deleteStudents();
    await injectionDemo();
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
