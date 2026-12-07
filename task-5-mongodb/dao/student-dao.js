const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');

function collection() {
  return getDb().collection('students');
}

function toObjectId(id) {
  if (!ObjectId.isValid(id)) {
    const error = new Error('Некорректный ObjectId');
    error.status = 400;
    throw error;
  }
  return new ObjectId(id);
}

class StudentDAO {
  async create(data) {
    const result = await collection().insertOne(data);
    return { ...data, _id: result.insertedId };
  }

  async findById(id) {
    return collection().findOne({ _id: toObjectId(id) });
  }

  async findAll(options = {}) {
    const filter = {};

    if (options.group_name) {
      filter.group_name = String(options.group_name);
    }
    if (options.course) {
      filter.course = Number.parseInt(options.course, 10);
    }
    if (options.minGrade) {
      filter.grade = { $gte: Number(options.minGrade) };
    }

    const limit = Math.min(Math.max(Number.parseInt(options.limit, 10) || 20, 1), 100);
    const offset = Math.max(Number.parseInt(options.offset, 10) || 0, 0);
    const sortField = ['name', 'group_name', 'course', 'grade', 'created_at'].includes(options.sort)
      ? options.sort
      : 'created_at';
    const sortDirection = options.order === 'asc' ? 1 : -1;

    const [data, total] = await Promise.all([
      collection()
        .find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(offset)
        .limit(limit)
        .toArray(),
      collection().countDocuments(filter),
    ]);

    return { data, total, limit, offset };
  }

  async update(id, data) {
    return collection().findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: data },
      { returnDocument: 'after' }
    );
  }

  async delete(id) {
    return collection().findOneAndDelete({ _id: toObjectId(id) });
  }

  async search(query, limit = 20) {
    const filter = { $text: { $search: String(query) } };
    const max = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);

    const [data, total] = await Promise.all([
      collection()
        .find(filter, { projection: { score: { $meta: 'textScore' }, name: 1, group_name: 1, grade: 1 } })
        .sort({ score: { $meta: 'textScore' } })
        .limit(max)
        .toArray(),
      collection().countDocuments(filter),
    ]);

    return { data, total };
  }

  async getStats() {
    const [summary, byGroup] = await Promise.all([
      collection()
        .aggregate([{ $group: { _id: null, total: { $sum: 1 }, averageGrade: { $avg: '$grade' } } }])
        .toArray(),
      collection()
        .aggregate([{ $group: { _id: '$group_name', count: { $sum: 1 } } }, { $sort: { _id: 1 } }])
        .toArray(),
    ]);

    const total = summary.length > 0 ? summary[0].total : 0;
    const averageGrade = summary.length > 0 ? summary[0].averageGrade : 0;
    const groups = {};

    for (const item of byGroup) {
      groups[item._id] = item.count;
    }

    return {
      total,
      averageGrade: Number(averageGrade.toFixed(2)),
      byGroup: groups,
    };
  }

  async batchCreate(docs, session) {
    if (docs.length === 0) {
      return [];
    }

    const result = await collection().insertMany(docs, { session, ordered: true });
    return Object.values(result.insertedIds);
  }
}

module.exports = new StudentDAO();
