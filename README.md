# Лабораторная работа №23. MongoDB + Node.js

**Выполнил:** Филеня Кирилл Александрович, группа 478

Практическая работа с MongoDB средствами официального драйвера Node.js: подключение, CRUD, курсоры, агрегации, индексы, текстовый поиск, реплика-сет, транзакции, Change Streams, WebSocket, DAO, Koa REST API, кэширование, метрики и валидация.

## Стек

- Node.js 18+
- MongoDB 7.0 (реплика-сет `rs0`)
- `mongodb` — официальный драйвер
- `koa`, `@koa/router`, `koa-bodyparser`
- `ws` — WebSocket
- `dotenv`

## Структура

```
.
├── lib/
│   └── mongo.js                 # общий клиент MongoDB
├── mongodb-connect.js           # задание 1: подключение, информация, heartbeat
├── mongodb-crud.js              # задание 2: CRUD, проекции, индексы
├── mongodb-advanced.js          # задание 3: курсоры, агрегации, 1 000 000 документов
├── mongodb-transactions.js      # задание 4: реплика-сет, транзакции, Change Streams
└── task-5/                      # задание 5: DAO + Koa + WebSocket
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

## Подготовка MongoDB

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

## Установка

```powershell
npm install
```

## Задание 1. Подключение к MongoDB

```powershell
npm run connect
```

Проверка обработки ошибки подключения (неверный пароль):

```powershell
npm run connect:error
```

Скрипт выводит версию MongoDB, список баз данных, коллекции текущей БД, подписывается на `serverHeartbeatSucceeded` / `serverHeartbeatFailed` и корректно закрывает соединение.

## Задание 2. CRUD-операции

```powershell
npm run crud
```

Демонстрируются `insertOne`, `insertMany`, `find` с фильтром, сортировкой, `limit`/`skip`, `findOne`, `updateOne`/`updateMany` с `$set`, `$inc`, `$unset`, `$push`, `deleteOne`/`deleteMany`, проекции и сравнение размера выборки.

## Задание 3. Курсоры, агрегации и индексы

```powershell
npm run advanced
```

Скрипт создаёт 1 000 000 документов (при необходимости), затем:

- читает коллекцию через `for await` с `batchSize(1000)` и через `cursor.next()`;
- выполняет агрегации `$group`, `$sort`, `$lookup` с коллекцией `groups`;
- создаёт индексы `group_name_1`, `group_name_1_grade_-1`, уникальный `email_1`, текстовый `name_text`;
- сравнивает `explain('executionStats')` без индекса и с индексом;
- выполняет текстовый поиск `$text`.

Демонстрация ошибки `JavaScript heap out of memory` при полном `toArray()`:

```powershell
npm run advanced:toarray
```

## Задание 4. Транзакции и Change Streams

```powershell
npm run transactions
```

Скрипт показывает состояние реплика-сета, успешную транзакцию (2 INSERT + 1 UPDATE + COMMIT), транзакцию с ошибкой и откатом, события Change Stream (insert, update, delete) и режимы Read Preference (`primary`, `primaryPreferred`, `secondary`, `secondaryPreferred`, `nearest`).

## Задание 5. DAO, Koa REST API, WebSocket

Инициализация коллекции и индексов:

```powershell
npm run init-db
npm run seed
```

Запуск сервера:

```powershell
npm start
```

Сервер поднимает Koa на порту `3000` и WebSocket на порту `3001`, запускает Change Stream и создаёт индексы.

### REST API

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

### WebSocket и Change Streams

В отдельном терминале:

```powershell
npm run ws:client
```

В третьем терминале — демонстрационные изменения:

```powershell
npm run ws:demo
```

Клиент получает события `insert`, `update`, `delete` в реальном времени.

### Кэширование и метрики

- GET-запросы к `/api/students*` кэшируются в памяти на 60 секунд (`X-Cache: HIT/MISS`).
- Любая операция записи очищает кэш.
- `/api/metrics` отдаёт количество запросов, среднее время ответа, ошибки, попадания в кэш, события Change Stream, число WebSocket-клиентов и статистику транзакций.

### Валидация

- JSON Schema-валидатор коллекции MongoDB (`$jsonSchema`) — на уровне базы данных.
- Проверка входных данных в middleware — на уровне приложения (обязательные поля, формат группы, диапазоны `course` и `grade`, email).
- Уникальный индекс `email_1` — защита от дубликатов на уровне MongoDB.
