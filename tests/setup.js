const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = fs
  .readFileSync(path.join(__dirname, '.mongo-uri'), 'utf8')
  .trim();
process.env.MONGODB_DB = 'bbmo_01_23_test';
process.env.LOG_FORMAT = 'json';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '100000';
process.env.WS_ENABLED = 'false';
process.env.JWT_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.ACCESS_TOKEN_TTL = '15m';
process.env.REFRESH_TOKEN_TTL = '7d';
