jest.mock('../../src/models/user', () => ({
  normalizeEmail: jest.fn((email) => String(email).trim().toLowerCase()),
  validate: jest.fn(),
  findByEmail: jest.fn(),
  create: jest.fn(),
  findAll: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  search: jest.fn(),
  stats: jest.fn(),
  exportAll: jest.fn(),
}));

jest.mock('../../src/utils/password', () => ({
  hashPassword: jest.fn().mockResolvedValue('hashed-password'),
}));

jest.mock('../../src/utils/mailer', () => ({
  sendMail: jest.fn().mockResolvedValue({ messageId: 'test' }),
}));

jest.mock('../../src/events', () => ({ emit: jest.fn() }));

const User = require('../../src/models/user');
const { hashPassword } = require('../../src/utils/password');
const { sendMail } = require('../../src/utils/mailer');
const events = require('../../src/events');
const service = require('../../src/services/userService');
const {
  ConflictError,
  NotFoundError,
  ValidationError,
} = require('../../src/utils/errors');

const base = {
  name: 'Иван Петров',
  email: 'Ivan@Example.com',
  group_name: 'ББМО-01-23',
  age: 20,
  course: 2,
};

function doc(overrides = {}) {
  return {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    name: 'Иван Петров',
    email: 'ivan@example.com',
    group_name: 'ББМО-01-23',
    age: 20,
    course: 2,
    role: 'user',
    avatar: null,
    created_at: new Date('2024-01-01'),
    updated_at: new Date('2024-01-01'),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('userService.create', () => {
  it('отклоняет дубликат email', async () => {
    User.findByEmail.mockResolvedValue(doc());

    await expect(service.create(base)).rejects.toBeInstanceOf(ConflictError);
    expect(User.create).not.toHaveBeenCalled();
  });

  it('создаёт пользователя и отправляет уведомление', async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => doc({ ...data, _id: 'new-id' }));

    const result = await service.create(base);
    await new Promise((resolve) => setImmediate(resolve));

    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ivan@example.com', role: 'user' })
    );
    expect(result.email).toBe('ivan@example.com');
    expect(sendMail).toHaveBeenCalled();
    expect(events.emit).toHaveBeenCalledWith('user:created', expect.any(Object));
  });

  it('разрешает администратору назначить роль', async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => doc({ ...data, _id: 'new-id' }));

    await service.create({ ...base, role: 'admin' }, { role: 'admin' });

    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'admin' })
    );
  });

  it('хэширует пароль и удаляет открытый пароль', async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => doc({ ...data, _id: 'new-id' }));

    await service.create({ ...base, password: 'secret123' });

    expect(hashPassword).toHaveBeenCalledWith('secret123');
    const payload = User.create.mock.calls[0][0];
    expect(payload.password).toBeUndefined();
    expect(payload.password_hash).toBe('hashed-password');
  });
});

describe('userService.list и get', () => {
  it('возвращает список без служебных полей', async () => {
    User.findAll.mockResolvedValue({
      data: [doc({ password_hash: 'secret', refresh_token_hash: 'token' })],
      total: 1,
      page: 1,
      limit: 10,
      pages: 1,
    });

    const result = await service.list({ page: 1 });

    expect(result.data[0].password_hash).toBeUndefined();
    expect(result.data[0].refresh_token_hash).toBeUndefined();
    expect(result.total).toBe(1);
  });

  it('выбрасывает NotFound для неизвестного id', async () => {
    User.findById.mockResolvedValue(null);
    await expect(service.get('507f1f77bcf86cd799439011')).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});

describe('userService.update', () => {
  it('выбрасывает NotFound', async () => {
    User.findById.mockResolvedValue(null);
    await expect(service.update('id', { name: 'Новое' })).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  it('проверяет уникальность нового email', async () => {
    User.findById.mockResolvedValue(doc());
    User.findByEmail.mockResolvedValue(doc({ _id: 'other' }));

    await expect(
      service.update('507f1f77bcf86cd799439011', { email: 'other@example.com' })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('не позволяет обычному пользователю менять роль', async () => {
    User.findById.mockResolvedValue(doc());
    User.update.mockResolvedValue(doc({ name: 'Новое имя' }));

    await service.update('507f1f77bcf86cd799439011', { name: 'Новое имя', role: 'admin' }, { role: 'user' });

    const changes = User.update.mock.calls[0][1];
    expect(changes.role).toBeUndefined();
  });

  it('хэширует новый пароль', async () => {
    User.findById.mockResolvedValue(doc());
    User.update.mockResolvedValue(doc());

    await service.update('507f1f77bcf86cd799439011', { password: 'newsecret' });

    expect(hashPassword).toHaveBeenCalledWith('newsecret');
    expect(User.update.mock.calls[0][1].password).toBeUndefined();
    expect(User.update.mock.calls[0][1].password_hash).toBe('hashed-password');
  });
});

describe('userService.remove', () => {
  it('выбрасывает NotFound', async () => {
    User.delete.mockResolvedValue(null);
    await expect(service.remove('id')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('удаляет и публикует событие', async () => {
    User.delete.mockResolvedValue(doc());

    const result = await service.remove('507f1f77bcf86cd799439011');

    expect(result._id).toBe('507f1f77bcf86cd799439011');
    expect(events.emit).toHaveBeenCalledWith('user:deleted', expect.any(Object));
  });
});

describe('userService.search и stats', () => {
  it('возвращает релевантность с округлением', async () => {
    User.search.mockResolvedValue({
      data: [doc({ score: 1.234 })],
      total: 1,
    });

    const result = await service.search('Иван', 5);

    expect(result.found).toBe(1);
    expect(result.data[0].score).toBe(1.23);
  });

  it('возвращает статистику', async () => {
    const stats = { total: 2, averageAge: 20, byGroup: {}, byCourse: {} };
    User.stats.mockResolvedValue(stats);

    await expect(service.stats()).resolves.toEqual(stats);
  });
});

describe('userService.export и import', () => {
  it('экспортирует CSV', async () => {
    User.exportAll.mockResolvedValue([doc()]);

    const csv = await service.exportCsv();

    expect(csv).toContain('_id,name,email');
    expect(csv).toContain('Иван Петров');
  });

  it('экспортирует JSON-совместимый массив', async () => {
    User.exportAll.mockResolvedValue([doc()]);
    const users = await service.exportAll();
    expect(users[0].email).toBe('ivan@example.com');
  });

  it('требует непустой массив', async () => {
    await expect(service.importUsers([])).rejects.toBeInstanceOf(ValidationError);
  });

  it('отклоняет дубликаты внутри пакета', async () => {
    User.findByEmail.mockResolvedValue(null);

    await expect(
      service.importUsers([
        { ...base, email: 'same@example.com' },
        { ...base, email: 'SAME@example.com' },
      ])
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('импортирует валидный пакет', async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => doc({ ...data, _id: 'new-id' }));

    const created = await service.importUsers([base, { ...base, email: 'second@example.com' }]);

    expect(created).toHaveLength(2);
    expect(User.create).toHaveBeenCalledTimes(2);
  });
});
