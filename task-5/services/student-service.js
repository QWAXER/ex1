const { validateStudent, mapStudent, ValidationError } = require('../models/student');
const { instrumentClient } = require('../config/db');

function notFound(message) {
  const error = new Error(message);
  error.status = 404;
  error.code = 'NOT_FOUND';
  return error;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ValidationError('id должен быть положительным целым числом');
  }
  return id;
}

class StudentService {
  constructor(db) {
    this.db = db;
  }

  async create(data) {
    const student = validateStudent(data);
    const { rows } = await this.db.query(
      `INSERT INTO students (name, group_name, course, grade)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, group_name, course, grade, created_at`,
      [student.name, student.group_name, student.course, student.grade]
    );
    return mapStudent(rows[0]);
  }

  async findById(id) {
    const studentId = parseId(id);
    const { rows } = await this.db.query(
      `SELECT id, name, group_name, course, grade, created_at
       FROM students WHERE id = $1`,
      [studentId]
    );

    if (!rows[0]) {
      throw notFound(`Студент id=${studentId} не найден`);
    }

    return mapStudent(rows[0]);
  }

  async findAll(options = {}) {
    const limit = Math.min(Math.max(Number.parseInt(options.limit, 10) || 10, 1), 100);
    const offset = Math.max(Number.parseInt(options.offset, 10) || 0, 0);
    const conditions = [];
    const params = [];

    if (options.group_name) {
      params.push(options.group_name);
      conditions.push(`group_name = $${params.length}`);
    }
    if (options.course !== undefined && options.course !== '') {
      params.push(Number(options.course));
      conditions.push(`course = $${params.length}`);
    }
    if (options.grade_min !== undefined && options.grade_min !== '') {
      params.push(Number(options.grade_min));
      conditions.push(`grade >= $${params.length}`);
    }
    if (options.grade_max !== undefined && options.grade_max !== '') {
      params.push(Number(options.grade_max));
      conditions.push(`grade <= $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sortMap = {
      name_asc: 'name ASC',
      name_desc: 'name DESC',
      grade_asc: 'grade ASC NULLS LAST',
      grade_desc: 'grade DESC NULLS LAST',
      created_at_asc: 'created_at ASC',
      created_at_desc: 'created_at DESC',
    };
    const orderBy = sortMap[options.sort] || 'id ASC';

    const count = await this.db.query(
      `SELECT COUNT(*)::int AS total FROM students ${where}`,
      params
    );
    const total = count.rows[0].total;

    const rows = await this.db.query(
      `SELECT id, name, group_name, course, grade, created_at
       FROM students ${where}
       ORDER BY ${orderBy}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    return {
      data: rows.rows.map(mapStudent),
      pagination: {
        total,
        limit,
        offset,
        pages: Math.max(1, Math.ceil(total / limit)),
        page: Math.floor(offset / limit) + 1,
      },
    };
  }

  async update(id, data) {
    const studentId = parseId(id);
    const student = validateStudent(data, true);
    const fields = Object.keys(student);

    if (fields.length === 0) {
      throw new ValidationError('Нет полей для обновления');
    }

    const params = fields.map((field) => student[field]);
    const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
    params.push(studentId);

    const { rows } = await this.db.query(
      `UPDATE students SET ${assignments.join(', ')}
       WHERE id = $${params.length}
       RETURNING id, name, group_name, course, grade, created_at`,
      params
    );

    if (!rows[0]) {
      throw notFound(`Студент id=${studentId} не найден`);
    }

    return mapStudent(rows[0]);
  }

  async delete(id) {
    const studentId = parseId(id);
    const result = await this.db.query('DELETE FROM students WHERE id = $1', [studentId]);

    if (result.rowCount === 0) {
      throw notFound(`Студент id=${studentId} не найден`);
    }

    return true;
  }

  async search(query) {
    const { rows } = await this.db.query(
      `SELECT id, name, group_name, course, grade, created_at
       FROM students
       WHERE name ILIKE $1
       ORDER BY name
       LIMIT 50`,
      [`%${query}%`]
    );
    return rows.map(mapStudent);
  }

  async getStats() {
    const totals = await this.db.query(`
      SELECT COUNT(*)::int AS total,
             ROUND(AVG(grade), 2) AS average_grade,
             MIN(grade) AS min_grade,
             MAX(grade) AS max_grade
      FROM students
    `);
    const byGroup = await this.db.query(`
      SELECT group_name, COUNT(*)::int AS count
      FROM students
      GROUP BY group_name
      ORDER BY group_name
    `);
    const byCourse = await this.db.query(`
      SELECT course, COUNT(*)::int AS count
      FROM students
      GROUP BY course
      ORDER BY course
    `);

    const row = totals.rows[0];
    return {
      total: row.total,
      averageGrade: row.average_grade === null ? null : Number(row.average_grade),
      minGrade: row.min_grade === null ? null : Number(row.min_grade),
      maxGrade: row.max_grade === null ? null : Number(row.max_grade),
      byGroup: Object.fromEntries(byGroup.rows.map((item) => [item.group_name, item.count])),
      byCourse: Object.fromEntries(byCourse.rows.map((item) => [String(item.course), item.count])),
    };
  }

  async createBatch(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new ValidationError('Ожидается непустой массив студентов');
    }

    const students = items.map((item) => validateStudent(item));
    const client = instrumentClient(await this.db.connect());

    try {
      await client.query('BEGIN');
      const ids = [];

      for (const student of students) {
        const { rows } = await client.query(
          `INSERT INTO students (name, group_name, course, grade)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [student.name, student.group_name, student.course, student.grade]
        );
        ids.push(rows[0].id);
      }

      await client.query('COMMIT');
      return { created: ids.length, transaction: 'committed', ids };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

module.exports = StudentService;
