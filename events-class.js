const { EventEmitter } = require('events');

const GROUP = '478';

class DatabaseConnection extends EventEmitter {
  constructor(group) {
    super();
    this.group = group;
    this.connected = false;
  }

  connect() {
    console.log(`[EVENT] [${this.group}] Подключение к БД...`);
    this.connected = true;
    this.emit('connect', this.group);
  }

  query(sql) {
    const normalized = sql.trim().toUpperCase();
    const result = normalized.startsWith('SELECT')
      ? '50 записей'
      : normalized.startsWith('INSERT')
        ? '1 запись добавлена'
        : '3 записи обновлено';

    console.log(`[EVENT] [${this.group}] Выполнение запроса: ${sql}`);
    this.emit('query', { sql, result });
  }

  close() {
    console.log(`[EVENT] [${this.group}] Закрытие соединения`);
    this.connected = false;
    this.emit('close', this.group);
  }

  error(message) {
    const error = new Error(message);
    error.group = this.group;
    this.emit('error', error);
  }
}

console.log(`=== DatabaseConnection (группа ${GROUP}) ===`);

if (process.argv.includes('--crash-demo')) {
  console.log('=== Демонстрация падения без слушателя error ===');
  const brokenConnection = new DatabaseConnection(GROUP);
  brokenConnection.error('Connection timeout');
} else {
  const db = new DatabaseConnection(GROUP);

  db.on('connect', (group) => {
    console.log(`[EVENT] [${group}] Соединение установлено`);
  });

  db.on('query', ({ sql, result }) => {
    console.log(`[EVENT] [${GROUP}] Результат запроса "${sql}": ${result}`);
  });

  db.on('close', (group) => {
    console.log(`[EVENT] [${group}] Соединение закрыто`);
  });

  db.connect();
  db.query('SELECT * FROM students');
  db.query('INSERT INTO students');
  db.close();

  console.log('');
  console.log('=== Демонстрация ошибки ===');

  db.on('error', (error) => {
    console.log(`[EVENT] [${GROUP}] Ошибка: ${error.message}`);
  });

  db.error('Connection timeout');
  console.log('(ошибка обработана слушателем "error" — процесс продолжает работу)');
}
