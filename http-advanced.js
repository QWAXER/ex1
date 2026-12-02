const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const GROUP = '478';
const STUDENT = 'Филеня Кирилл Александрович';
const HTTP_PORT = Number(process.env.PORT) || 3000;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 3443;
const CACHE_TTL = 60 * 1000;
const MAX_BODY_SIZE = 1024 * 1024;

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const STORAGE_DIR = path.join(ROOT_DIR, 'storage');
const CERT_DIR = path.join(ROOT_DIR, 'certs');
const ACCESS_LOG = path.join(ROOT_DIR, 'access.log');
const STREAM_FILE = path.join(STORAGE_DIR, 'big-file.bin');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.bin': 'application/octet-stream'
};

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'date',
  'content-length',
  'x-cache'
]);

const startedAt = Date.now();
const metrics = {
  total: 0,
  byMethod: {},
  byStatus: {}
};
const cache = new Map();
const middlewares = [];
const routes = [];

let data = {
  group: GROUP,
  student: STUDENT,
  students: [
    { id: 1, name: 'Иван', group: GROUP },
    { id: 2, name: 'Мария', group: GROUP }
  ],
  version: 1,
  updatedAt: new Date().toISOString()
};

function formatTime(date) {
  const pad = (value) => String(value).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function writeAccessLog(request, statusCode) {
  const line = `[${formatTime(new Date())}] [${GROUP}] ${request.method} ${request.url} ${statusCode}`;

  console.log(line);
  fs.appendFile(ACCESS_LOG, line + '\n', () => {});
}

function recordMetrics(request, statusCode) {
  metrics.total += 1;
  metrics.byMethod[request.method] = (metrics.byMethod[request.method] || 0) + 1;
  metrics.byStatus[statusCode] = (metrics.byStatus[statusCode] || 0) + 1;
}

function sendHtml(request, response, statusCode, html) {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(html));
  response.writeHead(statusCode);
  response.end(request.method === 'HEAD' ? undefined : html);
}

function sendJson(request, response, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);

  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(body));
  response.writeHead(statusCode);
  response.end(request.method === 'HEAD' ? undefined : body);
}

function sendText(request, response, statusCode, text, contentType = 'text/plain; charset=utf-8') {
  response.setHeader('Content-Type', contentType);
  response.setHeader('Content-Length', Buffer.byteLength(text));
  response.writeHead(statusCode);
  response.end(request.method === 'HEAD' ? undefined : text);
}

function handleError(error, request, response) {
  console.error(`[ERROR] ${error.stack || error.message}`);

  if (response.headersSent) {
    response.end();
    return;
  }

  sendJson(request, response, 500, {
    error: 'Internal Server Error',
    message: error.message,
    group: GROUP
  });
}

function use(middleware) {
  middlewares.push(middleware);
}

function runMiddlewares(request, response) {
  let index = 0;

  const next = (error) => {
    if (response.writableEnded) {
      return;
    }

    if (error) {
      handleError(error, request, response);
      return;
    }

    const middleware = middlewares[index];

    if (!middleware) {
      sendJson(request, response, 404, {
        error: 'Not Found',
        message: `Маршрут ${request.method} ${request.url} не найден`
      });
      return;
    }

    index += 1;

    try {
      const result = middleware(request, response, next);

      if (result && typeof result.catch === 'function') {
        result.catch(next);
      }
    } catch (error) {
      next(error);
    }
  };

  next();
}

function route(method, matcher, handler) {
  routes.push({ method, matcher, handler });
}

function matchPath(matcher, pathname) {
  if (matcher instanceof RegExp) {
    return matcher.test(pathname);
  }

  return matcher === pathname;
}

use((request, response, next) => {
  const requestStartedAt = Date.now();

  response.setHeader('X-Group', GROUP);
  response.setHeader('X-Powered-By', 'Node.js');
  response.setHeader('X-Middleware', 'context,cache,router');

  const originalWriteHead = response.writeHead.bind(response);
  const originalEnd = response.end.bind(response);

  response.writeHead = (statusCode, statusMessage, headers) => {
    if (!response.headersSent) {
      response.setHeader('X-Response-Time', `${Date.now() - requestStartedAt}ms`);
    }

    return originalWriteHead(statusCode, statusMessage, headers);
  };

  response.end = (chunk, encoding, callback) => {
    if (!response.headersSent) {
      response.setHeader('X-Response-Time', `${Date.now() - requestStartedAt}ms`);
    }

    return originalEnd(chunk, encoding, callback);
  };

  response.on('finish', () => {
    recordMetrics(request, response.statusCode);
    writeAccessLog(request, response.statusCode);
  });

  const rawPath = (request.url || '/').split('?')[0];
  let decodedPath;

  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch (error) {
    sendJson(request, response, 400, { error: 'Bad Request', message: 'Некорректный URL' });
    return;
  }

  const segments = decodedPath.split(/[\\/]/);

  if (segments.includes('..')) {
    sendText(request, response, 403, '403 Forbidden');
    return;
  }

  request.pathname = decodedPath;
  request.searchParams = new URL(request.url, 'http://localhost').searchParams;
  next();
});

use((request, response, next) => {
  const skipCache = request.method !== 'GET'
    || request.url.startsWith('/metrics')
    || request.url.startsWith('/stream')
    || request.url.startsWith('/static')
    || request.headers['cache-control'] === 'no-cache';

  if (skipCache) {
    next();
    return;
  }

  const key = request.url;
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    response.setHeader('X-Cache', 'HIT');
    response.writeHead(cached.status, cached.headers);
    response.end(cached.body);
    return;
  }

  response.setHeader('X-Cache', 'MISS');
  response.setHeader('Cache-Control', 'max-age=60');

  const originalWriteHead = response.writeHead.bind(response);
  const originalEnd = response.end.bind(response);
  let statusCode = response.statusCode;

  response.writeHead = (code, statusMessage, headers) => {
    statusCode = code;
    return originalWriteHead(code, statusMessage, headers);
  };

  response.end = (chunk, encoding, callback) => {
    if (!response.writableEnded && statusCode === 200) {
      const body = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk || '');
      const headers = {};

      for (const [name, value] of Object.entries(response.getHeaders())) {
        if (!HOP_BY_HOP_HEADERS.has(name)) {
          headers[name] = value;
        }
      }

      cache.set(key, {
        status: statusCode,
        headers,
        body,
        expiresAt: Date.now() + CACHE_TTL
      });
    }

    return originalEnd(chunk, encoding, callback);
  };

  next();
});

function invalidateCache() {
  cache.clear();
  data.version += 1;
  data.updatedAt = new Date().toISOString();
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    request.on('data', (chunk) => {
      size += chunk.length;

      if (size > MAX_BODY_SIZE) {
        reject(new Error('Payload Too Large'));
        request.resume();
        return;
      }

      chunks.push(chunk);
    });

    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');

      if (!text) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(text));
      } catch (error) {
        reject(error);
      }
    });

    request.on('error', reject);
  });
}

function serveStatic(request, response) {
  const relative = request.pathname.replace(/^\/static\/?/, '') || 'index.html';
  const resolved = path.resolve(PUBLIC_DIR, relative);

  if (resolved !== PUBLIC_DIR && !resolved.startsWith(PUBLIC_DIR + path.sep)) {
    sendText(request, response, 403, '403 Forbidden');
    return;
  }

  if (relative.includes('\0')) {
    sendText(request, response, 403, '403 Forbidden');
    return;
  }

  let filePath = resolved;
  let stats;

  try {
    stats = fs.statSync(filePath);
  } catch (error) {
    sendText(request, response, 404, '404 Not Found');
    return;
  }

  if (stats.isDirectory()) {
    filePath = path.join(filePath, 'index.html');

    try {
      stats = fs.statSync(filePath);
    } catch (error) {
      sendText(request, response, 404, '404 Not Found');
      return;
    }
  }

  const extension = path.extname(filePath).toLowerCase();
  const etag = `"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`;
  const modifiedSince = request.headers['if-modified-since'];
  const noneMatch = request.headers['if-none-match'];

  response.setHeader('Content-Type', MIME_TYPES[extension] || 'application/octet-stream');
  response.setHeader('Cache-Control', 'max-age=60');
  response.setHeader('ETag', etag);
  response.setHeader('Last-Modified', stats.mtime.toUTCString());
  response.setHeader('Content-Length', stats.size);

  const notModifiedByEtag = noneMatch && noneMatch.split(',').map((value) => value.trim()).includes(etag);
  const notModifiedByDate = !noneMatch && modifiedSince
    && Date.parse(modifiedSince) >= Math.floor(stats.mtimeMs / 1000) * 1000;

  if (notModifiedByEtag || notModifiedByDate) {
    response.removeHeader('Content-Length');
    response.writeHead(304);
    response.end();
    return;
  }

  if (request.method === 'HEAD') {
    response.writeHead(200);
    response.end();
    return;
  }

  response.writeHead(200);
  const stream = fs.createReadStream(filePath);

  stream.on('error', (error) => {
    console.error(`[ERROR] Ошибка чтения файла: ${error.message}`);
    response.destroy();
  });

  stream.pipe(response);
}

function serveStream(request, response) {
  let stats;

  try {
    stats = fs.statSync(STREAM_FILE);
  } catch (error) {
    sendText(request, response, 404, '404 Not Found');
    return;
  }

  response.setHeader('Content-Type', 'application/octet-stream');
  response.setHeader('Content-Length', stats.size);
  response.setHeader('Content-Disposition', 'attachment; filename="big-file.bin"');
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'HEAD') {
    response.writeHead(200);
    response.end();
    return;
  }

  response.writeHead(200);

  const stream = fs.createReadStream(STREAM_FILE, { highWaterMark: 64 * 1024 });
  let sent = 0;
  let lastPercent = -1;

  stream.on('data', (chunk) => {
    sent += chunk.length;
    const percent = Math.floor((sent / stats.size) * 100);

    if (percent !== lastPercent && (percent % 10 === 0 || percent === 100)) {
      lastPercent = percent;
      console.log(`[STREAM] ${percent}% (${sent} / ${stats.size} байт)`);
    }
  });

  stream.on('error', (error) => {
    console.error(`[ERROR] Ошибка стриминга: ${error.message}`);
    response.destroy();
  });

  stream.pipe(response);
}

route('GET', '/', (request, response) => {
  if (request.socket.encrypted) {
    sendHtml(request, response, 200, `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8"><title>HTTPS</title></head>
<body>
  <h1>=== HTTPS работает! ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>Студент: ${STUDENT}</p>
</body>
</html>`);
    return;
  }

  sendHtml(request, response, 200, `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Лабораторная работа №20</title>
  <link rel="stylesheet" href="/static/style.css">
</head>
<body>
  <h1>=== Продвинутый HTTP-сервер ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>Студент: ${STUDENT}</p>
  <ul>
    <li><a href="/static/index.html">Статические файлы</a></li>
    <li><a href="/stream">Стриминг файла</a></li>
    <li><a href="/metrics">Метрики</a></li>
    <li><a href="/api/data">Данные с кэшированием</a></li>
  </ul>
  <p>HTTPS: <a href="https://localhost:${HTTPS_PORT}/">https://localhost:${HTTPS_PORT}/</a></p>
  <script src="/static/app.js"></script>
</body>
</html>`);
});

route('GET', '/middleware', (request, response) => {
  sendJson(request, response, 200, {
    group: GROUP,
    middleware: ['context', 'cache', 'router'],
    headers: {
      'X-Middleware': 'context,cache,router',
      'X-Cache': response.getHeader('X-Cache') || 'SKIP'
    }
  });
});

route('GET', '/metrics', (request, response) => {
  sendJson(request, response, 200, {
    group: GROUP,
    total: metrics.total,
    byMethod: metrics.byMethod,
    byStatus: metrics.byStatus,
    uptime: Math.floor((Date.now() - startedAt) / 1000),
    cacheSize: cache.size
  });
});

route('GET', '/api/data', (request, response) => {
  sendJson(request, response, 200, data);
});

route('POST', '/api/data', async (request, response) => {
  const body = await parseBody(request);

  data = {
    ...data,
    ...body,
    group: GROUP,
    students: Array.isArray(body.students) ? body.students : data.students
  };
  invalidateCache();

  sendJson(request, response, 200, {
    updated: true,
    version: data.version,
    data
  });
});

route('GET', '/static', serveStatic);
route('GET', /^\/static\//, serveStatic);
route('GET', '/stream', serveStream);
route('GET', '/secret.txt', (request, response) => {
  sendText(request, response, 403, '403 Forbidden');
});

route('GET', '/error', () => {
  throw new Error('Демонстрационная ошибка middleware');
});

use((request, response, next) => {
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  const matched = routes.find((item) => item.method === method && matchPath(item.matcher, request.pathname));

  if (!matched) {
    sendJson(request, response, 404, {
      error: 'Not Found',
      message: `Маршрут ${request.method} ${request.url} не найден`
    });
    return;
  }

  try {
    const result = matched.handler(request, response, next);

    if (result && typeof result.catch === 'function') {
      result.catch(next);
    }
  } catch (error) {
    next(error);
  }
});

function handleRequest(request, response) {
  runMiddlewares(request, response);
}

function ensureStorage() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });

  if (!fs.existsSync(STREAM_FILE)) {
    const size = 16 * 1024 * 1024;
    fs.writeFileSync(STREAM_FILE, Buffer.alloc(size, 'HTTP-478\n'));
    console.log(`[INFO] Создан файл для стриминга: ${STREAM_FILE} (${size} байт)`);
  }
}

ensureStorage();

const httpServer = http.createServer(handleRequest);
const httpsOptions = {
  key: fs.readFileSync(path.join(CERT_DIR, 'key.pem')),
  cert: fs.readFileSync(path.join(CERT_DIR, 'cert.pem'))
};
const httpsServer = https.createServer(httpsOptions, handleRequest);

for (const [name, server] of [['HTTP', httpServer], ['HTTPS', httpsServer]]) {
  server.on('error', (error) => {
    console.error(`[ERROR] ${name}-сервер: ${error.message}`);
  });

  server.on('clientError', (error, socket) => {
    console.error(`[ERROR] Некорректный запрос: ${error.message}`);

    if (socket.writable) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    }
  });
}

httpServer.listen(HTTP_PORT, () => {
  console.log(`[INFO] HTTP-сервер запущен на порту ${HTTP_PORT}`);
  console.log(`[INFO] Группа: ${GROUP}`);
});

httpsServer.listen(HTTPS_PORT, () => {
  console.log(`[INFO] HTTPS-сервер запущен на порту ${HTTPS_PORT}`);
  console.log(`[INFO] Группа: ${GROUP}`);
});

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log(`[INFO] Получен ${signal}. Корректное завершение работы...`);

  httpServer.close(() => {
    console.log('[INFO] HTTP-сервер остановлен');
  });

  httpsServer.close(() => {
    console.log('[INFO] HTTPS-сервер остановлен');
  });

  setTimeout(() => {
    console.log('[INFO] Серверы завершили работу');
    process.exit(0);
  }, 500);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
