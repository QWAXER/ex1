const config = require('../config');
const pkg = require('../../package.json');

const errorResponse = {
  type: 'object',
  properties: {
    error: { type: 'string' },
    status: { type: 'integer' },
    details: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          message: { type: 'string' },
        },
      },
    },
  },
};

const userSchema = {
  type: 'object',
  properties: {
    _id: { type: 'string', example: '665f1c2e8f1b3a5d9c7e4b21' },
    name: { type: 'string', example: 'Иван Петров' },
    email: { type: 'string', format: 'email', example: 'ivan@example.com' },
    group_name: { type: 'string', example: 'ББМО-01-23' },
    age: { type: 'integer', example: 20 },
    course: { type: 'integer', example: 2 },
    role: { type: 'string', enum: ['user', 'admin', 'moderator'] },
    avatar: { type: 'string', nullable: true },
    created_at: { type: 'string', format: 'date-time' },
    updated_at: { type: 'string', format: 'date-time' },
  },
};

const userInputSchema = {
  type: 'object',
  required: ['name', 'email', 'group_name', 'age'],
  properties: {
    name: { type: 'string', minLength: 2, maxLength: 100, example: 'Иван Петров' },
    email: { type: 'string', format: 'email', example: 'ivan@example.com' },
    group_name: { type: 'string', pattern: '^ББМО-\\d{2}-\\d{2}$', example: 'ББМО-01-23' },
    age: { type: 'integer', minimum: 16, maximum: 100, example: 20 },
    course: { type: 'integer', minimum: 1, maximum: 4, example: 2 },
    password: { type: 'string', minLength: 6, example: 'secret123' },
    role: { type: 'string', enum: ['user', 'admin', 'moderator'] },
  },
};

const authResponse = {
  type: 'object',
  properties: {
    data: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        email: { type: 'string' },
        role: { type: 'string' },
      },
    },
    accessToken: { type: 'string' },
    refreshToken: { type: 'string' },
    expiresIn: { type: 'integer', example: 900 },
  },
};

const paginationSchema = {
  type: 'object',
  properties: {
    total: { type: 'integer' },
    page: { type: 'integer' },
    limit: { type: 'integer' },
    pages: { type: 'integer' },
  },
};

const idParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
  example: '665f1c2e8f1b3a5d9c7e4b21',
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Users API — лабораторная работа №24',
    version: pkg.version,
    description: `REST API для работы с пользователями на Koa.js и MongoDB. Автор: ${pkg.author}. Группа: ${config.groupName}.`,
  },
  servers: [{ url: `http://localhost:${config.port}`, description: 'Локальный сервер' }],
  tags: [
    { name: 'Users', description: 'Операции с пользователями' },
    { name: 'Auth', description: 'Регистрация, вход и JWT' },
    { name: 'Admin', description: 'Административные операции' },
    { name: 'Monitoring', description: 'Healthcheck и метрики' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      User: userSchema,
      UserInput: userInputSchema,
      Error: errorResponse,
      Pagination: paginationSchema,
      AuthResponse: authResponse,
    },
  },
  paths: {
    '/api/users': {
      get: {
        tags: ['Users'],
        summary: 'Список пользователей',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
          { name: 'group_name', in: 'query', schema: { type: 'string', example: 'ББМО-01-23' } },
          { name: 'course', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 4 } },
          { name: 'age_min', in: 'query', schema: { type: 'integer', minimum: 16, maximum: 100 } },
          { name: 'age_max', in: 'query', schema: { type: 'integer', minimum: 16, maximum: 100 } },
          { name: 'sort', in: 'query', schema: { type: 'string', example: '-created_at' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['user', 'admin', 'moderator'] } },
        ],
        responses: {
          200: {
            description: 'Список пользователей',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                    pagination: { $ref: '#/components/schemas/Pagination' },
                  },
                },
              },
            },
          },
          400: { description: 'Ошибка валидации', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Создать пользователя',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/UserInput' } } },
        },
        responses: {
          201: { description: 'Пользователь создан', content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } } } },
          400: { description: 'Ошибка валидации', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          401: { description: 'Требуется токен', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          409: { description: 'Email уже существует', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Получить пользователя по ID',
        parameters: [idParameter],
        responses: {
          200: { description: 'Пользователь', content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } } } },
          404: { description: 'Не найдено', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
      put: {
        tags: ['Users'],
        summary: 'Обновить пользователя (владелец или admin)',
        security: [{ bearerAuth: [] }],
        parameters: [idParameter],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/UserInput' } } },
        },
        responses: {
          200: { description: 'Обновлено', content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } } } },
          400: { description: 'Ошибка валидации' },
          401: { description: 'Требуется токен' },
          403: { description: 'Недостаточно прав' },
          404: { description: 'Не найдено' },
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Удалить пользователя (soft delete, владелец или admin)',
        security: [{ bearerAuth: [] }],
        parameters: [idParameter],
        responses: {
          200: { description: 'Удалено', content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } } } },
          401: { description: 'Требуется токен' },
          403: { description: 'Недостаточно прав' },
          404: { description: 'Не найдено' },
        },
      },
    },
    '/api/users/search': {
      get: {
        tags: ['Users'],
        summary: 'Полнотекстовый поиск по имени и email',
        parameters: [
          { name: 'q', in: 'query', required: true, schema: { type: 'string' }, example: 'Иван' },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          200: {
            description: 'Результаты поиска',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    found: { type: 'integer' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                  },
                },
              },
            },
          },
          400: { description: 'Ошибка валидации' },
        },
      },
    },
    '/api/users/stats': {
      get: {
        tags: ['Users'],
        summary: 'Статистика по пользователям',
        responses: {
          200: {
            description: 'Агрегированная статистика',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer' },
                    averageAge: { type: 'number' },
                    byGroup: { type: 'object', additionalProperties: { type: 'integer' } },
                    byCourse: { type: 'object', additionalProperties: { type: 'integer' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/users/export': {
      get: {
        tags: ['Users'],
        summary: 'Экспорт пользователей в CSV или JSON',
        parameters: [
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['csv', 'json'], default: 'csv' } },
        ],
        responses: {
          200: { description: 'Файл экспорта' },
        },
      },
    },
    '/api/users/import': {
      post: {
        tags: ['Users'],
        summary: 'Импорт пользователей из JSON или CSV',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'array', items: { $ref: '#/components/schemas/UserInput' } },
            },
            'text/csv': { schema: { type: 'string' } },
          },
        },
        responses: {
          201: { description: 'Импортировано' },
          400: { description: 'Ошибка валидации' },
          401: { description: 'Требуется токен' },
          409: { description: 'Email уже существует' },
        },
      },
    },
    '/api/users/{id}/avatar': {
      post: {
        tags: ['Users'],
        summary: 'Загрузка аватара',
        security: [{ bearerAuth: [] }],
        parameters: [idParameter],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { avatar: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: {
          201: { description: 'Аватар загружен' },
          400: { description: 'Файл не передан или неверный формат' },
          401: { description: 'Требуется токен' },
          403: { description: 'Недостаточно прав' },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Регистрация пользователя',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Иван Петров' },
                  email: { type: 'string', format: 'email', example: 'ivan@example.com' },
                  password: { type: 'string', minLength: 6, example: 'secret123' },
                  group_name: { type: 'string', example: 'ББМО-01-23' },
                  age: { type: 'integer', example: 20 },
                  course: { type: 'integer', example: 2 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Зарегистрирован', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
          400: { description: 'Ошибка валидации' },
          409: { description: 'Email уже существует' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Вход и получение JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Токены', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
          401: { description: 'Неверные учётные данные' },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Обновление access token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Новые токены', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
          401: { description: 'Недействительный refresh token' },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Выход и отзыв refresh token',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Выход выполнен' },
          401: { description: 'Требуется токен' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Текущий пользователь',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Профиль', content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } } } } },
          401: { description: 'Требуется токен' },
        },
      },
    },
    '/api/admin/users': {
      get: {
        tags: ['Admin'],
        summary: 'Список пользователей (только admin)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Список' },
          401: { description: 'Требуется токен' },
          403: { description: 'Только для admin' },
        },
      },
    },
    '/health': {
      get: {
        tags: ['Monitoring'],
        summary: 'Healthcheck',
        responses: { 200: { description: 'Сервер и БД доступны' }, 503: { description: 'БД недоступна' } },
      },
    },
    '/ready': {
      get: {
        tags: ['Monitoring'],
        summary: 'Readiness probe',
        responses: { 200: { description: 'Готов принимать запросы' }, 503: { description: 'Не готов' } },
      },
    },
    '/metrics': {
      get: {
        tags: ['Monitoring'],
        summary: 'Prometheus-метрики',
        responses: { 200: { description: 'Метрики в формате Prometheus' } },
      },
    },
  },
};
