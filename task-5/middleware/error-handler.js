async function errorHandler(ctx, next) {
  try {
    await next();

    if (ctx.status === 404 && ctx.body === undefined) {
      ctx.body = { error: 'Маршрут не найден' };
    }
  } catch (error) {
    const status = error.status || 500;
    ctx.status = status;
    ctx.body = {
      error: error.message,
      ...(status >= 500 ? { type: error.name } : {}),
    };

    if (status >= 500) {
      console.error(`[ERROR] ${error.stack}`);
    }
  }
}

module.exports = errorHandler;
