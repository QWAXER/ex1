const User = require('../models/user');
const config = require('../config');
const { hashPassword, comparePassword } = require('../utils/password');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  getExpiresIn,
  getExpiresAt,
} = require('../utils/jwt');
const { sha256 } = require('../utils/crypto');
const { ConflictError, UnauthorizedError, NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');
const events = require('../events');
const { publicUser, sendEmail } = require('./userService');

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await User.setRefreshToken(
    user._id,
    sha256(refreshToken),
    getExpiresAt(refreshToken)
  );

  return {
    accessToken,
    refreshToken,
    expiresIn: getExpiresIn(accessToken),
  };
}

async function register(data, ip) {
  const email = User.normalizeEmail(data.email);
  const existing = await User.findByEmail(email, { includeDeleted: true });

  if (existing) {
    logger.warn({ email, ip }, '[AUTH] Регистрация: email уже существует');
    throw new ConflictError('Email already exists');
  }

  const user = await User.create({
    name: data.name,
    email,
    group_name: data.group_name || config.groupName,
    age: data.age === undefined ? 18 : data.age,
    course: data.course === undefined ? 1 : data.course,
    role: 'user',
    password_hash: await hashPassword(data.password),
  });

  const tokens = await issueTokens(user);
  logger.info({ userId: user._id.toString(), email, ip }, '[AUTH] Регистрация выполнена');
  sendEmail(email, 'Регистрация');
  events.emit('user:created', publicUser(user));

  return {
    data: { userId: user._id.toString(), email: user.email, role: user.role },
    ...tokens,
  };
}

async function login(email, password, ip) {
  const normalized = User.normalizeEmail(email);
  const user = await User.findByEmail(normalized);

  if (!user || !user.password_hash) {
    logger.warn({ email: normalized, ip }, '[AUTH] Неудачная попытка входа');
    throw new UnauthorizedError('Invalid credentials');
  }

  const valid = await comparePassword(password, user.password_hash);

  if (!valid) {
    logger.warn({ email: normalized, ip }, '[AUTH] Неудачная попытка входа');
    throw new UnauthorizedError('Invalid credentials');
  }

  const tokens = await issueTokens(user);
  logger.info({ userId: user._id.toString(), email: normalized, ip }, '[AUTH] Успешный вход');

  return {
    data: { userId: user._id.toString(), email: user.email, role: user.role },
    ...tokens,
  };
}

async function refresh(refreshToken, ip) {
  let payload;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError'
        ? 'Refresh token expired, please login again'
        : 'Invalid refresh token';
    logger.warn({ ip }, `[AUTH] ${message}`);
    throw new UnauthorizedError(message);
  }

  if (payload.type !== 'refresh') {
    throw new UnauthorizedError('Invalid refresh token');
  }

  const user = await User.findById(payload.userId);

  if (!user || !user.refresh_token_hash) {
    throw new UnauthorizedError('Refresh token revoked');
  }

  if (user.refresh_token_hash !== sha256(refreshToken)) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  if (user.refresh_token_expires_at && user.refresh_token_expires_at < new Date()) {
    throw new UnauthorizedError('Refresh token expired, please login again');
  }

  const tokens = await issueTokens(user);
  logger.info({ userId: user._id.toString(), ip }, '[AUTH] Токен обновлён');

  return {
    data: { userId: user._id.toString(), email: user.email, role: user.role },
    ...tokens,
  };
}

async function logout(userId, ip) {
  await User.clearRefreshToken(userId);
  logger.info({ userId, ip }, '[AUTH] Выход выполнен');
  return { data: { loggedOut: true } };
}

async function me(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return publicUser(user);
}

module.exports = { register, login, refresh, logout, me, issueTokens };
