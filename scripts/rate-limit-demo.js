const config = require('../src/config');

const url = `http://localhost:${config.port}/api/users`;
const total = Number(process.env.RATE_LIMIT_REQUESTS || 105);

async function main() {
  const statuses = new Map();
  let firstBlocked = null;

  for (let index = 1; index <= total; index += 1) {
    const response = await fetch(url);
    statuses.set(response.status, (statuses.get(response.status) || 0) + 1);

    if (response.status === 429 && !firstBlocked) {
      firstBlocked = index;
      console.log(`Первый ответ 429 на запросе №${index}`);
      console.log(`Retry-After: ${response.headers.get('retry-after')}`);
    }
  }

  console.log(`Всего запросов: ${total}`);
  for (const [status, count] of statuses) {
    console.log(`HTTP ${status}: ${count}`);
  }

  if (!firstBlocked) {
    console.log('Лимит не был достигнут, увеличьте RATE_LIMIT_REQUESTS');
  }
}

main().catch((error) => {
  console.error('Ошибка демонстрации rate limiting:', error.message);
  process.exitCode = 1;
});
