const { ValidationError } = require('../utils/errors');

function collectUnsafeKeys(value, path, errors) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectUnsafeKeys(item, `${path}[${index}]`, errors);
    });
    return;
  }

  if (value === null || typeof value !== 'object') {
    return;
  }

  for (const [key, nested] of Object.entries(value)) {
    const field = path ? `${path}.${key}` : key;

    if (key.startsWith('$') || key.includes('.')) {
      errors.push({ field, message: 'недопустимый ключ' });
      continue;
    }

    collectUnsafeKeys(nested, field, errors);
  }
}

async function sanitizeMiddleware(ctx, next) {
  const errors = [];

  collectUnsafeKeys(ctx.request.body, 'body', errors);
  collectUnsafeKeys(ctx.query, 'query', errors);

  if (errors.length > 0) {
    throw new ValidationError('Validation failed', errors);
  }

  await next();
}

module.exports = sanitizeMiddleware;
module.exports.collectUnsafeKeys = collectUnsafeKeys;
