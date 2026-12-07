const { WebSocketServer } = require('ws');
const metrics = require('./middleware/metrics');

function createWebSocketServer(port) {
  const wss = new WebSocketServer({ port });

  wss.on('connection', (socket) => {
    metrics.state.wsClients = wss.clients.size;
    console.log(`[WS] Клиент подключен (всего: ${metrics.state.wsClients})`);

    socket.send(
      JSON.stringify({
        type: 'welcome',
        message: 'Подписка на изменения коллекции students активна',
        at: new Date().toISOString(),
      })
    );

    socket.on('close', () => {
      metrics.state.wsClients = wss.clients.size;
      console.log(`[WS] Клиент отключен (всего: ${metrics.state.wsClients})`);
    });
  });

  wss.on('listening', () => {
    console.log(`[WS] WebSocket-сервер слушает порт ${port}`);
  });

  function broadcast(event) {
    const message = JSON.stringify(event);

    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(message);
      }
    }
  }

  return { wss, broadcast };
}

module.exports = { createWebSocketServer };
