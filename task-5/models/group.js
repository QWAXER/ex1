const { ValidationError, GROUP_PATTERN } = require('./student');

function validateGroup(data) {
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) {
    throw new ValidationError('name обязательно');
  }
  if (!GROUP_PATTERN.test(name)) {
    throw new ValidationError('name не соответствует формату ББМО-XX-XX');
  }

  const course = Number(data.course);
  if (!Number.isInteger(course) || course < 1 || course > 4) {
    throw new ValidationError('course должен быть целым числом от 1 до 4');
  }

  return { name, course };
}

function mapGroup(row) {
  return {
    id: row.id,
    name: row.name,
    course: row.course,
    created_at: row.created_at,
    students_count: row.students_count === undefined ? undefined : Number(row.students_count),
  };
}

module.exports = { validateGroup, mapGroup };
