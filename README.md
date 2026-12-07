# Лабораторная работа №22

Тема: исследование методов подключения к серверу БД и работы с базой данных.

В качестве СУБД используется PostgreSQL 18 (адаптация задания с MySQL на PostgreSQL).
Работа выполняется через `pg` (node-postgres), администрирование — через pgAdmin 4.

Автор: Филеня Кирилл Александрович, группа 478.

## Требования

- Node.js 18 или новее;
- PostgreSQL 18;
- pgAdmin 4;
- роль `student` с паролем из `.env`;
- база данных `bbmo_01_23`, владелец — `student`.

## Подготовка базы данных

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

## Установка

```bash
npm install
```

## Задание 1. Одиночное соединение и пул

```bash
npm run connect
npm run connect:error
```

Первый запуск показывает одиночное соединение `Client`, версию PostgreSQL, текущую БД и пользователя,
затем пул из 10 соединений `Pool`. Второй запуск демонстрирует ошибку аутентификации `28P01`.

## Задание 2. Таблица students и CRUD

```bash
npm run crud
```

Скрипт создаёт таблицу `students`, выполняет INSERT (одиночный и множественный), SELECT с фильтрацией,
сортировкой и пагинацией, UPDATE с проверкой количества изменённых строк, DELETE и демонстрацию
защиты от SQL-инъекции через параметризованные запросы.

## Задание 3. Ошибки, потоковое чтение и транзакции

```bash
npm run errors
```

Демонстрируются ошибки `ECONNREFUSED`, `28P01`, `42601`, `23505`, `23502`, `23503`, обработка ошибок пула,
потоковое чтение 100 000 строк через `pg-query-stream`, сравнение памяти и транзакции с COMMIT и ROLLBACK.

## Задание 4. Слой доступа к данным StudentDAO

```bash
npm run dao
```

Класс `StudentDAO` инкапсулирует SQL, валидацию, пагинацию, фильтры, сортировку, поиск и статистику.

## Задание 5. REST API на Koa.js

```bash
npm run migrate
npm start
```

Сервер запускается на `http://localhost:3000`. Миграции применяются автоматически при старте,
их также можно запускать вручную:

```bash
npm run migrate
npm run migrate:rollback
npm run seed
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

## Скриншоты

Скриншоты для отчёта делает автор работы самостоятельно. В репозитории намеренно нет изображений.
