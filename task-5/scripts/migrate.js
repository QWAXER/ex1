const { up, down } = require('../migration-runner');
const { pool } = require('../config/db');

const direction = process.argv[2] || 'up';

async function main() {
  try {
    if (direction === 'down') {
      const count = await down();
      console.log(`Миграций откатано: ${count}`);
    } else {
      const count = await up();
      console.log(`Миграций применено: ${count}`);
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
