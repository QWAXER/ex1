const { Readable } = require('stream');

const GROUP = '478';
const STUDENT = 'Филеня Кирилл Александрович';

const chunks = [
  `Группа: ${GROUP}`,
  `Студент: ${STUDENT}`,
  'Лабораторная работа: №21',
  'Тема: Потоки в Node.js'
];

class GroupReadable extends Readable {
  constructor(items) {
    super();
    this.items = items;
    this.index = 0;
  }

  _read() {
    if (this.index < this.items.length) {
      this.push(Buffer.from(this.items[this.index], 'utf8'));
      this.index += 1;
      return;
    }

    this.push(null);
  }
}

console.log('=== Демонстрация Readable-потока ===\n');

const stream = new GroupReadable(chunks);
let chunkCount = 0;
let totalBytes = 0;

stream.on('data', (chunk) => {
  chunkCount += 1;
  totalBytes += chunk.length;
  console.log(`[CHUNK ${chunkCount}] ${chunk.toString('utf8')}`);
});

stream.on('end', () => {
  console.log('\n[END] Поток завершён');
  console.log(`Всего получено чанков: ${chunkCount}`);
  console.log(`Общий размер данных: ${totalBytes} байт`);
});

stream.on('error', (error) => {
  console.error(`[ERROR] ${error.message}`);
});
