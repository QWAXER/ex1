const WebSocket = require('ws');

const url = process.env.WS_URL || 'ws://localhost:3001';
const timeout = Number(process.env.WS_TIMEOUT || 20000);

console.log(`[WS] Подключение к ${url}`);

const socket = new WebSocket(url);

socket.on('open', () => {
  console.log('[WS] Соединение установлено');
});

socket.on('message', (data) => {
  console.log(`[WS] ${data.toString()}`);
});

socket.on('close', () => {
  console.log('[WS] Соединение закрыто');
  process.exit(0);
});

socket.on('error', (error) => {
  console.error(`[WS] Ошибка: ${error.message}`);
  process.exit(1);
});

setTimeout(() => {
  console.log('[WS] Таймаут ожидания, отключение');
  socket.close();
}, timeout);
