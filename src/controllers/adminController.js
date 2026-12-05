const service = require('../services/userService');

async function listUsers(ctx) {
  const query = ctx.state.query || {};
  const result = await service.list({ ...query, includeDeleted: query.include_deleted });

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

module.exports = { listUsers };
