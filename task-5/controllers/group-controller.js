const GroupService = require('../services/group-service');

function service(ctx) {
  return new GroupService(ctx.db);
}

module.exports = {
  async list(ctx) {
    ctx.body = { data: await service(ctx).list() };
  },

  async create(ctx) {
    ctx.status = 201;
    ctx.body = { data: await service(ctx).create(ctx.request.body) };
  },

  async students(ctx) {
    const result = await service(ctx).students(ctx.params.id, ctx.query);
    ctx.body = { data: result.data, pagination: result.pagination };
  },
};
