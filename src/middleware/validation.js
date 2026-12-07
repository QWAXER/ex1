const { ValidationError } = require('../utils/errors');

function validate(schema, source = 'body') {
  return async (ctx, next) => {
    const input = source === 'query' ? ctx.query : ctx.request[source];
    const { value, error } = schema.validate(input, {
      abortEarly: false,
      allowUnknown: false,
      convert: true,
    });

    if (error) {
      const details = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      throw new ValidationError('Validation failed', details);
    }

    if (source === 'body') {
      ctx.request.body = value;
    } else {
      ctx.state[source] = value;
    }

    await next();
  };
}

module.exports = { validate };
