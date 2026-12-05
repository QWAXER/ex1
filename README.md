# Лабораторная работа № 24

REST API для работы с пользователями на **Koa.js** и **MongoDB**.

- Автор: **Филеня Кирилл Александрович**
- Группа: **478**
- Учебная группа в API: **ББМО-01-23**
- Ветка: **users-api**

## Что реализовано

| Задание | Содержание |
| --- | --- |
| 1. Базовый уровень | Koa-сервер, подключение к MongoDB, CRUD `/api/users`, валидация, централизованная обработка ошибок, заголовок `X-Group` |
| 2. Средний уровень | Слои `models` → `services` → `controllers`, middleware `db`, `error`, `logger`, `validation`, Joi, имитация email-уведомлений |
| 3. Продвинутый уровень | Пагинация, фильтрация, сортировка, полнотекстовый поиск, статистика через агрегацию, экспорт CSV/JSON |
| 4. Сложный уровень | JWT (access + refresh), bcrypt, роли `user`/`admin`/`moderator`, Helmet, CORS, rate limiting, защита от NoSQL-инъекций, логирование входов |
| 5. Экспертный уровень | Swagger UI, Jest + Supertest, покрытие, GitHub Actions, Docker, Prometheus-метрики, health/ready, WebSocket, загрузка аватаров, импорт/экспорт, soft delete |

## Структура проекта

```text
app.js
src/
  config/            конфигурация из .env
  controllers/       HTTP-слой
  db.js              подключение к MongoDB и индексы
  docs/              OpenAPI-спецификация
  events.js          события приложения
  metrics.js         Prometheus-метрики, health и ready
  middleware/        db, error, logger, validation, auth, rateLimit, sanitize, upload
  models/user.js     модель User и работа с MongoDB
  routes/            users, auth, admin, docs
  services/          бизнес-логика userService и authService
  utils/             jwt, password, csv, mailer, logger, errors
  validation/        Joi-схемы
  websocket.js       WebSocket + Change Stream
migrations/          миграции коллекции users
scripts/             init-db, seed, migrate, ws-client, demo-changes, rate-limit-demo
tests/               unit, integration, e2e
.github/workflows/   CI/CD
Dockerfile
docker-compose.yml
```

## Запуск локально

### 1. MongoDB

Нужна MongoDB с replica set (для Change Stream и WebSocket-уведомлений).

Если MongoDB не установлена, можно поднять локальный replica set из уже скачанного бинарника `mongodb-memory-server`:

```cmd
npm run db:start
```

Скрипт слушает `127.0.0.1:27017`, поднимает replica set `rs0` и сохраняет данные в `.mongo/dev-data`. Для этого варианта в `.env` укажите URI без авторизации:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/bbmo_01_23?replicaSet=rs0
```

Если используется установленная MongoDB с авторизацией, пример запуска:

```cmd
mongod --dbpath .mongo\data --port 27017 --replSet rs0 --bind_ip 127.0.0.1 --auth --keyFile .mongo\keyfile
```

Инициализация replica set выполняется один раз:

```cmd
mongosh --eval "rs.initiate()"
```

### 2. Переменные окружения

Скопируйте `.env.example` в `.env` и при необходимости измените значения:

```env
PORT=3000
WS_PORT=3001
MONGODB_URI=mongodb://student:student@localhost:27017/bbmo_01_23?authSource=admin&replicaSet=rs0
MONGODB_DB=bbmo_01_23
GROUP_NAME=ББМО-01-23
JWT_SECRET=...
JWT_REFRESH_SECRET=...
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW_MS=60000
```

### 3. Установка и запуск

```cmd
npm install
npm run init-db
npm run seed
npm start
```

После запуска:

- API: `http://localhost:3000/api/users`
- Swagger UI: `http://localhost:3000/api-docs`
- Health: `http://localhost:3000/health`
- Ready: `http://localhost:3000/ready`
- Metrics: `http://localhost:3000/metrics`
- WebSocket: `ws://localhost:3001`

`npm run init-db` создаёт администратора `admin@example.com` с паролем `admin123`.
`npm run seed` добавляет 100 демонстрационных пользователей.

## Основные эндпоинты

| Метод | Маршрут | Доступ | Назначение |
| --- | --- | --- | --- |
| GET | `/api/users` | публичный | Список с пагинацией, фильтрами и сортировкой |
| GET | `/api/users/:id` | публичный | Пользователь по ID |
| POST | `/api/users` | JWT | Создание |
| PUT | `/api/users/:id` | владелец или admin | Обновление |
| DELETE | `/api/users/:id` | владелец или admin | Soft delete |
| GET | `/api/users/search?q=...` | публичный | Полнотекстовый поиск |
| GET | `/api/users/stats` | публичный | Статистика агрегации |
| GET | `/api/users/export?format=csv\|json` | публичный | Экспорт |
| POST | `/api/users/import` | JWT | Импорт JSON или CSV |
| POST | `/api/users/:id/avatar` | владелец или admin | Загрузка аватара |
| POST | `/api/auth/register` | публичный | Регистрация |
| POST | `/api/auth/login` | публичный | Вход, выдача JWT |
| POST | `/api/auth/refresh` | публичный | Обновление токена |
| POST | `/api/auth/logout` | JWT | Выход |
| GET | `/api/auth/me` | JWT | Текущий пользователь |
| GET | `/api/admin/users` | admin | Список для администратора |

Все ответы содержат заголовок `X-Group`. Так как HTTP-заголовки допускают только ASCII, кириллическое название группы передаётся в URL-кодированном виде:

```text
X-Group: %D0%91%D0%91%D0%9C%D0%9E-01-23
```

После `decodeURIComponent` значение равно `ББМО-01-23`.

## Примеры запросов

### Список с пагинацией

```cmd
curl.exe "http://localhost:3000/api/users?page=1&limit=5&sort=-age"
```

### Фильтрация

```cmd
curl.exe "http://localhost:3000/api/users?group_name=ББМО-01-23&course=2&age_min=18&age_max=25"
```

### Поиск

```cmd
curl.exe "http://localhost:3000/api/users/search?q=Иван"
```

### Статистика

```cmd
curl.exe "http://localhost:3000/api/users/stats"
```

### Регистрация

```cmd
curl.exe -X POST "http://localhost:3000/api/auth/register" -H "Content-Type: application/json" -d "{\"name\":\"Иван Петров\",\"email\":\"ivan@example.com\",\"password\":\"secret123\",\"group_name\":\"ББМО-01-23\",\"age\":20}"
```

### Вход

```cmd
curl.exe -X POST "http://localhost:3000/api/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"ivan@example.com\",\"password\":\"secret123\"}"
```

### Защищённое создание

```cmd
curl.exe -X POST "http://localhost:3000/api/users" -H "Content-Type: application/json" -H "Authorization: Bearer <ACCESS_TOKEN>" -d "{\"name\":\"Пётр Иванов\",\"email\":\"petr@example.com\",\"group_name\":\"ББМО-01-23\",\"age\":21,\"course\":2}"
```

### Экспорт CSV

```cmd
curl.exe -o users.csv "http://localhost:3000/api/users/export?format=csv"
```

### Импорт JSON

```cmd
curl.exe -X POST "http://localhost:3000/api/users/import" -H "Content-Type: application/json" -H "Authorization: Bearer <ACCESS_TOKEN>" --data-binary "@users.json"
```

## Аутентификация и роли

- Access token живёт 15 минут, refresh token — 7 дней.
- Payload: `{ userId, email, role, type }`, подпись HS256.
- Пароли хранятся только в виде bcrypt-хэша (10 раундов).
- Refresh token хранится в БД в виде SHA-256 хэша и отзывается при logout.
- `POST/PUT/DELETE /api/users/*` требуют JWT.
- `GET /api/admin/users` доступен только роли `admin`.
- `DELETE /api/users/:id` и `PUT /api/users/:id` доступны администратору или владельцу.
- При истёкшем access token возвращается `401` с текстом `Token expired, please refresh`.

## Безопасность

- `koa-helmet` — заголовки безопасности.
- `@koa/cors` — белый список источников из `CORS_ORIGINS`.
- Rate limiting — 100 запросов в минуту на IP (настраивается через `.env`).
- Защита от NoSQL-инъекций — запрет ключей, начинающихся с `$`, и ключей с точкой.
- Joi-валидация тела и query-параметров.
- Логирование запросов и попыток входа через `pino`.

## Тесты и покрытие

```cmd
npm test
npm run test:coverage
npm run lint
```

Тесты разделены на:

- `tests/unit` — сервисы и middleware с моками;
- `tests/integration` — REST API через Supertest с реальной MongoDB;
- `tests/e2e` — полный цикл регистрации, входа, refresh, logout и ролей.

Для тестов автоматически поднимается `mongodb-memory-server`, поэтому локальная MongoDB и права пользователя `student` не нужны. Отдельная БД `bbmo_01_23_test` создаётся перед прогоном и удаляется после завершения.

## Swagger

Спецификация OpenAPI 3.0 доступна по адресу:

```text
http://localhost:3000/api-docs
```

JSON-спецификация:

```text
http://localhost:3000/api-docs/swagger.json
```

## WebSocket и Change Stream

Терминал 1:

```cmd
set WS_TIMEOUT=60000
npm run ws:client
```

Терминал 2:

```cmd
npm run ws:demo
```

Клиент получит сообщения `welcome`, `insert`, `update`, `delete`.
WebSocket-сервер слушает Change Stream коллекции `users`, поэтому события появляются и при изменениях напрямую в MongoDB.

## Метрики и healthcheck

```cmd
curl.exe "http://localhost:3000/health"
curl.exe "http://localhost:3000/ready"
curl.exe "http://localhost:3000/metrics"
```

Метрики Prometheus включают `http_requests_total`, `http_request_duration_seconds`, `mongodb_up`, `users_total` и стандартные process-метрики.

## Docker

```cmd
docker-compose up --build
```

`docker-compose.yml` поднимает MongoDB с replica set `rs0`, инициализирует его и запускает приложение на портах `3000` и `3001`.

## CI/CD

GitHub Actions workflow `.github/workflows/ci.yml`:

1. Установка зависимостей (`npm ci`).
2. Линтер (`npm run lint`).
3. Тесты с покрытием (`npm run test:coverage`).
4. Сборка Docker-образа.

## Миграции

```cmd
npm run migrate
```

Миграция создаёт индексы и заполняет отсутствующие поля `deleted_at`, `role`, `avatar`.

## Скриншоты для отчёта

- структура проекта;
- запуск сервера;
- `GET /api/users`;
- `POST /api/users` (успех);
- ошибки валидации;
- `404`;
- заголовок `X-Group`;
- пагинация, фильтрация, сортировка, поиск;
- статистика и экспорт CSV;
- регистрация и вход (JWT);
- защищённый запрос;
- `401` без токена и `403` при недостатке прав;
- обновление токена;
- хэш пароля в MongoDB;
- rate limiting;
- Swagger UI;
- `GET /health` и `GET /metrics`;
- результаты тестов и покрытие;
- CI/CD;
- `docker-compose up`;
- WebSocket-уведомления.
