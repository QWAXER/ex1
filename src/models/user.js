const { ObjectId } = require('mongodb');
const { ValidationError, ConflictError } = require('../utils/errors');

const GROUP_PATTERN = /^ББМО-\d{2}-\d{2}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ROLES = ['user', 'admin', 'moderator'];
const SORT_FIELDS = ['name', 'email', 'age', 'course', 'created_at'];

function toObjectId(id) {
  if (id instanceof ObjectId) {
    return id;
  }
  if (!ObjectId.isValid(id)) {
    return null;
  }
  return new ObjectId(id);
}

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

function parseSort(sort = '-created_at') {
  const direction = String(sort).startsWith('-') ? -1 : 1;
  const field = String(sort).replace(/^-/, '');

  if (!SORT_FIELDS.includes(field)) {
    throw new ValidationError('Validation failed', [
      { field: 'sort', message: 'недопустимое поле сортировки' },
    ]);
  }

  return { [field]: direction };
}

function validate(data, options = {}) {
  const partial = Boolean(options.partial);
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ValidationError('Validation failed', [
      { field: 'body', message: 'ожидается JSON-объект' },
    ]);
  }

  if (!partial || data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.trim().length > 100) {
      errors.push({ field: 'name', message: 'минимум 2 и максимум 100 символов' });
    }
  }

  if (!partial || data.email !== undefined) {
    if (typeof data.email !== 'string' || !EMAIL_PATTERN.test(data.email.trim())) {
      errors.push({ field: 'email', message: 'неверный формат' });
    }
  }

  if (!partial || data.group_name !== undefined) {
    if (typeof data.group_name !== 'string' || !GROUP_PATTERN.test(data.group_name.trim())) {
      errors.push({ field: 'group_name', message: 'формат ББМО-XX-XX' });
    }
  }

  if (!partial || data.age !== undefined) {
    const age = Number(data.age);
    if (!Number.isInteger(age) || age < 16 || age > 100) {
      errors.push({ field: 'age', message: 'целое число от 16 до 100' });
    }
  }

  if (data.course !== undefined) {
    const course = Number(data.course);
    if (!Number.isInteger(course) || course < 1 || course > 4) {
      errors.push({ field: 'course', message: 'целое число от 1 до 4' });
    }
  }

  if (data.role !== undefined && !ROLES.includes(data.role)) {
    errors.push({ field: 'role', message: `одно из значений: ${ROLES.join(', ')}` });
  }

  if (data.password !== undefined) {
    if (typeof data.password !== 'string' || data.password.length < 6) {
      errors.push({ field: 'password', message: 'минимум 6 символов' });
    }
  }

  if (errors.length > 0) {
    throw new ValidationError('Validation failed', errors);
  }
}

function buildFilter(options = {}) {
  const filter = {};

  if (!options.includeDeleted) {
    filter.deleted_at = null;
  }
  if (options.group_name) {
    filter.group_name = String(options.group_name);
  }
  if (options.course !== undefined) {
    filter.course = Number(options.course);
  }
  if (options.role) {
    filter.role = String(options.role);
  }
  if (options.age_min !== undefined || options.age_max !== undefined) {
    filter.age = {};
    if (options.age_min !== undefined) {
      filter.age.$gte = Number(options.age_min);
    }
    if (options.age_max !== undefined) {
      filter.age.$lte = Number(options.age_max);
    }
  }
  if (options.search) {
    filter.$text = { $search: String(options.search) };
  }

  return filter;
}

class User {
  static setDb(database) {
    this.db = database;
  }

  static collection() {
    if (!this.db) {
      throw new Error('MongoDB не подключена');
    }
    return this.db.collection('users');
  }

  static async findAll(options = {}) {
    const page = Math.max(Number.parseInt(options.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(options.limit, 10) || 10, 1), 100);
    const filter = buildFilter(options);
    const projection = options.search ? { score: { $meta: 'textScore' } } : {};
    const sort = options.search && !options.sort
      ? { score: { $meta: 'textScore' } }
      : parseSort(options.sort);

    const [data, total] = await Promise.all([
      this.collection()
        .find(filter, { projection })
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      this.collection().countDocuments(filter),
    ]);

    return {
      data,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
    };
  }

  static async findById(id) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }
    return this.collection().findOne({ _id: objectId, deleted_at: null });
  }

  static async findByEmail(email, options = {}) {
    const filter = { email: normalizeEmail(email) };
    if (!options.includeDeleted) {
      filter.deleted_at = null;
    }
    return this.collection().findOne(filter);
  }

  static async create(data) {
    validate(data);
    const now = new Date();
    const doc = {
      name: String(data.name).trim(),
      email: normalizeEmail(data.email),
      group_name: String(data.group_name).trim(),
      age: Number(data.age),
      course: data.course === undefined ? 1 : Number(data.course),
      role: data.role || 'user',
      password_hash: data.password_hash || null,
      avatar: data.avatar || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      refresh_token_hash: null,
      refresh_token_expires_at: null,
    };

    try {
      const result = await this.collection().insertOne(doc);
      return { ...doc, _id: result.insertedId };
    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictError('Email already exists');
      }
      throw error;
    }
  }

  static async update(id, data) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }

    validate(data, { partial: true });
    const changes = { updated_at: new Date() };

    for (const field of ['name', 'group_name', 'age', 'course', 'role', 'password_hash', 'avatar']) {
      if (data[field] !== undefined) {
        changes[field] = data[field];
      }
    }
    if (data.email !== undefined) {
      changes.email = normalizeEmail(data.email);
    }

    try {
      return await this.collection().findOneAndUpdate(
        { _id: objectId, deleted_at: null },
        { $set: changes },
        { returnDocument: 'after' }
      );
    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictError('Email already exists');
      }
      throw error;
    }
  }

  static async delete(id) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }

    return this.collection().findOneAndUpdate(
      { _id: objectId, deleted_at: null },
      { $set: { deleted_at: new Date(), updated_at: new Date() } },
      { returnDocument: 'after' }
    );
  }

  static async hardDelete(id) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }
    return this.collection().findOneAndDelete({ _id: objectId });
  }

  static async search(query, limit = 20) {
    const filter = {
      deleted_at: null,
      $text: { $search: String(query) },
    };
    const max = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);

    const [data, total] = await Promise.all([
      this.collection()
        .find(filter, { projection: { score: { $meta: 'textScore' } } })
        .sort({ score: { $meta: 'textScore' } })
        .limit(max)
        .toArray(),
      this.collection().countDocuments(filter),
    ]);

    return { data, total };
  }

  static async stats() {
    const [result] = await this.collection()
      .aggregate([
        { $match: { deleted_at: null } },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  averageAge: { $avg: '$age' },
                },
              },
            ],
            byGroup: [
              { $group: { _id: '$group_name', count: { $sum: 1 } } },
              { $sort: { _id: 1 } },
            ],
            byCourse: [
              { $group: { _id: '$course', count: { $sum: 1 } } },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ])
      .toArray();

    const summary = result.summary[0] || { total: 0, averageAge: 0 };
    const byGroup = {};
    const byCourse = {};

    result.byGroup.forEach((item) => {
      byGroup[item._id] = item.count;
    });
    result.byCourse.forEach((item) => {
      byCourse[item._id] = item.count;
    });

    return {
      total: summary.total,
      averageAge: Number(Number(summary.averageAge || 0).toFixed(1)),
      byGroup,
      byCourse,
    };
  }

  static async exportAll(options = {}) {
    return this.collection()
      .find(buildFilter(options))
      .sort({ created_at: -1 })
      .toArray();
  }

  static async importMany(docs) {
    if (docs.length === 0) {
      return 0;
    }
    const result = await this.collection().insertMany(docs, { ordered: true });
    return result.insertedCount;
  }

  static async setRefreshToken(id, hash, expiresAt) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }
    return this.collection().updateOne(
      { _id: objectId },
      { $set: { refresh_token_hash: hash, refresh_token_expires_at: expiresAt } }
    );
  }

  static async clearRefreshToken(id) {
    const objectId = toObjectId(id);
    if (!objectId) {
      return null;
    }
    return this.collection().updateOne(
      { _id: objectId },
      { $set: { refresh_token_hash: null, refresh_token_expires_at: null } }
    );
  }
}

module.exports = User;
module.exports.normalizeEmail = normalizeEmail;
module.exports.validate = validate;
module.exports.parseSort = parseSort;
module.exports.buildFilter = buildFilter;
module.exports.GROUP_PATTERN = GROUP_PATTERN;
module.exports.ROLES = ROLES;
