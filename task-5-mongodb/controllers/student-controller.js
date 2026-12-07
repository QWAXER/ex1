const service = require('../services/student-service');
const { toPublic } = require('../models/student');

async function list(ctx) {
  const result = await service.findAll(ctx.query);

  ctx.body = {
    data: result.data.map(toPublic),
    pagination: { total: result.total, limit: result.limit, offset: result.offset },
  };
}

async function getById(ctx) {
  const doc = await service.findById(ctx.params.id);

  if (!doc) {
    ctx.status = 404;
    ctx.body = { error: 'Студент не найден' };
    return;
  }

  ctx.body = { data: toPublic(doc) };
}

async function create(ctx) {
  const doc = await service.create(ctx.request.body);
  ctx.status = 201;
  ctx.body = { data: toPublic(doc) };
}

async function update(ctx) {
  const doc = await service.update(ctx.params.id, ctx.request.body);
  ctx.body = { data: toPublic(doc) };
}

async function remove(ctx) {
  const doc = await service.remove(ctx.params.id);
  ctx.body = { deleted: true, data: toPublic(doc) };
}

async function stats(ctx) {
  ctx.body = await service.getStats();
}

async function search(ctx) {
  const query = String(ctx.query.q || '').trim();

  if (!query) {
    ctx.status = 400;
    ctx.body = { error: 'Параметр q обязателен' };
    return;
  }

  const result = await service.search(query, ctx.query.limit);

  ctx.body = {
    found: result.total,
    data: result.data.map((doc) => ({
      _id: doc._id.toString(),
      name: doc.name,
      group_name: doc.group_name,
      grade: doc.grade,
      score: Number(doc.score.toFixed(2)),
    })),
  };
}

async function batch(ctx) {
  const ids = await service.batchCreate(ctx.request.body);
  ctx.status = 201;
  ctx.body = { inserted: ids.length, transaction: 'committed', ids: ids.map(String) };
}

module.exports = { list, getById, create, update, remove, stats, search, batch };
