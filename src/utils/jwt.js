const { randomUUID } = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');

function signAccessToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      type: 'access',
    },
    config.jwt.secret,
    { algorithm: 'HS256', expiresIn: config.jwt.accessTtl }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      type: 'refresh',
    },
    config.jwt.refreshSecret,
    { algorithm: 'HS256', expiresIn: config.jwt.refreshTtl, jwtid: randomUUID() }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
}

function verifyRefreshToken(token) {
  return jwt.verify(token, config.jwt.refreshSecret, { algorithms: ['HS256'] });
}

function getExpiresIn(token) {
  const decoded = jwt.decode(token);
  return decoded.exp - decoded.iat;
}

function getExpiresAt(token) {
  const decoded = jwt.decode(token);
  return new Date(decoded.exp * 1000);
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  getExpiresIn,
  getExpiresAt,
};
