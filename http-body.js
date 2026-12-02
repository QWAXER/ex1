const http = require('http');

const GROUP = '478';
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_SIZE = 1024 * 1024;

function formatTime(date) {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

function send(request, response, statusCode, contentType, body, size = 0) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');

  response.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': payload.length,
    'X-Powered-By': 'Node.js',
    'X-Group': GROUP
  });
  response.end(payload);

  console.log(`[${formatTime(new Date())}] ${request.method} ${request.url} ${statusCode} body=${size} bytes`);
}

function parseUrlEncoded(text) {
  const result = {};

  for (const [key, value] of new URLSearchParams(text)) {
    result[key] = value;
  }

  return result;
}

function parseMultipart(buffer, boundary) {
  const result = {};
  const parts = buffer.toString('binary').split(`--${boundary}`);

  for (const part of parts) {
    const separator = part.indexOf('\r\n\r\n');

    if (separator === -1) {
      continue;
    }

    const headers = part.slice(0, separator);
    const nameMatch = headers.match(/name="([^"]+)"/);

    if (!nameMatch) {
      continue;
    }

    const value = part.slice(separator + 4).replace(/\r\n$/, '');
    result[nameMatch[1]] = Buffer.from(value, 'binary').toString('utf8');
  }

  return result;
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let finished = false;

    request.on('data', (chunk) => {
      if (finished) {
        return;
      }

      size += chunk.length;

      if (size > MAX_BODY_SIZE) {
        finished = true;
        const error = new Error('Payload Too Large');
        error.code = 'PAYLOAD_TOO_LARGE';
        reject(error);
        request.resume();
        return;
      }

      chunks.push(chunk);
    });

    request.on('end', () => {
      if (finished) {
        return;
      }

      finished = true;
      resolve({
        buffer: Buffer.concat(chunks),
        size
      });
    });

    request.on('error', (error) => {
      if (finished) {
        return;
      }

      finished = true;
      reject(error);
    });
  });
}

async function handleEcho(request, response, body) {
  const contentType = (request.headers['content-type'] || 'application/octet-stream').toLowerCase();
  const text = body.buffer.toString('utf8');

  if (contentType.startsWith('application/json')) {
    let data;

    try {
      data = JSON.parse(text);
    } catch (error) {
      send(request, response, 400, 'application/json; charset=utf-8', JSON.stringify({
        error: 'Invalid JSON',
        message: error.message
      }), body.size);
      return;
    }

    const result = data && typeof data === 'object' && !Array.isArray(data)
      ? { ...data, group: GROUP }
      : { value: data, group: GROUP };

    send(request, response, 200, 'application/json; charset=utf-8', JSON.stringify(result, null, 2), body.size);
    return;
  }

  if (contentType.startsWith('application/x-www-form-urlencoded')) {
    const data = parseUrlEncoded(text);
    send(request, response, 200, 'application/json; charset=utf-8', JSON.stringify({
      ...data,
      group: GROUP
    }, null, 2), body.size);
    return;
  }

  if (contentType.startsWith('application/octet-stream')) {
    send(request, response, 200, contentType, body.buffer, body.size);
    return;
  }

  send(request, response, 200, contentType, text, body.size);
}

async function handleForm(request, response, body) {
  const contentType = (request.headers['content-type'] || '').toLowerCase();
  let data = {};

  if (contentType.startsWith('application/x-www-form-urlencoded')) {
    data = parseUrlEncoded(body.buffer.toString('utf8'));
  } else if (contentType.startsWith('multipart/form-data')) {
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/);

    if (!boundaryMatch) {
      send(request, response, 400, 'application/json; charset=utf-8', JSON.stringify({
        error: 'Bad Request',
        message: 'Не найден boundary'
      }), body.size);
      return;
    }

    data = parseMultipart(body.buffer, boundaryMatch[1] || boundaryMatch[2]);
  } else {
    send(request, response, 415, 'application/json; charset=utf-8', JSON.stringify({
      error: 'Unsupported Media Type',
      contentType
    }), body.size);
    return;
  }

  send(request, response, 200, 'application/json; charset=utf-8', JSON.stringify(data, null, 2), body.size);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'POST' && (url.pathname === '/echo' || url.pathname === '/form')) {
    try {
      const body = await readBody(request);

      if (url.pathname === '/echo') {
        await handleEcho(request, response, body);
      } else {
        await handleForm(request, response, body);
      }
    } catch (error) {
      if (error.code === 'PAYLOAD_TOO_LARGE') {
        send(request, response, 413, 'text/plain; charset=utf-8', '413 Payload Too Large', MAX_BODY_SIZE);
      } else {
        send(request, response, 500, 'text/plain; charset=utf-8', '500 Internal Server Error');
      }
    }

    return;
  }

  if (request.method === 'GET' && url.pathname === '/') {
    send(request, response, 200, 'text/html; charset=utf-8', `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8"><title>Чтение тела запроса</title></head>
<body>
  <h1>=== Лабораторная работа №20 ===</h1>
  <p>Группа: ${GROUP}</p>
  <p>POST /echo — эхо тела запроса</p>
  <p>POST /form — разбор form-data</p>
</body>
</html>`);
    return;
  }

  send(request, response, 404, 'text/plain; charset=utf-8', '404 Not Found');
});

server.listen(PORT, () => {
  console.log(`Сервер чтения тела запущен на порту ${PORT}`);
  console.log(`Группа: ${GROUP}`);
  console.log(`Максимальный размер тела: ${MAX_BODY_SIZE} байт`);
});
