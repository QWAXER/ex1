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

async function seed(db) {
  const groups = await db.query(
    `INSERT INTO groups (name, course)
     VALUES ('ББМО-01-23', 1), ('ББМО-02-23', 2), ('ББМО-03-23', 3)
     ON CONFLICT (name) DO NOTHING`
  );

  const existing = await db.query('SELECT COUNT(*)::int AS count FROM students');
  if (existing.rows[0].count > 0) {
    return { groups: groups.rowCount, students: 0 };
  }

  const students = buildStudents();
  const values = [];
  const placeholders = students
    .map((student, index) => {
      const base = index * student.length;
      values.push(...student);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    })
    .join(', ');

  const inserted = await db.query(
    `INSERT INTO students (name, group_name, course, grade)
     VALUES ${placeholders}
     ON CONFLICT (name, group_name) DO NOTHING
     RETURNING id`,
    values
  );

  return { groups: groups.rowCount, students: inserted.rowCount };
}

module.exports = { seed, buildStudents };
