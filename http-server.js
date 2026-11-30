const http = require('http');

const GROUP = '478';
const STUDENT = 'Филеня Кирилл Александрович';
const PORT = Number(process.env.PORT) || 3000;

function formatTime(date) {
  const pad = (value) => String(value).padStart(2, '0');

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('-') + ' ' + [
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join(':');
}

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }
    h1 { color: #1f4e79; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Powered-By': 'Node.js',
    'X-Group': GROUP
  });
  response.end(html);
}

const server = http.createServer((request, response) => {
  const startedAt = new Date();
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  response.on('finish', () => {
    console.log(`[${formatTime(startedAt)}] ${request.method} ${request.url} ${response.statusCode}`);
  });

  if (request.method === 'GET' && url.pathname === '/') {
    sendHtml(response, 200, page('Лабораторная работа №20', `
  <h1>=== Лабораторная работа №20 ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>Метод: ${request.method}</p>
  <p>URL: ${url.pathname}</p>`));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/about') {
    sendHtml(response, 200, page('О студенте', `
  <h1>=== О студенте ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>Студент: ${STUDENT}</p>`));
    return;
  }

  sendHtml(response, 404, page('404 Not Found', `
  <h1>=== 404 Not Found ===</h1>
  <p>Путь ${url.pathname} не найден</p>`));
});

server.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
  console.log(`Группа: ${GROUP}`);
});
