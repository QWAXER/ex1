const http = require('http');

const GROUP = '478';
const PORT = Number(process.env.PORT) || 3000;

function log(request, statusCode) {
  const time = new Date().toISOString();
  console.log(`[${time}] ${request.method} ${request.url} ${statusCode}`);
}

function applyCommonHeaders(response) {
  response.setHeader('X-Powered-By', 'Node.js');
  response.setHeader('X-Group', GROUP);
  response.setHeader('Cache-Control', 'no-cache');
}

function sendJson(request, response, statusCode, payload) {
  applyCommonHeaders(response);
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.writeHead(statusCode);
  response.end(JSON.stringify(payload, null, 2));
  log(request, statusCode);
}

function sendHtml(request, response, statusCode, html) {
  applyCommonHeaders(response);
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.writeHead(statusCode);
  response.end(html);
  log(request, statusCode);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'GET' && url.pathname === '/headers') {
    sendJson(request, response, 200, {
      headers: request.headers,
      method: request.method,
      url: request.url,
      httpVersion: request.httpVersion
    });
    return;
  }

  if ((request.method === 'GET' || request.method === 'HEAD') && url.pathname === '/headers/set') {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('X-Powered-By', 'Node.js');
    response.setHeader('X-Group', GROUP);
    response.setHeader('Cache-Control', 'no-cache');
    response.setHeader('X-Temporary', 'to-be-removed');

    const temporaryValue = response.getHeader('X-Temporary');
    const hasTemporary = response.hasHeader('X-Temporary');
    response.removeHeader('X-Temporary');
    const stillHasTemporary = response.hasHeader('X-Temporary');

    const html = `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8"><title>Заголовки установлены</title></head>
<body>
  <h1>=== Заголовки ответа ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>X-Temporary до удаления: ${temporaryValue}</p>
  <p>hasHeader до удаления: ${hasTemporary}</p>
  <p>hasHeader после удаления: ${stillHasTemporary}</p>
</body>
</html>`;

    response.writeHead(200);
    response.end(request.method === 'HEAD' ? undefined : html);
    log(request, 200);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/headers/check') {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('X-Group', GROUP);

    sendJson(request, response, 200, {
      hasContentType: response.hasHeader('content-type'),
      hasXGroup: response.hasHeader('x-group'),
      hasUnknown: response.hasHeader('x-unknown')
    });
    return;
  }

  sendJson(request, response, 404, {
    error: 'Not Found',
    path: url.pathname
  });
});

server.listen(PORT, () => {
  console.log(`Сервер заголовков запущен на порту ${PORT}`);
  console.log(`Группа: ${GROUP}`);
});
