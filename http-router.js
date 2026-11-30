const http = require('http');

const GROUP = '478';
const PORT = Number(process.env.PORT) || 3000;

const students = [
  { id: 1, name: 'Иван', group: GROUP },
  { id: 2, name: 'Мария', group: GROUP }
];

const users = [
  { id: 1, name: 'Иван' },
  { id: 2, name: 'Мария' }
];

const posts = [
  { userId: 1, postId: 10, title: 'Первый пост' },
  { userId: 1, postId: 11, title: 'Второй пост' },
  { userId: 2, postId: 20, title: 'Пост Марии' }
];

let nextStudentId = 3;

function compilePattern(pattern) {
  const keys = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      if (!segment.startsWith(':')) {
        return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }

      keys.push(segment.slice(1));
      return '([^/]+)';
    })
    .join('/');

  return {
    regexp: new RegExp(`^${source}/?$`),
    keys
  };
}

function addRoute(method, pattern, handler) {
  const { regexp, keys } = compilePattern(pattern);
  routes.push({ method, pattern, regexp, keys, handler });
}

function matchRoute(route, pathname) {
  const match = route.regexp.exec(pathname);

  if (!match) {
    return null;
  }

  const params = {};

  route.keys.forEach((key, index) => {
    params[key] = decodeURIComponent(match[index + 1]);
  });

  return params;
}

const routes = [];

function sendJson(request, response, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload, null, 2);

  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Powered-By': 'Node.js',
    'X-Group': GROUP,
    ...extraHeaders
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    request.on('data', (chunk) => {
      size += chunk.length;

      if (size > 1024 * 1024) {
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

addRoute('GET', '/', (request, response, params, url) => {
  sendJson(request, response, 200, {
    group: GROUP,
    lab: 'Лабораторная работа №20',
    routes: routes.map((route) => `${route.method} ${route.pattern}`)
  });
});

addRoute('GET', '/users/:id', (request, response, params) => {
  const user = users.find((item) => item.id === Number(params.id));

  if (!user) {
    sendJson(request, response, 404, { error: 'Not Found', message: 'Пользователь не найден' });
    return;
  }

  sendJson(request, response, 200, user);
});

addRoute('GET', '/users/:userId/posts/:postId', (request, response, params) => {
  const post = posts.find(
    (item) => item.userId === Number(params.userId) && item.postId === Number(params.postId)
  );

  if (!post) {
    sendJson(request, response, 404, { error: 'Not Found', message: 'Пост не найден' });
    return;
  }

  sendJson(request, response, 200, post);
});

addRoute('GET', '/search', (request, response, params, url) => {
  const query = Object.fromEntries(url.searchParams.entries());
  const q = query.q || '';
  const limit = Number(query.limit) || 10;

  sendJson(request, response, 200, {
    q,
    limit,
    query,
    group: GROUP
  });
});

addRoute('GET', '/api/students', (request, response, params, url) => {
  const group = url.searchParams.get('group');
  const result = group ? students.filter((student) => student.group === group) : students;

  sendJson(request, response, 200, result);
});

addRoute('GET', '/api/students/:id', (request, response, params) => {
  const student = students.find((item) => item.id === Number(params.id));

  if (!student) {
    sendJson(request, response, 404, { error: 'Not Found', message: 'Студент не найден' });
    return;
  }

  sendJson(request, response, 200, student);
});

addRoute('POST', '/api/students', async (request, response) => {
  try {
    const data = await readJson(request);
    const student = {
      id: nextStudentId,
      name: data.name || 'Без имени',
      group: data.group || GROUP
    };

    nextStudentId += 1;
    students.push(student);
    sendJson(request, response, 201, student);
  } catch (error) {
    sendJson(request, response, 400, { error: 'Bad Request', message: error.message });
  }
});

addRoute('PUT', '/api/students/:id', async (request, response, params) => {
  try {
    const data = await readJson(request);
    const student = students.find((item) => item.id === Number(params.id));

    if (!student) {
      sendJson(request, response, 404, { error: 'Not Found', message: 'Студент не найден' });
      return;
    }

    if (typeof data.name === 'string') {
      student.name = data.name;
    }

    if (typeof data.group === 'string') {
      student.group = data.group;
    }

    sendJson(request, response, 200, student);
  } catch (error) {
    sendJson(request, response, 400, { error: 'Bad Request', message: error.message });
  }
});

addRoute('DELETE', '/api/students/:id', (request, response, params) => {
  const index = students.findIndex((item) => item.id === Number(params.id));

  if (index === -1) {
    sendJson(request, response, 404, { error: 'Not Found', message: 'Студент не найден' });
    return;
  }

  students.splice(index, 1);
  sendJson(request, response, 200, { deleted: true, id: Number(params.id) });
});

const server = http.createServer(async (request, response) => {
  const startedAt = new Date();
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  response.on('finish', () => {
    const time = startedAt.toISOString().replace('T', ' ').slice(0, 19);
    console.log(`[${time}] [${GROUP}] ${request.method} ${request.url} ${response.statusCode}`);
  });

  const matchedRoutes = routes
    .map((route) => ({ route, params: matchRoute(route, pathname) }))
    .filter((item) => item.params !== null);

  if (matchedRoutes.length === 0) {
    sendJson(request, response, 404, {
      error: 'Not Found',
      message: `Маршрут ${request.method} ${pathname} не найден`
    });
    return;
  }

  const matched = matchedRoutes.find((item) => item.route.method === request.method);

  if (!matched) {
    const allowed = [...new Set(matchedRoutes.map((item) => item.route.method))].join(', ');
    sendJson(request, response, 405, {
      error: 'Method Not Allowed',
      message: `Метод ${request.method} не поддерживается для ${pathname}`,
      allowed
    }, { Allow: allowed });
    return;
  }

  try {
    await matched.route.handler(request, response, matched.params, url);
  } catch (error) {
    sendJson(request, response, 500, { error: 'Internal Server Error', message: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`Сервер маршрутизации запущен на порту ${PORT}`);
  console.log(`Группа: ${GROUP}`);
});
