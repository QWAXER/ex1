const service = require('../services/userService');
const { parseCsv } = require('../utils/csv');
const { ValidationError } = require('../utils/errors');

async function list(ctx) {
  const query = ctx.state.query || {};
  const result = await service.list(query);

  ctx.body = {
    data: result.data,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      pages: result.pages,
    },
  };
}

async function get(ctx) {
  ctx.body = { data: await service.get(ctx.params.id) };
}

async function create(ctx) {
  const data = await service.create(ctx.request.body, ctx.user);
  ctx.status = 201;
  ctx.body = { data };
}

async function update(ctx) {
  const data = await service.update(ctx.params.id, ctx.request.body, ctx.user);
  ctx.body = { data };
}

async function remove(ctx) {
  const data = await service.remove(ctx.params.id, ctx.user);
  ctx.body = { data };
}

async function search(ctx) {
  const { q, limit } = ctx.state.query || {};
  ctx.body = await service.search(q, limit);
}

async function stats(ctx) {
  const data = await service.stats();
  ctx.body = { data, ...data };
}

async function exportUsers(ctx) {
  const format = String(ctx.query.format || 'csv').toLowerCase();

  if (format === 'json') {
    const users = await service.exportAll();
    ctx.type = 'application/json; charset=utf-8';
    ctx.attachment('users.json');
    ctx.body = JSON.stringify(users, null, 2);
    return;
  }

  const csv = await service.exportCsv();
  ctx.type = 'text/csv; charset=utf-8';
  ctx.attachment('users.csv');
  ctx.body = csv;
}

function extractImportItems(ctx) {
  if (ctx.is('text/csv') || ctx.is('text/plain')) {
    return parseCsv(ctx.request.body);
  }

  const body = ctx.request.body;

  if (Array.isArray(body)) {
    return body;
  }

  if (body && Array.isArray(body.users)) {
    return body.users;
  }

  throw new ValidationError('Validation failed', [
    { field: 'body', message: 'ожидается массив пользователей или CSV' },
  ]);
}

async function importUsers(ctx) {
  const items = extractImportItems(ctx);
  const created = await service.importUsers(items);

  ctx.status = 201;
  ctx.body = { data: created, imported: created.length };
}

async function uploadAvatar(ctx) {
  if (!ctx.file) {
    throw new ValidationError('Validation failed', [
      { field: 'avatar', message: 'файл не передан' },
    ]);
  }

  await service.get(ctx.params.id);

  const data = await service.update(
    ctx.params.id,
    { avatar: `/uploads/avatars/${ctx.file.filename}` },
    ctx.user
  );

  ctx.status = 201;
  ctx.body = { data };
}

module.exports = {
  list,
  get,
  create,
  update,
  remove,
  search,
  stats,
  exportUsers,
  importUsers,
  uploadAvatar,
};
