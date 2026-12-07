const fs = require('fs/promises');
const path = require('path');
const { pool, instrumentClient } = require('./config/db');

const migrationsDir = path.join(__dirname, 'migrations');

async function ensureTable(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id SERIAL PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function migrationFiles() {
  const files = await fs.readdir(migrationsDir);
  return files.filter((file) => file.endsWith('.sql') && !file.endsWith('.down.sql')).sort();
}

async function up() {
  await ensureTable(pool);
  const appliedRows = await pool.query('SELECT name FROM migrations');
  const applied = new Set(appliedRows.rows.map((row) => row.name));
  let count = 0;

  for (const file of await migrationFiles()) {
    if (applied.has(file)) {
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    const client = instrumentClient(await pool.connect());

    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      count += 1;
      console.log(`✔ Миграция применена: ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return count;
}

async function down() {
  await ensureTable(pool);
  const last = await pool.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');

  if (!last.rows[0]) {
    console.log('Нет применённых миграций');
    return 0;
  }

  const file = last.rows[0].name;
  const downFile = file.replace(/\.sql$/, '.down.sql');
  const sql = await fs.readFile(path.join(migrationsDir, downFile), 'utf8');
  const client = instrumentClient(await pool.connect());

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('DELETE FROM migrations WHERE name = $1', [file]);
    await client.query('COMMIT');
    console.log(`✔ Миграция откатана: ${file}`);
    return 1;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { up, down };
