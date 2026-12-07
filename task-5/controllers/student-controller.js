const StudentService = require('../services/student-service');

function service(ctx) {
  return new StudentService(ctx.db);
}

module.exports = {
  async list(ctx) {
    const result = await service(ctx).findAll(ctx.query);
    ctx.body = { data: result.data, pagination: result.pagination };
  },

  async get(ctx) {
    ctx.body = { data: await service(ctx).findById(ctx.params.id) };
  },

  async create(ctx) {
    ctx.status = 201;
    ctx.body = { data: await service(ctx).create(ctx.request.body) };
  },

  async update(ctx) {
    ctx.body = { data: await service(ctx).update(ctx.params.id, ctx.request.body) };
  },

  async remove(ctx) {
    await service(ctx).delete(ctx.params.id);
    ctx.status = 204;
  },

  async batch(ctx) {
    const result = await service(ctx).createBatch(ctx.request.body);
    ctx.status = 201;
    ctx.body = { created: result.created, transaction: result.transaction };
  },

  async stats(ctx) {
    ctx.body = await service(ctx).getStats();
  },
};
