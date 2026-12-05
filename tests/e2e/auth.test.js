const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { app } = require('../../app');
const User = require('../../src/models/user');
const { getDb } = require('../../src/db');
const { hashPassword } = require('../../src/utils/password');
const {
  prepareDatabase,
  teardownDatabase,
} = require('../helpers');

const api = () => request(app.callback());

const registration = {
  name: 'Иван Петров',
  email: 'ivan@example.com',
  password: 'secret123',
  group_name: 'ББМО-01-23',
  age: 20,
  course: 2,
};

beforeAll(async () => {
  await prepareDatabase();
});

afterAll(async () => {
  await teardownDatabase();
});

beforeEach(async () => {
  await getDb().collection('users').deleteMany({});
});

async function register(payload = registration) {
  return api().post('/api/auth/register').send(payload);
}

describe('POST /api/auth/register', () => {
  it('регистрирует пользователя и возвращает JWT', async () => {
    const response = await register();

    expect(response.status).toBe(201);
    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.refreshToken).toBeTruthy();
    expect(response.body.data.role).toBe('user');

    const stored = await User.findByEmail(registration.email);
    expect(stored.password_hash).not.toBe(registration.password);
    expect(stored.password_hash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare(registration.password, stored.password_hash)).toBe(true);
  });

  it('возвращает 409 при повторной регистрации', async () => {
    await register();
    const response = await register();

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('Email already exists');
  });

  it('валидирует входные данные', async () => {
    const response = await api()
      .post('/api/auth/register')
      .send({ name: 'И', email: 'bad', password: '123' });

    expect(response.status).toBe(400);
    expect(response.body.details.length).toBeGreaterThan(0);
  });
});

describe('POST /api/auth/login', () => {
  it('возвращает 401 для неверного пароля без деталей', async () => {
    await register();
    const response = await api()
      .post('/api/auth/login')
      .send({ email: registration.email, password: 'wrong' });

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Invalid credentials');
    expect(response.body.details).toBeUndefined();
  });

  it('возвращает токены для верных данных', async () => {
    await register();
    const response = await api()
      .post('/api/auth/login')
      .send({ email: registration.email, password: registration.password });

    expect(response.status).toBe(200);
    expect(response.body.expiresIn).toBe(900);
    expect(response.body.accessToken).toBeTruthy();
  });
});

describe('защищённые маршруты', () => {
  it('возвращает 401 без токена', async () => {
    const response = await api().get('/api/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Unauthorized');
  });

  it('возвращает профиль по access token', async () => {
    const registered = await register();
    const response = await api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${registered.body.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.email).toBe(registration.email);
  });

  it('возвращает 401 для истёкшего токена с подсказкой обновить', async () => {
    const registered = await register();
    const token = jwt.sign(
      {
        userId: registered.body.data.userId,
        email: registration.email,
        role: 'user',
        type: 'access',
      },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '-1s' }
    );

    const response = await api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Token expired, please refresh');
  });
});

describe('POST /api/auth/refresh и logout', () => {
  it('обновляет токены и отзывает старый refresh token', async () => {
    const registered = await register();

    const refreshed = await api()
      .post('/api/auth/refresh')
      .send({ refreshToken: registered.body.refreshToken });

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTruthy();

    const oldToken = await api()
      .post('/api/auth/refresh')
      .send({ refreshToken: registered.body.refreshToken });

    expect(oldToken.status).toBe(401);

    const newToken = await api()
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshed.body.refreshToken });

    expect(newToken.status).toBe(200);
  });

  it('отзывает refresh token при выходе', async () => {
    const registered = await register();

    const logout = await api()
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${registered.body.accessToken}`);

    expect(logout.status).toBe(200);

    const refreshed = await api()
      .post('/api/auth/refresh')
      .send({ refreshToken: registered.body.refreshToken });

    expect(refreshed.status).toBe(401);
  });
});

describe('роли', () => {
  it('возвращает 403 обычному пользователю на админском маршруте', async () => {
    const registered = await register();

    const response = await api()
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${registered.body.accessToken}`);

    expect(response.status).toBe(403);
    expect(response.body.error).toContain('admin');
  });

  it('разрешает доступ администратору', async () => {
    await User.create({
      name: 'Администратор',
      email: 'admin@example.com',
      group_name: 'ББМО-01-23',
      age: 30,
      course: 4,
      role: 'admin',
      password_hash: await hashPassword('admin123'),
    });

    const login = await api()
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'admin123' });

    const response = await api()
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
  });
});
