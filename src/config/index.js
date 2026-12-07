const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

function list(value, fallback) {
  return String(value || fallback)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  wsPort: Number(process.env.WS_PORT || 3001),
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/bbmo_01_23',
  dbName: process.env.MONGODB_DB || 'bbmo_01_23',
  groupName: process.env.GROUP_NAME || 'ББМО-01-23',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
    accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
    refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  },
  corsOrigins: list(process.env.CORS_ORIGINS, 'http://localhost:3000'),
  rateLimit: {
    max: Number(process.env.RATE_LIMIT_MAX || 100),
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  },
  logLevel: process.env.LOG_LEVEL || 'info',
  logFormat: process.env.LOG_FORMAT || 'pretty',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
};

module.exports = config;
