const mappings = {
  '23505': {
    status: 409,
    code: 'CONFLICT',
    message: 'Запись с такими данными уже существует',
  },
  '23503': {
    status: 400,
    code: 'FOREIGN_KEY_VIOLATION',
    message: 'Нарушение внешнего ключа',
  },
  '23502': {
    status: 400,
    code: 'NOT_NULL_VIOLATION',
    message: 'Обязательное поле не заполнено',
  },
  '22P02': {
    status: 400,
    code: 'INVALID_INPUT',
    message: 'Некорректный формат данных',
  },
  ECONNREFUSED: {
    status: 503,
    code: 'SERVICE_UNAVAILABLE',
    message: 'База данных недоступна',
  },
  '57P01': {
    status: 503,
    code: 'SERVICE_UNAVAILABLE',
    message: 'Соединение с базой данных потеряно',
  },
};

module.exports = async (ctx, next) => {
  try {
    await next();

    if (ctx.status === 404 && ctx.body === undefined) {
      ctx.status = 404;
      ctx.body = {
        error: {
          code: 'NOT_FOUND',
          message: 'Маршрут не найден',
        },
      };
    }
  } catch (error) {
    const mapped = mappings[error.code];

    if (mapped) {
      ctx.status = mapped.status;
      ctx.body = {
        error: {
          code: mapped.code,
          message: mapped.message,
        },
      };
    } else if (error.status) {
      ctx.status = error.status;
      ctx.body = {
        error: {
          code: error.code || 'ERROR',
          message: error.message,
        },
      };
    } else {
      ctx.status = 500;
      ctx.body = {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Внутренняя ошибка сервера',
        },
      };
      console.error(error);
    }
  }
};
