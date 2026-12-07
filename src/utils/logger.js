const pino = require('pino');
const config = require('../config');

const usePretty = config.logFormat !== 'json';

const logger = pino({
  level: config.logLevel,
  base: { service: 'users-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(usePretty
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: false,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname,service',
          },
        },
      }
    : {}),
});

module.exports = logger;
