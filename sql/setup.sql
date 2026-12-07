-- Лабораторная работа №22. Подготовка роли и базы данных PostgreSQL.
-- Выполнить от имени суперпользователя postgres в psql:
--   psql -h localhost -U postgres -d postgres -f sql/setup.sql
-- В pgAdmin те же действия можно выполнить через Query Tool по шагам.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'student') THEN
    CREATE ROLE student LOGIN PASSWORD 'student';
  END IF;
END
$$;

SELECT 'CREATE DATABASE bbmo_01_23 OWNER student ENCODING ''UTF8'''
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'bbmo_01_23')\gexec
