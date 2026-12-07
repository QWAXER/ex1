const { up } = require('../migration-runner');
const { ensureSchema } = require('../schema');
const { seed } = require('../seed');
const { pool } = require('../config/db');

async function main() {
  try {
    await up();
    await ensureSchema(pool);
    const result = await seed(pool);
    console.log(`✔ Групп добавлено: ${result.groups}`);
    console.log(`✔ Студентов добавлено: ${result.students}`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
