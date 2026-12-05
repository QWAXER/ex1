const { WebSocketServer, WebSocket } = require('ws');
const config = require('./config');
const { getDb } = require('./db');
const logger = require('./utils/logger');

let wss = null;
let stream = null;

function broadcast(payload) {
  if (!wss) {
    return;
  }

  const message = JSON.stringify(payload);

  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

function startChangeStream() {
  const collection = getDb().collection('users');

  stream = collection.watch([], { fullDocument: 'updateLookup' });

  stream.on('change', (change) => {
    broadcast({
      type: change.operationType,
      documentId: change.documentKey && change.documentKey._id
        ? String(change.documentKey._id)
        : null,
      document: change.fullDocument || null,
      at: new Date().toISOString(),
    });
  });

  stream.on('error', (error) => {
    logger.error({ err: error }, 'Ошибка Change Stream');
  });

  logger.info('Change Stream на коллекции users запущен');
}

function createWebSocketServer(options = {}) {
  const port = options.port || config.wsPort;

  wss = new WebSocketServer({ port });

  wss.on('connection', (socket) => {
    socket.send(
      JSON.stringify({
        type: 'welcome',
        message: 'Подписка на изменения коллекции users активна',
        group: config.groupName,
        at: new Date().toISOString(),
      })
    );
  });

  wss.on('listening', () => {
    logger.info({ port }, 'WebSocket-сервер запущен');
  });

  wss.on('error', (error) => {
    logger.error({ err: error }, 'Ошибка WebSocket-сервера');
  });

  if (options.watch !== false) {
    startChangeStream();
  }

  return wss;
}

async function closeWebSocketServer() {
  if (stream) {
    try {
      await stream.close();
    } catch (error) {
      logger.warn({ err: error }, 'Не удалось закрыть Change Stream');
    }
    stream = null;
  }

  if (wss) {
    await new Promise((resolve) => {
      wss.close(() => resolve());
    });
    wss = null;
  }
}

module.exports = {
  createWebSocketServer,
  closeWebSocketServer,
  broadcast,
};
