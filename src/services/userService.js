const User = require('../models/user');
const { hashPassword } = require('../utils/password');
const { toCsv } = require('../utils/csv');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const { sendMail } = require('../utils/mailer');
const logger = require('../utils/logger');
const events = require('../events');

const CSV_COLUMNS = [
  { key: '_id', title: '_id' },
  { key: 'name', title: 'name' },
  { key: 'email', title: 'email' },
  { key: 'group_name', title: 'group_name' },
  { key: 'age', title: 'age' },
  { key: 'course', title: 'course' },
  { key: 'role', title: 'role' },
  { key: 'created_at', title: 'created_at' },
];

function publicUser(user) {
  if (!user) {
    return null;
  }

  return {
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    group_name: user.group_name,
    age: user.age,
    course: user.course,
    role: user.role,
    avatar: user.avatar || null,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function sendEmail(email, subject) {
  sendMail({
    to: email,
    subject,
    text: `Здравствуйте! Это уведомление от REST API (${subject}).`,
  }).catch((error) => {
    logger.error({ err: error, email }, '[SERVICE] Не удалось отправить письмо');
  });
}

async function list(options = {}) {
  const result = await User.findAll(options);
  return { ...result, data: result.data.map(publicUser) };
}

async function get(id) {
  const user = await User.findById(id);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return publicUser(user);
}

async function create(data, actor = null) {
  const email = User.normalizeEmail(data.email);
  const existing = await User.findByEmail(email, { includeDeleted: true });

  if (existing) {
    logger.warn({ email }, '[SERVICE] Email уже существует');
    throw new ConflictError('Email already exists');
  }

  logger.info({ email }, '[SERVICE] Создание пользователя');
  const doc = { ...data, email };
  const role = actor && actor.role === 'admin' && data.role ? data.role : 'user';
  doc.role = role;

  if (doc.password) {
    doc.password_hash = await hashPassword(doc.password);
    delete doc.password;
  }

  const user = await User.create(doc);
  logger.info({ userId: user._id.toString(), email }, '[MODEL] insertOne');
  sendEmail(email, 'Добро пожаловать');
  events.emit('user:created', publicUser(user));

  return publicUser(user);
}

async function update(id, data, actor = null) {
  const existing = await User.findById(id);
  if (!existing) {
    throw new NotFoundError('User not found');
  }

  const changes = { ...data };

  if (changes.email) {
    const email = User.normalizeEmail(changes.email);
    if (email !== existing.email) {
      const duplicate = await User.findByEmail(email, { includeDeleted: true });
      if (duplicate) {
        throw new ConflictError('Email already exists');
      }
    }
    changes.email = email;
  }

  if (changes.password) {
    changes.password_hash = await hashPassword(changes.password);
    delete changes.password;
  }

  if (changes.role && (!actor || actor.role !== 'admin')) {
    delete changes.role;
  }

  const user = await User.update(id, changes);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  logger.info({ userId: id }, '[SERVICE] Пользователь обновлён');
  events.emit('user:updated', publicUser(user));

  return publicUser(user);
}

async function remove(id, actor = null) {
  const user = await User.delete(id);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  logger.info({ userId: id, actor: actor ? actor.id : null }, '[SERVICE] Пользователь удалён');
  events.emit('user:deleted', publicUser(user));

  return publicUser(user);
}

async function search(query, limit = 20) {
  const result = await User.search(query, limit);
  return {
    found: result.total,
    data: result.data.map((user) => ({
      ...publicUser(user),
      score: Number(Number(user.score || 0).toFixed(2)),
    })),
  };
}

async function stats() {
  return User.stats();
}

async function exportAll() {
  const users = await User.exportAll();
  return users.map(publicUser);
}

async function exportCsv() {
  const users = await User.exportAll();
  return toCsv(users.map(publicUser), CSV_COLUMNS);
}

async function importUsers(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('Validation failed', [
      { field: 'body', message: 'ожидается непустой массив пользователей' },
    ]);
  }

  const emails = new Set();

  for (const item of items) {
    User.validate(item);
    const email = User.normalizeEmail(item.email);
    if (emails.has(email)) {
      throw new ConflictError('Email already exists');
    }
    emails.add(email);

    const existing = await User.findByEmail(email, { includeDeleted: true });
    if (existing) {
      throw new ConflictError('Email already exists');
    }
  }

  const created = [];

  for (const item of items) {
    const doc = { ...item };
    if (doc.password) {
      doc.password_hash = await hashPassword(doc.password);
      delete doc.password;
    }
    const user = await User.create(doc);
    created.push(publicUser(user));
    events.emit('user:created', publicUser(user));
  }

  logger.info({ count: created.length }, '[SERVICE] Импорт пользователей');
  return created;
}

module.exports = {
  publicUser,
  sendEmail,
  list,
  get,
  create,
  update,
  remove,
  search,
  stats,
  exportAll,
  exportCsv,
  importUsers,
};
