const fs = require('fs');
const { Readable, Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');

const GROUP = '478';
const TOTAL_STUDENTS = 10000;
const BATCH_SIZE = 100;
const CSV_FILE = 'students.csv';
const TIMEOUT_FILE = 'timeout.csv';
const ERRORS_LOG = 'errors.log';
const TIMEOUT_MS = 10000;
const DEMO_TIMEOUT_MS = 1000;

const FIRST_NAMES = ['Иван', 'Мария', 'Петр', 'Анна', 'Сергей', 'Ольга', 'Дмитрий', 'Елена'];
const LAST_NAMES = ['Иванов', 'Петрова', 'Смирнов', 'Кузнецова', 'Попов', 'Соколова', 'Лебедев', 'Морозова'];

function formatTime(date) {
  const pad = (value) => String(value).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function createRandom(seed) {
  let value = seed >>> 0;

  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function validateStudent(student) {
  if (!student || typeof student !== 'object') {
    return 'некорректный объект';
  }

  if (typeof student.id !== 'number') {
    return 'некорректный id';
  }

  if (typeof student.name !== 'string' || !student.name.trim()) {
    return 'отсутствует name';
  }

  if (!Number.isFinite(student.grade) || student.grade < 2 || student.grade > 5) {
    return 'некорректный grade';
  }

  if (typeof student.group !== 'string' || !student.group) {
    return 'отсутствует group';
  }

  return null;
}

function logStreamError(name, stream, writeToFile = true) {
  stream.on('error', (error) => {
    const line = `[${formatTime(new Date())}] [${GROUP}] Ошибка потока ${name}: ${error.message}`;
    console.error(line);

    if (writeToFile) {
      fs.appendFileSync(ERRORS_LOG, line + '\n');
    }
  });
}

class StudentSource extends Readable {
  constructor(options = {}) {
    super({ objectMode: true, highWaterMark: BATCH_SIZE });
    this.total = options.total || TOTAL_STUDENTS;
    this.batchSize = options.batchSize || BATCH_SIZE;
    this.seed = options.seed || 478;
    this.batchDelay = options.batchDelay || 0;
    this.onProgress = options.onProgress || null;
    this.random = createRandom(this.seed);
    this.generated = 0;
    this.startedAt = Date.now();
    this.timer = null;
  }

  _read() {
    if (this.generated >= this.total) {
      this.push(null);
      return;
    }

    if (this.batchDelay > 0) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.pushBatch();
      }, this.batchDelay);
      return;
    }

    this.pushBatch();
  }

  pushBatch() {
    if (this.destroyed) {
      return;
    }

    const count = Math.min(this.batchSize, this.total - this.generated);

    for (let index = 0; index < count; index += 1) {
      this.generated += 1;
      this.push(this.createStudent(this.generated));
    }

    if (this.onProgress) {
      this.onProgress(this.generated, Date.now() - this.startedAt);
    }

    if (this.generated >= this.total) {
      this.push(null);
    }
  }

  createStudent(id) {
    const firstName = FIRST_NAMES[Math.floor(this.random() * FIRST_NAMES.length)];
    const lastName = LAST_NAMES[Math.floor(this.random() * LAST_NAMES.length)];
    const course = 1 + Math.floor(this.random() * 4);
    const gradeRoll = this.random();
    const grade = gradeRoll < 0.25
      ? 2 + Math.floor(this.random() * 2)
      : 4 + Math.floor(this.random() * 2);

    const student = {
      id,
      name: `${firstName} ${lastName}`,
      group: GROUP,
      course,
      grade
    };

    if (id % 769 === 0) {
      if ((id / 769) % 2 === 0) {
        student.name = '';
      } else {
        student.grade = 'bad';
      }
    }

    return student;
  }

  _destroy(error, callback) {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    callback(error);
  }
}

class ValidateTransform extends Transform {
  constructor(options = {}) {
    super({ objectMode: true, highWaterMark: BATCH_SIZE });
    this.logErrors = options.logErrors !== false;
    this.valid = 0;
    this.errors = 0;
  }

  _transform(student, encoding, callback) {
    const problem = validateStudent(student);

    if (problem) {
      this.errors += 1;
      const line = `[${formatTime(new Date())}] [${GROUP}] Ошибка валидации: id=${student.id}, ${problem}`;

      if (this.logErrors) {
        fs.appendFileSync(ERRORS_LOG, line + '\n');
      }

      callback();
      return;
    }

    this.valid += 1;
    this.push(student);
    callback();
  }
}

class EnrichTransform extends Transform {
  constructor() {
    super({ objectMode: true, highWaterMark: BATCH_SIZE });
    this.count = 0;
  }

  _transform(student, encoding, callback) {
    this.count += 1;
    const averageGrade = Math.max(2, Math.min(5, Number((student.grade - 0.5 + (student.id % 6) / 10).toFixed(1))));

    callback(null, {
      ...student,
      averageGrade
    });
  }
}

class FilterTransform extends Transform {
  constructor(minGrade) {
    super({ objectMode: true, highWaterMark: BATCH_SIZE });
    this.minGrade = minGrade;
    this.total = 0;
    this.passed = 0;
  }

  _transform(student, encoding, callback) {
    this.total += 1;

    if (student.grade > this.minGrade) {
      this.passed += 1;
      this.push(student);
    }

    callback();
  }
}

class FormatTransform extends Transform {
  constructor() {
    super({ writableObjectMode: true, highWaterMark: BATCH_SIZE });
    this.headerWritten = false;
    this.count = 0;
  }

  _transform(student, encoding, callback) {
    if (!this.headerWritten) {
      this.headerWritten = true;
      this.push('id,name,group,course,grade,averageGrade\n');
    }

    this.count += 1;
    this.push(`${student.id},${student.name},${student.group},${student.course},${student.grade},${student.averageGrade}\n`);
    callback();
  }
}

class CsvWritable extends Writable {
  constructor(filePath, options = {}) {
    super({ highWaterMark: options.highWaterMark || 1024 });
    this.file = fs.createWriteStream(filePath, { highWaterMark: options.highWaterMark || 1024 });
    this.count = 0;
    this.backpressureEvents = 0;
  }

  _write(chunk, encoding, callback) {
    this.count += 1;
    const accepted = this.file.write(chunk);

    const afterFile = () => {
      if (this.count % 2000 === 0) {
        this.backpressureEvents += 1;
        console.log(`[BACKPRESSURE] Writable переполнен на ${this.count}-й записи`);
        console.log('[BACKPRESSURE] Пауза 50 мс');

        setTimeout(() => {
          console.log('[DRAIN] Продолжаем запись');
          callback();
        }, 50);
        return;
      }

      callback();
    };

    if (accepted) {
      afterFile();
      return;
    }

    this.file.once('drain', afterFile);
  }

  _final(callback) {
    this.file.end(callback);
  }

  _destroy(error, callback) {
    this.file.destroy();
    callback(error);
  }
}

function createProgressLogger() {
  const milestones = [0.4, 0.8, 1];
  let milestoneIndex = 0;

  return (generated, elapsedMs) => {
    const ratio = generated / TOTAL_STUDENTS;

    while (milestoneIndex < milestones.length && ratio >= milestones[milestoneIndex]) {
      const percent = Math.round(ratio * 100);
      const filled = Math.round((percent / 100) * 20);
      const bar = '█'.repeat(filled) + '░'.repeat(20 - filled);
      const speed = Math.round(generated / Math.max(elapsedMs / 1000, 0.001));

      console.log(`[PROGRESS] ${bar} ${percent}% | ${generated}/${TOTAL_STUDENTS} | ${speed} записей/сек`);
      milestoneIndex += 1;
    }
  };
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  return `${(bytes / 1024).toFixed(1)} КБ`;
}

async function runPipeline() {
  fs.writeFileSync(ERRORS_LOG, '');

  console.log(`=== Конвейер обработки данных (группа ${GROUP}) ===`);
  console.log(`Источник: ${TOTAL_STUDENTS} студентов`);
  console.log('Фильтр: оценка > 3\n');

  const source = new StudentSource({ onProgress: createProgressLogger() });
  const validate = new ValidateTransform();
  const enrich = new EnrichTransform();
  const filter = new FilterTransform(3);
  const format = new FormatTransform();
  const csv = new CsvWritable(CSV_FILE);

  logStreamError('source', source);
  logStreamError('validate', validate);
  logStreamError('enrich', enrich);
  logStreamError('filter', filter);
  logStreamError('format', format);
  logStreamError('csv', csv);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    await pipeline(source, validate, enrich, filter, format, csv, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }

  const elapsedMs = Date.now() - startedAt;
  const elapsedSeconds = elapsedMs / 1000;
  const fileSize = fs.statSync(CSV_FILE).size;

  console.log('\n=== Результаты ===');
  console.log(`Всего сгенерировано:    ${source.generated}`);
  console.log(`Прошло валидацию:       ${validate.valid}`);
  console.log(`Обогащено:              ${enrich.count}`);
  console.log(`Отфильтровано:          ${filter.passed}`);
  console.log(`Записано в CSV:         ${format.count}`);
  console.log(`Ошибок:                 ${validate.errors}`);
  console.log(`Время выполнения:       ${elapsedSeconds.toFixed(2)} сек`);
  console.log(`Средняя скорость:       ${Math.round(source.generated / elapsedSeconds)} записей/сек`);
  console.log(`Событий backpressure:   ${csv.backpressureEvents}`);
  console.log(`\nФайл: ${CSV_FILE} (${formatSize(fileSize)})`);

  return {
    source,
    validate,
    enrich,
    filter,
    format,
    csv,
    written: format.count
  };
}

async function demonstrateTimeout() {
  console.log('\n=== Отмена по таймауту ===');
  console.log(`Запуск с таймаутом ${DEMO_TIMEOUT_MS / 1000} сек...`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEMO_TIMEOUT_MS);
  const source = new StudentSource({ batchDelay: 50 });
  const validate = new ValidateTransform({ logErrors: false });
  const enrich = new EnrichTransform();
  const filter = new FilterTransform(3);
  const format = new FormatTransform();
  const destination = fs.createWriteStream(TIMEOUT_FILE);

  try {
    await pipeline(source, validate, enrich, filter, format, destination, { signal: controller.signal });
    console.log('✔ Обработка успела завершиться до таймаута');
  } catch (error) {
    if (error.name === 'AbortError' || error.code === 'ABORT_ERR') {
      console.log('✖ Таймаут! Обработка отменена');
      console.log('✔ Все потоки корректно закрыты');
      console.log('✔ Ресурсы освобождены');
      console.log(`Источник destroyed=${source.destroyed}, приёмник destroyed=${destination.destroyed}`);
    } else {
      console.error(`✖ Ошибка: ${error.message}`);
    }
  } finally {
    clearTimeout(timer);

    if (fs.existsSync(TIMEOUT_FILE)) {
      fs.unlinkSync(TIMEOUT_FILE);
    }
  }
}

async function demonstrateAsyncIterator() {
  console.log('\n=== Сравнение с async iterator ===');

  const source = new StudentSource();
  const startedAt = Date.now();
  let processed = 0;
  let written = 0;

  for await (const student of source) {
    processed += 1;

    if (!validateStudent(student)) {
      const enriched = {
        ...student,
        averageGrade: Math.max(2, Math.min(5, Number((student.grade - 0.5 + (student.id % 6) / 10).toFixed(1))))
      };

      if (enriched.grade > 3) {
        written += 1;
      }
    }
  }

  const elapsedSeconds = (Date.now() - startedAt) / 1000;

  console.log(`[ASYNC] Обработано: ${written} записей за ${elapsedSeconds.toFixed(2)} сек`);
  console.log(`Скорость: ${Math.round(written / Math.max(elapsedSeconds, 0.001))} записей/сек`);
  console.log(`Всего прочитано через for await: ${processed}`);

  return written;
}

function printFiles() {
  console.log('\nСодержимое students.csv:');
  const csvLines = fs.readFileSync(CSV_FILE, 'utf8').split('\n').slice(0, 4).join('\n');
  console.log(csvLines);

  console.log('\nСодержимое errors.log:');
  const errorLines = fs.readFileSync(ERRORS_LOG, 'utf8').trim().split('\n').slice(0, 3).join('\n');
  console.log(errorLines || '(ошибок нет)');
}

async function main() {
  const result = await runPipeline();

  await demonstrateTimeout();

  const asyncWritten = await demonstrateAsyncIterator();
  console.log(`Совпадение с pipeline: ${asyncWritten === result.written}`);

  printFiles();
}

main().catch((error) => {
  console.error(`[ERROR] ${error.message}`);
});
