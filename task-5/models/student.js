const GROUP_PATTERN = /^[А-ЯЁA-Z]{2,10}-\d{2}-\d{2}$/i;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const schema = {
  bsonType: 'object',
  required: ['name', 'group_name', 'course', 'grade', 'created_at'],
  properties: {
    name: { bsonType: 'string', minLength: 2, maxLength: 100 },
    group_name: { bsonType: 'string', pattern: '^[А-ЯЁA-Z]{2,10}-[0-9]{2}-[0-9]{2}$' },
    course: { bsonType: 'int', minimum: 1, maximum: 6 },
    grade: { bsonType: ['int', 'double'], minimum: 0, maximum: 5 },
    email: { bsonType: ['string', 'null'] },
    created_at: { bsonType: 'date' },
  },
};

function validate(data, options = {}) {
  const partial = Boolean(options.partial);
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['Тело запроса должно быть JSON-объектом'];
  }

  const required = ['name', 'group_name', 'course', 'grade'];

  if (!partial) {
    for (const field of required) {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        errors.push(`Поле "${field}" обязательно`);
      }
    }
  }

  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.trim().length > 100) {
      errors.push('name: строка от 2 до 100 символов');
    }
  }

  if (data.group_name !== undefined) {
    if (typeof data.group_name !== 'string' || !GROUP_PATTERN.test(data.group_name.trim())) {
      errors.push('group_name: формат "ББМО-01-23"');
    }
  }

  if (data.course !== undefined) {
    const course = Number(data.course);
    if (!Number.isInteger(course) || course < 1 || course > 6) {
      errors.push('course: целое число от 1 до 6');
    }
  }

  if (data.grade !== undefined) {
    const grade = Number(data.grade);
    if (!Number.isFinite(grade) || grade < 0 || grade > 5) {
      errors.push('grade: число от 0 до 5');
    }
  }

  if (data.email !== undefined && data.email !== null && data.email !== '') {
    if (typeof data.email !== 'string' || !EMAIL_PATTERN.test(data.email.trim())) {
      errors.push('email: некорректный адрес');
    }
  }

  return errors;
}

function normalize(data, options = {}) {
  const doc = {};

  if (data.name !== undefined) {
    doc.name = String(data.name).trim();
  }
  if (data.group_name !== undefined) {
    doc.group_name = String(data.group_name).trim();
  }
  if (data.course !== undefined) {
    doc.course = Number.parseInt(data.course, 10);
  }
  if (data.grade !== undefined) {
    doc.grade = Number(data.grade);
  }
  if (data.email !== undefined && data.email !== null && String(data.email).trim() !== '') {
    doc.email = String(data.email).trim();
  }
  if (!options.partial) {
    doc.created_at = data.created_at ? new Date(data.created_at) : new Date();
  }

  return doc;
}

function toPublic(doc) {
  if (!doc) {
    return null;
  }

  return {
    _id: doc._id ? doc._id.toString() : null,
    name: doc.name,
    group_name: doc.group_name,
    course: doc.course,
    grade: doc.grade,
    email: doc.email || null,
    created_at: doc.created_at instanceof Date ? doc.created_at.toISOString() : doc.created_at,
  };
}

module.exports = { schema, validate, normalize, toPublic, GROUP_PATTERN, EMAIL_PATTERN };
