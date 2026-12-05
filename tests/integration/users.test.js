const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { app } = require('../../app');
const User = require('../../src/models/user');
const { getDb } = require('../../src/db');
const { hashPassword } = require('../../src/utils/password');
const {
  prepareDatabase,
  teardownDatabase,
} = require('../helpers');

const api = () => request(app.callback());

let adminId;
let adminToken;
let userId;
let userToken;

function userPayload(index, overrides = {}) {
  return {
    name: `Тестовый Пользователь ${index}`,
    email: `test-${index}@example.com`,
    group_name: 'ББМО-01-23',
    age: 18 + (index % 5),
    course: 1 + (index % 4),
    ...overrides,
  };
}

async function login(email, password) {
  const response = await api().post('/api/auth/login').send({ email, password });
  return response.body.accessToken;
}

beforeAll(async () => {
  await prepareDatabase();

  const admin = await User.create({
    name: 'Администратор',
    email: 'admin@example.com',
    group_name: 'ББМО-01-23',
    age: 30,
    course: 4,
    role: 'admin',
    password_hash: await hashPassword('admin123'),
  });

  const user = await User.create({
    name: 'Обычный Пользователь',
    email: 'user@example.com',
    group_name: 'ББМО-01-23',
    age: 20,
    course: 2,
    role: 'user',
    password_hash: await hashPassword('user123'),
  });

  adminId = admin._id.toString();
  userId = user._id.toString();
  adminToken = await login('admin@example.com', 'admin123');
  userToken = await login('user@example.com', 'user123');
});

afterAll(async () => {
  await teardownDatabase();
});

beforeEach(async () => {
  await getDb().collection('users').deleteMany({
    email: { $nin: ['admin@example.com', 'user@example.com'] },
  });
});

describe('GET /api/users', () => {
  it('возвращает список, пагинацию и X-Group', async () => {
    const response = await api().get('/api/users');

    expect(response.status).toBe(200);
    expect(decodeURIComponent(response.headers['x-group'])).toBe('ББМО-01-23');
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.pagination).toEqual(
      expect.objectContaining({ page: 1, limit: 10 })
    );
  });

  it('поддерживает пагинацию, фильтрацию и сортировку', async () => {
    for (let index = 1; index <= 12; index += 1) {
      await User.create(userPayload(index, {
        group_name: index % 2 === 0 ? 'ББМО-02-23' : 'ББМО-01-23',
        age: 18 + index,
      }));
    }

    const page = await api().get('/api/users?page=2&limit=5&sort=-age');
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(5);
    expect(page.body.pagination.page).toBe(2);
    expect(page.body.pagination.total).toBe(14);
    expect(page.body.pagination.pages).toBe(3);

    const filtered = await api()
      .get('/api/users')
      .query({ group_name: 'ББМО-02-23', course: 2 });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.every((item) => item.group_name === 'ББМО-02-23')).toBe(true);
  });

  it('валидирует query-параметры', async () => {
    const response = await api().get('/api/users?page=0&limit=1000&sort=unknown');
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(response.body.details.length).toBeGreaterThan(0);
  });
});

describe('POST /api/users', () => {
  it('требует авторизацию', async () => {
    const response = await api().post('/api/users').send(userPayload(1));
    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Unauthorized');
  });

  it('создаёт пользователя', async () => {
    const response = await api()
      .post('/api/users')
      .set('Authorization', `Bearer ${userToken}`)
      .send(userPayload(1));

    expect(response.status).toBe(201);
    expect(response.body.data.email).toBe('test-1@example.com');
    expect(response.body.data.role).toBe('user');
    expect(response.body.data.password_hash).toBeUndefined();
  });

  it('возвращает 409 при дубликате email', async () => {
    await api()
      .post('/api/users')
      .set('Authorization', `Bearer ${userToken}`)
      .send(userPayload(2));

    const response = await api()
      .post('/api/users')
      .set('Authorization', `Bearer ${userToken}`)
      .send(userPayload(2));

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('Email already exists');
  });

  it('возвращает 400 с деталями валидации', async () => {
    const response = await api()
      .post('/api/users')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'П', email: 'invalid' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'name' }),
        expect.objectContaining({ field: 'email' }),
      ])
    );
  });

  it('блокирует NoSQL-инъекции', async () => {
    const response = await api()
      .post('/api/users')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ ...userPayload(3), email: { $ne: null } });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
  });
});

describe('GET /api/users/:id', () => {
  it('возвращает пользователя', async () => {
    const response = await api().get(`/api/users/${userId}`);
    expect(response.status).toBe(200);
    expect(response.body.data.email).toBe('user@example.com');
  });

  it('возвращает 404 для неизвестного id', async () => {
    const response = await api().get('/api/users/999');
    expect(response.status).toBe(404);
    expect(response.body.error).toBe('User not found');
  });
});

describe('PUT и DELETE /api/users/:id', () => {
  it('позволяет владельцу обновить профиль', async () => {
    const registered = await api()
      .post('/api/auth/register')
      .send({ ...userPayload(4), password: 'secret123' });

    const response = await api()
      .put(`/api/users/${registered.body.data.userId}`)
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .send({ name: 'Обновлённое Имя' });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe('Обновлённое Имя');
  });

  it('запрещает обновлять чужой профиль', async () => {
    const response = await api()
      .put(`/api/users/${adminId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Взлом' });

    expect(response.status).toBe(403);
  });

  it('позволяет владельцу удалить профиль и скрывает его из выдачи', async () => {
    const registered = await api()
      .post('/api/auth/register')
      .send({ ...userPayload(5), password: 'secret123' });

    const removed = await api()
      .delete(`/api/users/${registered.body.data.userId}`)
      .set('Authorization', `Bearer ${registered.body.accessToken}`);

    expect(removed.status).toBe(200);
    expect(removed.body.data._id).toBe(registered.body.data.userId);

    const after = await api().get(`/api/users/${registered.body.data.userId}`);
    expect(after.status).toBe(404);
  });
});

describe('поиск и статистика', () => {
  it('находит пользователей по текстовому индексу', async () => {
    await User.create(userPayload(10, { name: 'Иван Иванов', email: 'ivan.ivanov@example.com' }));
    await User.create(userPayload(11, { name: 'Мария Петрова', email: 'maria@example.com' }));

    const response = await api()
      .get('/api/users/search')
      .query({ q: 'Иван' });
    expect(response.status).toBe(200);
    expect(response.body.found).toBeGreaterThanOrEqual(1);
    expect(response.body.data[0].name).toContain('Иван');
  });

  it('возвращает статистику агрегации', async () => {
    const response = await api().get('/api/users/stats');
    expect(response.status).toBe(200);
    expect(response.body.total).toBeGreaterThanOrEqual(2);
    expect(typeof response.body.averageAge).toBe('number');
    expect(response.body.byGroup).toEqual(expect.any(Object));
    expect(response.body.byCourse).toEqual(expect.any(Object));
  });
});

describe('экспорт и импорт', () => {
  it('экспортирует CSV и JSON', async () => {
    const csv = await api().get('/api/users/export?format=csv');
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('name,email');

    const json = await api().get('/api/users/export?format=json');
    expect(json.status).toBe(200);
    expect(Array.isArray(json.body)).toBe(true);
  });

  it('импортирует JSON-массив', async () => {
    const response = await api()
      .post('/api/users/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send([userPayload(20), userPayload(21)]);

    expect(response.status).toBe(201);
    expect(response.body.imported).toBe(2);
  });

  it('импортирует CSV', async () => {
    const csv = 'name,email,group_name,age\nИван CSV,ivan.csv@example.com,ББМО-01-23,20\n';
    const response = await api()
      .post('/api/users/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'text/csv')
      .send(csv);

    expect(response.status).toBe(201);
    expect(response.body.imported).toBe(1);
  });
});

describe('роли и административные маршруты', () => {
  it('разрешает admin и запрещает user', async () => {
    const adminResponse = await api()
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminResponse.status).toBe(200);

    const userResponse = await api()
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userResponse.status).toBe(403);
    expect(userResponse.body.error).toContain('admin');
  });
});

describe('аватар, health и metrics', () => {
  it('загружает аватар', async () => {
    const response = await api()
      .post(`/api/users/${userId}/avatar`)
      .set('Authorization', `Bearer ${userToken}`)
      .attach('avatar', Buffer.from('89504e470d0a1a0a', 'hex'), 'avatar.png');

    expect(response.status).toBe(201);
    expect(response.body.data.avatar).toMatch(/^\/uploads\/avatars\//);

    const filePath = path.join(
      process.cwd(),
      response.body.data.avatar.replace(/^\//, '')
    );
    expect(fs.existsSync(filePath)).toBe(true);
    fs.unlinkSync(filePath);
  });

  it('возвращает health, ready и metrics', async () => {
    const health = await api().get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.db).toBe('connected');

    const ready = await api().get('/ready');
    expect(ready.status).toBe(200);

    const metrics = await api().get('/metrics');
    expect(metrics.status).toBe(200);
    expect(metrics.text).toContain('http_requests_total');
  });

  it('возвращает 404 для неизвестного маршрута', async () => {
    const response = await api().get('/api/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Not found');
  });
});
