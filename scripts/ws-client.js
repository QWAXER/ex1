const WebSocket = require('ws');
const config = require('../src/config');

const timeout = Number(process.env.WS_TIMEOUT || 30000);
const url = `ws://localhost:${config.wsPort}`;

console.log(`[WS] Подключение к ${url}`);

const socket = new WebSocket(url);
let timer = null;

socket.on('open', () => {
  console.log('[WS] Соединение установлено');

  timer = setTimeout(() => {
    console.log('[WS] Время ожидания истекло, закрываем соединение');
    socket.close();
  }, timeout);
});

socket.on('message', (data) => {
  console.log(`[WS] ${data.toString()}`);
});

socket.on('error', (error) => {
  console.error(`[WS] Ошибка: ${error.message}`);
  process.exitCode = 1;
});

socket.on('close', () => {
  if (timer) {
    clearTimeout(timer);
  }
  console.log('[WS] Соединение закрыто');
});
