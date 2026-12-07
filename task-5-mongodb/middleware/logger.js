function actionName(ctx) {
  if (ctx.path === '/api/students' && ctx.method === 'GET') {
    return 'find students';
  }
  if (ctx.path === '/api/students/stats' && ctx.method === 'GET') {
    return 'stats';
  }
  if (ctx.path === '/api/students/search' && ctx.method === 'GET') {
    return 'search';
  }
  if (ctx.path === '/api/students/batch' && ctx.method === 'POST') {
    return 'insertMany';
  }
  if (ctx.path === '/api/students' && ctx.method === 'POST') {
    return 'insertOne';
  }
  if (ctx.method === 'PUT') {
    return 'updateOne';
  }
  if (ctx.method === 'DELETE') {
    return 'deleteOne';
  }
  return `${ctx.method} ${ctx.path}`;
}

async function logger(ctx, next) {
  const started = Date.now();
  await next();

  const milliseconds = Date.now() - started;
  const body = ctx.request.body;
  const group =
    (body && !Array.isArray(body) && body.group_name) ||
    (Array.isArray(body) && body[0] && body[0].group_name) ||
    ctx.query.group_name ||
    'all';
  const time = new Date().toISOString().replace('T', ' ').slice(0, 19);

  console.log(`[${time}] [${group}] ${actionName(ctx)} (${milliseconds}ms)`);
}

module.exports = logger;
