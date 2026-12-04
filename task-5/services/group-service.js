const { validateGroup, mapGroup } = require('../models/group');
const StudentService = require('./student-service');

function notFound(message) {
  const error = new Error(message);
  error.status = 404;
  error.code = 'NOT_FOUND';
  return error;
}

class GroupService {
  constructor(db) {
    this.db = db;
  }

  async list() {
    const { rows } = await this.db.query(`
      SELECT g.id, g.name, g.course, g.created_at, COUNT(s.id)::int AS students_count
      FROM groups g
      LEFT JOIN students s ON s.group_name = g.name
      GROUP BY g.id
      ORDER BY g.name
    `);
    return rows.map(mapGroup);
  }

  async create(data) {
    const group = validateGroup(data);
    const { rows } = await this.db.query(
      `INSERT INTO groups (name, course)
       VALUES ($1, $2)
       RETURNING id, name, course, created_at`,
      [group.name, group.course]
    );
    return mapGroup(rows[0]);
  }

  async students(groupId, options = {}) {
    const id = Number(groupId);
    if (!Number.isInteger(id) || id <= 0) {
      const error = new Error('id должен быть положительным целым числом');
      error.status = 400;
      error.code = 'VALIDATION_ERROR';
      throw error;
    }

    const { rows } = await this.db.query(
      'SELECT id, name, course, created_at FROM groups WHERE id = $1',
      [id]
    );

    if (!rows[0]) {
      throw notFound(`Группа id=${id} не найдена`);
    }

    const studentService = new StudentService(this.db);
    return studentService.findAll({ ...options, group_name: rows[0].name });
  }
}

module.exports = GroupService;
