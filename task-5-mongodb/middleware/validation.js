const { validate, normalize } = require('../models/student');

function validateStudent(options = {}) {
  return async (ctx, next) => {
    const errors = validate(ctx.request.body, options);

    if (errors.length > 0) {
      ctx.status = 400;
      ctx.body = { error: 'Ошибка валидации', details: errors };
      return;
    }

    ctx.request.body = normalize(ctx.request.body, options);
    await next();
  };
}

function validateBatch() {
  return async (ctx, next) => {
    const body = ctx.request.body;

    if (!Array.isArray(body) || body.length === 0) {
      ctx.status = 400;
      ctx.body = { error: 'Ожидается непустой массив документов' };
      return;
    }

    if (body.length > 1000) {
      ctx.status = 400;
      ctx.body = { error: 'За один запрос можно вставить не более 1000 документов' };
      return;
    }

    const details = [];

    body.forEach((item, index) => {
      const errors = validate(item);
      if (errors.length > 0) {
        details.push({ index, errors });
      }
    });

    if (details.length > 0) {
      ctx.status = 400;
      ctx.body = { error: 'Ошибка валидации', details };
      return;
    }

    ctx.request.body = body.map((item) => normalize(item));
    await next();
  };
}

module.exports = { validateStudent, validateBatch };
