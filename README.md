# Лабораторные работы по Node.js

Автор: Филеня Кирилл Александрович, группа 478.

В репозитории собраны лабораторные работы:

- ЛР22 — PostgreSQL и Koa REST API (`task-5`);
- ЛР23 — MongoDB, DAO и Koa REST API (`task-5-mongodb`);
- ЛР24 — Koa REST API для пользователей на MongoDB (`src/`, `app.js`).


## Лабораторная работа № 24

REST API для работы с пользователями на **Koa.js** и **MongoDB**.

- Автор: **Филеня Кирилл Александрович**
- Группа: **478**
- Учебная группа в API: **ББМО-01-23**
- Ветка: **users-api**

### Что реализовано

| Задание | Содержание |
| --- | --- |
| 1. Базовый уровень | Koa-сервер, подключение к MongoDB, CRUD `/api/users`, валидация, централизованная обработка ошибок, заголовок `X-Group` |
| 2. Средний уровень | Слои `models` → `services` → `controllers`, middleware `db`, `error`, `logger`, `validation`, Joi, имитация email-уведомлений |
| 3. Продвинутый уровень | Пагинация, фильтрация, сортировка, полнотекстовый поиск, статистика через агрегацию, экспорт CSV/JSON |
| 4. Сложный уровень | JWT (access + refresh), bcrypt, роли `user`/`admin`/`moderator`, Helmet, CORS, rate limiting, защита от NoSQL-инъекций, логирование входов |
| 5. Экспертный уровень | Swagger UI, Jest + Supertest, покрытие, GitHub Actions, Docker, Prometheus-метрики, health/ready, WebSocket, загрузка аватаров, импорт/экспорт, soft delete |

### Структура проекта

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

### Запуск локально

#### 1. MongoDB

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

#### 2. Переменные окружения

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

#### 3. Установка и запуск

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

### Основные эндпоинты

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

### Примеры запросов

#### Список с пагинацией

```cmd
curl.exe "http://localhost:3000/api/users?page=1&limit=5&sort=-age"
```

#### Фильтрация

```cmd
curl.exe "http://localhost:3000/api/users?group_name=ББМО-01-23&course=2&age_min=18&age_max=25"
```

#### Поиск

```cmd
curl.exe "http://localhost:3000/api/users/search?q=Иван"
```

#### Статистика

```cmd
curl.exe "http://localhost:3000/api/users/stats"
```

#### Регистрация

```cmd
curl.exe -X POST "http://localhost:3000/api/auth/register" -H "Content-Type: application/json" -d "{\"name\":\"Иван Петров\",\"email\":\"ivan@example.com\",\"password\":\"secret123\",\"group_name\":\"ББМО-01-23\",\"age\":20}"
```

#### Вход

```cmd
curl.exe -X POST "http://localhost:3000/api/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"ivan@example.com\",\"password\":\"secret123\"}"
```

#### Защищённое создание

```cmd
curl.exe -X POST "http://localhost:3000/api/users" -H "Content-Type: application/json" -H "Authorization: Bearer <ACCESS_TOKEN>" -d "{\"name\":\"Пётр Иванов\",\"email\":\"petr@example.com\",\"group_name\":\"ББМО-01-23\",\"age\":21,\"course\":2}"
```

#### Экспорт CSV

```cmd
curl.exe -o users.csv "http://localhost:3000/api/users/export?format=csv"
```

#### Импорт JSON

```cmd
curl.exe -X POST "http://localhost:3000/api/users/import" -H "Content-Type: application/json" -H "Authorization: Bearer <ACCESS_TOKEN>" --data-binary "@users.json"
```

### Аутентификация и роли

- Access token живёт 15 минут, refresh token — 7 дней.
- Payload: `{ userId, email, role, type }`, подпись HS256.
- Пароли хранятся только в виде bcrypt-хэша (10 раундов).
- Refresh token хранится в БД в виде SHA-256 хэша и отзывается при logout.
- `POST/PUT/DELETE /api/users/*` требуют JWT.
- `GET /api/admin/users` доступен только роли `admin`.
- `DELETE /api/users/:id` и `PUT /api/users/:id` доступны администратору или владельцу.
- При истёкшем access token возвращается `401` с текстом `Token expired, please refresh`.

### Безопасность

- `koa-helmet` — заголовки безопасности.
- `@koa/cors` — белый список источников из `CORS_ORIGINS`.
- Rate limiting — 100 запросов в минуту на IP (настраивается через `.env`).
- Защита от NoSQL-инъекций — запрет ключей, начинающихся с `$`, и ключей с точкой.
- Joi-валидация тела и query-параметров.
- Логирование запросов и попыток входа через `pino`.

### Тесты и покрытие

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

### Swagger

Спецификация OpenAPI 3.0 доступна по адресу:

```text
http://localhost:3000/api-docs
```

JSON-спецификация:

```text
http://localhost:3000/api-docs/swagger.json
```

### WebSocket и Change Stream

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

### Метрики и healthcheck

```cmd
curl.exe "http://localhost:3000/health"
curl.exe "http://localhost:3000/ready"
curl.exe "http://localhost:3000/metrics"
```

Метрики Prometheus включают `http_requests_total`, `http_request_duration_seconds`, `mongodb_up`, `users_total` и стандартные process-метрики.

### Docker

```cmd
docker-compose up --build
```

`docker-compose.yml` поднимает MongoDB с replica set `rs0`, инициализирует его и запускает приложение на портах `3000` и `3001`.

### CI/CD

GitHub Actions workflow `.github/workflows/ci.yml`:

1. Установка зависимостей (`npm ci`).
2. Линтер (`npm run lint`).
3. Тесты с покрытием (`npm run test:coverage`).
4. Сборка Docker-образа.

### Миграции

```cmd
npm run migrate
```

Миграция создаёт индексы и заполняет отсутствующие поля `deleted_at`, `role`, `avatar`.

### Скриншоты для отчёта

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

---

## Лабораторная работа №22

Тема: исследование методов подключения к серверу БД и работы с базой данных.

В качестве СУБД используется PostgreSQL 18 (адаптация задания с MySQL на PostgreSQL).
Работа выполняется через `pg` (node-postgres), администрирование — через pgAdmin 4.

Автор: Филеня Кирилл Александрович, группа 478.

### Требования

- Node.js 18 или новее;
- PostgreSQL 18;
- pgAdmin 4;
- роль `student` с паролем из `.env`;
- база данных `bbmo_01_23`, владелец — `student`.

### Подготовка базы данных

Вариант 1 — psql:

```bash
psql -h localhost -U postgres -d postgres -f sql/setup.sql
```

Вариант 2 — pgAdmin 4:

1. Подключиться к серверу `PostgreSQL 18` под пользователем `postgres`.
2. Создать роль `student` с правом входа и паролем `student` (Login/Can login).
3. Создать базу данных `bbmo_01_23` с владельцем `student` и кодировкой UTF8.

Параметры подключения хранятся в `.env`:

```text
DB_HOST=localhost
DB_PORT=5432
DB_USER=student
DB_PASSWORD=student
DB_NAME=bbmo_01_23
PORT=3000
```

### Установка

```bash
npm install
```

### Задание 1. Одиночное соединение и пул

```bash
npm run connect
npm run connect:error
```

Первый запуск показывает одиночное соединение `Client`, версию PostgreSQL, текущую БД и пользователя,
затем пул из 10 соединений `Pool`. Второй запуск демонстрирует ошибку аутентификации `28P01`.

### Задание 2. Таблица students и CRUD

```bash
npm run crud
```

Скрипт создаёт таблицу `students`, выполняет INSERT (одиночный и множественный), SELECT с фильтрацией,
сортировкой и пагинацией, UPDATE с проверкой количества изменённых строк, DELETE и демонстрацию
защиты от SQL-инъекции через параметризованные запросы.

### Задание 3. Ошибки, потоковое чтение и транзакции

```bash
npm run errors
```

Демонстрируются ошибки `ECONNREFUSED`, `28P01`, `42601`, `23505`, `23502`, `23503`, обработка ошибок пула,
потоковое чтение 100 000 строк через `pg-query-stream`, сравнение памяти и транзакции с COMMIT и ROLLBACK.

### Задание 4. Слой доступа к данным StudentDAO

```bash
npm run dao
```

Класс `StudentDAO` инкапсулирует SQL, валидацию, пагинацию, фильтры, сортировку, поиск и статистику.

### Задание 5. REST API на Koa.js

```bash
npm run migrate:task-5
npm run start:task-5
```

Сервер запускается на `http://localhost:3000`. Миграции применяются автоматически при старте,
их также можно запускать вручную:

```bash
npm run migrate:task-5
npm run migrate:rollback
npm run seed:task-5
```

Основные маршруты:

| Метод | Маршрут | Назначение |
| --- | --- | --- |
| GET | `/api/students` | список с пагинацией, фильтрами и сортировкой |
| GET | `/api/students/stats` | статистика |
| GET | `/api/students/:id` | один студент |
| POST | `/api/students` | создание |
| PUT | `/api/students/:id` | обновление |
| DELETE | `/api/students/:id` | удаление |
| POST | `/api/students/batch` | массовое создание в транзакции |
| GET | `/api/groups` | список групп |
| POST | `/api/groups` | создание группы |
| GET | `/api/groups/:id/students` | студенты группы |
| GET | `/api/cache/stats` | статистика кэша |
| GET | `/api/metrics` | метрики запросов к БД |

Примеры:

```bash
curl "http://localhost:3000/api/students?limit=3"
curl "http://localhost:3000/api/students/stats"
curl "http://localhost:3000/api/metrics"
curl -X POST http://localhost:3000/api/students/batch -H "Content-Type: application/json" -d "[{\"name\":\"Анна\",\"group_name\":\"ББМО-01-23\",\"course\":2,\"grade\":4.7},{\"name\":\"Олег\",\"group_name\":\"ББМО-01-23\",\"course\":2,\"grade\":3.9}]"
```

Кэш хранится в памяти, TTL — 60 секунд, при изменении данных инвалидируется.

### Скриншоты

Скриншоты для отчёта делает автор работы самостоятельно. В репозитории намеренно нет изображений.

---

## Лабораторная работа №23. MongoDB + Node.js

**Выполнил:** Филеня Кирилл Александрович, группа 478

Практическая работа с MongoDB средствами официального драйвера Node.js: подключение, CRUD, курсоры, агрегации, индексы, текстовый поиск, реплика-сет, транзакции, Change Streams, WebSocket, DAO, Koa REST API, кэширование, метрики и валидация.

### Стек

- Node.js 18+
- MongoDB 7.0 (реплика-сет `rs0`)
- `mongodb` — официальный драйвер
- `koa`, `@koa/router`, `koa-bodyparser`
- `ws` — WebSocket
- `dotenv`

### Структура

```
.
├── lib/
│   └── mongo.js                 # общий клиент MongoDB
├── mongodb-connect.js           # задание 1: подключение, информация, heartbeat
├── mongodb-crud.js              # задание 2: CRUD, проекции, индексы
├── mongodb-advanced.js          # задание 3: курсоры, агрегации, 1 000 000 документов
├── mongodb-transactions.js      # задание 4: реплика-сет, транзакции, Change Streams
└── task-5-mongodb/                      # задание 5: DAO + Koa + WebSocket
    ├── app.js
    ├── config/db.js
    ├── models/student.js
    ├── dao/student-dao.js
    ├── services/student-service.js
    ├── controllers/student-controller.js
    ├── middleware/
    ├── routes/
    ├── streams/change-stream.js
    ├── websocket.js
    └── scripts/
```

### Подготовка MongoDB

Транзакции и Change Streams работают только в реплика-сете. Для локального запуска:

```powershell
mongod --dbpath C:\data\db --port 27017 --replSet rs0 --bind_ip 127.0.0.1
```

Инициализация реплика-сета (в `mongosh`):

```javascript
rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27017' }] })
rs.status()
```

Создание пользователя:

```javascript
use admin
db.createUser({
  user: 'student',
  pwd: 'student',
  roles: [
    { role: 'readWrite', db: 'bbmo_01_23' },
    { role: 'clusterMonitor', db: 'admin' }
  ]
})
```

После создания пользователя включите аутентификацию: создайте keyFile и перезапустите `mongod` с `--auth` и `--keyFile`.

```powershell
node -e "const fs=require('fs'),c=require('crypto');fs.writeFileSync('C:\data\keyfile',c.randomBytes(512).toString('base64'))"
mongod --dbpath C:\data\db --port 27017 --replSet rs0 --bind_ip 127.0.0.1 --auth --keyFile C:\data\keyfile
```

Файл `.env` (в репозиторий не коммитится, пример — `.env.example`):

```
MONGODB_URI=mongodb://student:student@localhost:27017/bbmo_01_23?authSource=admin&replicaSet=rs0
MONGODB_DB=bbmo_01_23
HEARTBEAT_MS=2000
PORT=3000
WS_PORT=3001
```

### Установка

```powershell
npm install
```

### Задание 1. Подключение к MongoDB

```powershell
npm run mongo:connect
```

Проверка обработки ошибки подключения (неверный пароль):

```powershell
npm run mongo:connect:error
```

Скрипт выводит версию MongoDB, список баз данных, коллекции текущей БД, подписывается на `serverHeartbeatSucceeded` / `serverHeartbeatFailed` и корректно закрывает соединение.

### Задание 2. CRUD-операции

```powershell
npm run mongo:crud
```

Демонстрируются `insertOne`, `insertMany`, `find` с фильтром, сортировкой, `limit`/`skip`, `findOne`, `updateOne`/`updateMany` с `$set`, `$inc`, `$unset`, `$push`, `deleteOne`/`deleteMany`, проекции и сравнение размера выборки.

### Задание 3. Курсоры, агрегации и индексы

```powershell
npm run mongo:advanced
```

Скрипт создаёт 1 000 000 документов (при необходимости), затем:

- читает коллекцию через `for await` с `batchSize(1000)` и через `cursor.next()`;
- выполняет агрегации `$group`, `$sort`, `$lookup` с коллекцией `groups`;
- создаёт индексы `group_name_1`, `group_name_1_grade_-1`, уникальный `email_1`, текстовый `name_text`;
- сравнивает `explain('executionStats')` без индекса и с индексом;
- выполняет текстовый поиск `$text`.

Демонстрация ошибки `JavaScript heap out of memory` при полном `toArray()`:

```powershell
npm run mongo:advanced:toarray
```

### Задание 4. Транзакции и Change Streams

```powershell
npm run mongo:transactions
```

Скрипт показывает состояние реплика-сета, успешную транзакцию (2 INSERT + 1 UPDATE + COMMIT), транзакцию с ошибкой и откатом, события Change Stream (insert, update, delete) и режимы Read Preference (`primary`, `primaryPreferred`, `secondary`, `secondaryPreferred`, `nearest`).

### Задание 5. DAO, Koa REST API, WebSocket

Инициализация коллекции и индексов:

```powershell
npm run init-db:task-5-mongodb
npm run seed:task-5-mongodb
```

Запуск сервера:

```powershell
npm run start:task-5-mongodb
```

Сервер поднимает Koa на порту `3000` и WebSocket на порту `3001`, запускает Change Stream и создаёт индексы.

#### REST API

| Метод | Маршрут | Описание |
| --- | --- | --- |
| GET | `/api/students?limit=&offset=&group_name=&course=&minGrade=&sort=&order=` | Список с пагинацией, сортировкой и фильтрами |
| GET | `/api/students/:id` | Документ по `ObjectId` |
| POST | `/api/students` | Создание документа |
| PUT | `/api/students/:id` | Обновление через `$set` |
| DELETE | `/api/students/:id` | Удаление |
| GET | `/api/students/stats` | Агрегированная статистика |
| GET | `/api/students/search?q=...` | Текстовый поиск |
| POST | `/api/students/batch` | Пакетная вставка в транзакции |
| GET | `/api/metrics` | Метрики приложения |

Примеры:

```powershell
curl.exe "http://localhost:3000/api/students?limit=3"
curl.exe -X POST http://localhost:3000/api/students/batch -H "Content-Type: application/json" -d "[{\"name\":\"Иван Петров\",\"group_name\":\"ББМО-01-23\",\"course\":2,\"grade\":4.5},{\"name\":\"Мария Сидорова\",\"group_name\":\"ББМО-01-23\",\"course\":2,\"grade\":4.8}]"
curl.exe "http://localhost:3000/api/students/stats"
curl.exe "http://localhost:3000/api/students/search?q=Иван"
```

#### WebSocket и Change Streams

В отдельном терминале:

```powershell
npm run ws:client:task-5-mongodb
```

В третьем терминале — демонстрационные изменения:

```powershell
npm run ws:demo:task-5-mongodb
```

Клиент получает события `insert`, `update`, `delete` в реальном времени.

#### Кэширование и метрики

- GET-запросы к `/api/students*` кэшируются в памяти на 60 секунд (`X-Cache: HIT/MISS`).
- Любая операция записи очищает кэш.
- `/api/metrics` отдаёт количество запросов, среднее время ответа, ошибки, попадания в кэш, события Change Stream, число WebSocket-клиентов и статистику транзакций.

#### Валидация

- JSON Schema-валидатор коллекции MongoDB (`$jsonSchema`) — на уровне базы данных.
- Проверка входных данных в middleware — на уровне приложения (обязательные поля, формат группы, диапазоны `course` и `grade`, email).
- Уникальный индекс `email_1` — защита от дубликатов на уровне MongoDB.
