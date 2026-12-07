const config = require('../config');
const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');

async function errorMiddleware(ctx, next) {
  try {
    await next();

    if (ctx.status === 404 && ctx.body === undefined) {
      ctx.status = 404;
      ctx.body = { error: 'Not found', status: 404 };
    }
  } catch (error) {
    const status =
      error instanceof AppError
        ? error.status
        : Number.isInteger(error.status) && error.status >= 400 && error.status < 600
          ? error.status
          : 500;

    const serverError = status >= 500;

    if (serverError) {
      logger.error(
        { err: error, method: ctx.method, path: ctx.path },
        'Ошибка обработки запроса'
      );
    } else {
      logger.warn(
        { message: error.message, method: ctx.method, path: ctx.path },
        'Запрос отклонён'
      );
    }

    ctx.status = status;
    ctx.body = {
      error: serverError ? 'Internal server error' : error.message,
      status,
    };

    if (Array.isArray(error.details) && error.details.length > 0) {
      ctx.body.details = error.details;
    }

    if (serverError && config.env !== 'production') {
      ctx.body.stack = error.stack;
    }
  }
}

module.exports = errorMiddleware;
