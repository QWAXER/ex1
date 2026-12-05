const Joi = require('joi');
const groupMiddleware = require('../../src/middleware/group');
const errorMiddleware = require('../../src/middleware/error');
const sanitizeMiddleware = require('../../src/middleware/sanitize');
const createRateLimit = require('../../src/middleware/rateLimit');
const { validate } = require('../../src/middleware/validation');
const {
  authMiddleware,
  requireRole,
  requireSelfOrRole,
} = require('../../src/middleware/auth');
const { normalizePath } = require('../../src/middleware/metrics');
const {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  getExpiresIn,
  getExpiresAt,
} = require('../../src/utils/jwt');
const { hashPassword, comparePassword } = require('../../src/utils/password');
const { sha256, requestId } = require('../../src/utils/crypto');
const { parseCsv, toCsv, escapeCell } = require('../../src/utils/csv');
const { sendMail } = require('../../src/utils/mailer');
const {
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../../src/utils/errors');

function createContext(overrides = {}) {
  return {
    method: 'GET',
    path: '/api/users',
    status: 200,
    body: undefined,
    ip: '127.0.0.1',
    headers: {},
    set: jest.fn(),
    get: jest.fn((name) => overrides.headers?.[name]),
    app: { emit: jest.fn() },
    ...overrides,
  };
}

describe('groupMiddleware', () => {
  it('устанавливает X-Group', async () => {
    const ctx = createContext();
    const next = jest.fn();
    await groupMiddleware(ctx, next);
    expect(ctx.set).toHaveBeenCalledWith(
      'X-Group',
      encodeURIComponent('ББМО-01-23')
    );
    expect(next).toHaveBeenCalled();
  });
});

describe('errorMiddleware', () => {
  it('формирует ответ для ValidationError', async () => {
    const ctx = createContext();
    const error = new ValidationError('Validation failed', [
      { field: 'name', message: 'минимум 2 символа' },
    ]);
    await errorMiddleware(ctx, async () => {
      throw error;
    });

    expect(ctx.status).toBe(400);
    expect(ctx.body.error).toBe('Validation failed');
    expect(ctx.body.details).toHaveLength(1);
  });

  it('скрывает детали внутренней ошибки', async () => {
    const ctx = createContext();
    await errorMiddleware(ctx, async () => {
      throw new Error('boom');
    });

    expect(ctx.status).toBe(500);
    expect(ctx.body.error).toBe('Internal server error');
  });

  it('возвращает 404 для неизвестного маршрута', async () => {
    const ctx = createContext({ status: 404, body: undefined });
    await errorMiddleware(ctx, async () => {});
    expect(ctx.status).toBe(404);
    expect(ctx.body.error).toBe('Not found');
  });
});

describe('sanitizeMiddleware', () => {
  it('блокирует NoSQL-ключи', async () => {
    const ctx = createContext({
      request: { body: { email: { $ne: null } } },
      query: {},
    });

    await expect(sanitizeMiddleware(ctx, jest.fn())).rejects.toBeInstanceOf(
      ValidationError
    );
  });

  it('пропускает безопасное тело', async () => {
    const ctx = createContext({
      request: { body: { name: 'Иван', nested: [{ ok: true }] } },
      query: { page: '1' },
    });
    const next = jest.fn();

    await sanitizeMiddleware(ctx, next);
    expect(next).toHaveBeenCalled();
  });
});

describe('validation middleware', () => {
  const schema = Joi.object({ name: Joi.string().min(2).required() });

  it('подменяет тело валидированными данными', async () => {
    const ctx = createContext({ request: { body: { name: 'Иван' } } });
    const next = jest.fn();

    await validate(schema)(ctx, next);

    expect(ctx.request.body.name).toBe('Иван');
    expect(next).toHaveBeenCalled();
  });

  it('выбрасывает ValidationError с деталями', async () => {
    const ctx = createContext({ request: { body: { name: 'И' } } });

    await expect(validate(schema)(ctx, jest.fn())).rejects.toBeInstanceOf(
      ValidationError
    );
  });
});

describe('rate limiting', () => {
  it('блокирует запросы сверх лимита', async () => {
    createRateLimit.reset();
    const middleware = createRateLimit({ max: 2, windowMs: 60000 });
    const ctx = createContext();
    const next = jest.fn();

    await middleware(ctx, next);
    await middleware(ctx, next);
    expect(next).toHaveBeenCalledTimes(2);

    await middleware(ctx, next);
    expect(ctx.status).toBe(429);
    expect(ctx.body.error).toBe('Too many requests');
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('auth middleware', () => {
  const user = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    email: 'ivan@example.com',
    role: 'user',
  };

  it('требует заголовок Authorization', async () => {
    const ctx = createContext();
    await expect(authMiddleware(ctx, jest.fn())).rejects.toBeInstanceOf(
      UnauthorizedError
    );
  });

  it('отклоняет неверный токен', async () => {
    const ctx = createContext({ headers: { Authorization: 'Bearer broken' } });
    await expect(authMiddleware(ctx, jest.fn())).rejects.toBeInstanceOf(
      UnauthorizedError
    );
  });

  it('внедряет ctx.user', async () => {
    const token = signAccessToken(user);
    const ctx = createContext({ headers: { Authorization: `Bearer ${token}` } });
    const next = jest.fn();

    await authMiddleware(ctx, next);

    expect(ctx.user.userId).toBe('507f1f77bcf86cd799439011');
    expect(next).toHaveBeenCalled();
  });

  it('проверяет роль', async () => {
    const ctx = createContext({ user: { role: 'user' } });
    await expect(requireRole('admin')(ctx, jest.fn())).rejects.toBeInstanceOf(
      ForbiddenError
    );

    const adminCtx = createContext({ user: { role: 'admin' } });
    const next = jest.fn();
    await requireRole('admin')(adminCtx, next);
    expect(next).toHaveBeenCalled();
  });

  it('разрешает владельцу или администратору', async () => {
    const ownerCtx = createContext({
      user: { userId: '1', role: 'user' },
      params: { id: '1' },
    });
    const next = jest.fn();
    await requireSelfOrRole('admin')(ownerCtx, next);
    expect(next).toHaveBeenCalled();

    const otherCtx = createContext({
      user: { userId: '1', role: 'user' },
      params: { id: '2' },
    });
    await expect(
      requireSelfOrRole('admin')(otherCtx, jest.fn())
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('JWT и пароли', () => {
  const user = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    email: 'ivan@example.com',
    role: 'admin',
  };

  it('подписывает и проверяет access token', () => {
    const token = signAccessToken(user);
    const payload = verifyAccessToken(token);
    expect(payload.userId).toBe('507f1f77bcf86cd799439011');
    expect(payload.type).toBe('access');
    expect(getExpiresIn(token)).toBeGreaterThan(0);
    expect(getExpiresAt(token)).toBeInstanceOf(Date);
  });

  it('подписывает и проверяет refresh token', () => {
    const token = signRefreshToken(user);
    const payload = verifyRefreshToken(token);
    expect(payload.type).toBe('refresh');
  });

  it('хэширует и сравнивает пароль', async () => {
    const hash = await hashPassword('secret123');
    expect(hash).not.toBe('secret123');
    await expect(comparePassword('secret123', hash)).resolves.toBe(true);
    await expect(comparePassword('wrong', hash)).resolves.toBe(false);
  });
});

describe('утилиты', () => {
  it('считает sha256 и генерирует UUID', () => {
    expect(sha256('abc')).toHaveLength(64);
    expect(requestId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('экранирует и разбирает CSV', () => {
    expect(escapeCell('a,b')).toBe('"a,b"');
    expect(toCsv([{ name: 'Иван' }], [{ key: 'name', title: 'name' }])).toContain('Иван');
    expect(
      parseCsv('name,email\n"Иван, Петров",ivan@example.com\n')
    ).toEqual([{ name: 'Иван, Петров', email: 'ivan@example.com' }]);
  });

  it('нормализует путь метрик', () => {
    expect(normalizePath('/api/users/507f1f77bcf86cd799439011')).toBe(
      '/api/users/:id'
    );
  });

  it('отправляет письмо через jsonTransport', async () => {
    const info = await sendMail({
      to: 'ivan@example.com',
      subject: 'Тест',
      text: 'Привет',
    });
    expect(info.messageId).toBeTruthy();
  });

  it('создаёт классы ошибок с нужными статусами', () => {
    expect(new AppError('x').status).toBe(500);
    expect(new ValidationError().status).toBe(400);
    expect(new UnauthorizedError().status).toBe(401);
    expect(new ForbiddenError().status).toBe(403);
    expect(new NotFoundError().status).toBe(404);
    expect(new ConflictError().status).toBe(409);
  });
});
