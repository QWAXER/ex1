const { Writable } = require('stream');

const GROUP = '478';
const STUDENT = 'Филеня Кирилл Александрович';

const chunks = [
  `Группа: ${GROUP}`,
  `Студент: ${STUDENT}`,
  'Лабораторная работа: №21',
  'Тема: Потоки в Node.js'
];

class DelayedWritable extends Writable {
  constructor(options) {
    super(options);
    this.count = 0;
  }

  _write(chunk, encoding, callback) {
    this.count += 1;
    console.log(`[WRITE] ${chunk.toString('utf8')}`);

    setTimeout(() => {
      callback();
    }, 80);
  }
}

console.log('=== Демонстрация Writable-потока ===\n');

const stream = new DelayedWritable({ highWaterMark: 100 });
let finished = false;

stream.on('drain', () => {
  console.log('[DRAIN] Буфер освобождён, продолжаем запись');
});

stream.on('finish', () => {
  if (finished) {
    return;
  }

  finished = true;
  console.log('\n[FINISH] Все данные записаны');
  console.log(`Всего записано: ${stream.count} чанка`);

  runBackpressureDemo();
});

stream.on('error', (error) => {
  console.error(`[ERROR] ${error.message}`);
});

function writeChunk(index) {
  if (index >= chunks.length) {
    stream.end();
    return;
  }

  const accepted = stream.write(chunks[index]);
  console.log(`write() [${index + 1}] вернул: ${accepted}${accepted ? '' : '  ← буфер переполнен!'}\n`);

  if (accepted) {
    writeChunk(index + 1);
    return;
  }

  stream.once('drain', () => {
    writeChunk(index + 1);
  });
}

writeChunk(0);

function runBackpressureDemo() {
  console.log('\n=== Демонстрация backpressure (highWaterMark: 16) ===\n');

  const demo = new DelayedWritable({ highWaterMark: 16 });
  const items = Array.from({ length: 8 }, (_, index) => `Пакет ${index + 1}`);
  let falseCount = 0;
  let ending = false;

  demo.on('drain', () => {
    console.log('[DRAIN] Буфер освобождён, завершаем запись');

    if (!ending) {
      ending = true;
      demo.end();
    }
  });

  demo.on('finish', () => {
    console.log('\n[FINISH] Демонстрация backpressure завершена');
    console.log(`write() вернул false: ${falseCount} раз`);
  });

  demo.on('error', (error) => {
    console.error(`[ERROR] ${error.message}`);
  });

  for (const item of items) {
    const accepted = demo.write(item);
    console.log(`write(${JSON.stringify(item)}) вернул: ${accepted}${accepted ? '' : '  ← буфер переполнен!'}`);

    if (!accepted) {
      falseCount += 1;
    }
  }
}
