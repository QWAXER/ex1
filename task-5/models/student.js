const GROUP_PATTERN = /^ББМО-\d{2}-\d{2}$/;

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.code = 'VALIDATION_ERROR';
    this.status = 400;
  }
}

function validateStudent(data, partial = false) {
  const result = {};

  if (!partial || data.name !== undefined) {
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) {
      throw new ValidationError('name обязательно');
    }
    if (name.length < 2 || name.length > 100) {
      throw new ValidationError('name должно быть от 2 до 100 символов');
    }
    result.name = name;
  }

  if (!partial || data.group_name !== undefined) {
    const groupName = typeof data.group_name === 'string' ? data.group_name.trim() : '';
    if (!groupName) {
      throw new ValidationError('group_name обязательно');
    }
    if (!GROUP_PATTERN.test(groupName)) {
      throw new ValidationError('group_name не соответствует формату ББМО-XX-XX');
    }
    result.group_name = groupName;
  }

  if (!partial || data.course !== undefined) {
    const course = Number(data.course);
    if (!Number.isInteger(course) || course < 1 || course > 4) {
      throw new ValidationError('course должен быть целым числом от 1 до 4');
    }
    result.course = course;
  }

  if (data.grade !== undefined) {
    if (data.grade === null) {
      result.grade = null;
    } else {
      const grade = Number(data.grade);
      if (Number.isNaN(grade) || grade < 0 || grade > 5) {
        throw new ValidationError('grade должен быть от 0 до 5 или NULL');
      }
      result.grade = grade;
    }
  } else if (!partial) {
    result.grade = null;
  }

  return result;
}

function mapStudent(row) {
  return {
    id: row.id,
    name: row.name,
    group_name: row.group_name,
    course: row.course,
    grade: row.grade === null ? null : Number(row.grade),
    created_at: row.created_at,
  };
}

module.exports = { validateStudent, mapStudent, ValidationError, GROUP_PATTERN };
