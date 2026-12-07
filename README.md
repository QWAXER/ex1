# Лабораторные работы по Node.js

Автор: Филеня Кирилл Александрович, группа 478.

В репозитории собраны лабораторные работы по PostgreSQL и MongoDB:

- ЛР22 — PostgreSQL и Koa REST API (`task-5`);
- ЛР23 — MongoDB, DAO и Koa REST API (`task-5-mongodb`).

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
