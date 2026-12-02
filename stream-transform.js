const { Readable, Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');

const GROUP = '478';

class UpperCaseTransform extends Transform {
  constructor() {
    super();
    this.prefix = `[${GROUP}] `;
  }

  _transform(chunk, encoding, callback) {
    callback(null, `${this.prefix}${chunk.toString('utf8').toUpperCase()}`);
  }
}

class JsonParserTransform extends Transform {
  constructor() {
    super({ readableObjectMode: true });
    this.buffer = '';
    this.count = 0;
    this.errors = 0;
  }

  _transform(chunk, encoding, callback) {
    this.buffer += chunk.toString('utf8');
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop();

    for (const line of lines) {
      this.parseLine(line);
    }

    callback();
  }

  _flush(callback) {
    if (this.buffer.trim()) {
      this.parseLine(this.buffer);
    }

    callback();
  }

  parseLine(line) {
    if (!line.trim()) {
      return;
    }

    try {
      const object = JSON.parse(line);
      this.count += 1;
      this.push(object);
    } catch (error) {
      this.errors += 1;
      console.log(`[JSON] Ошибка разбора: ${error.message}`);
    }
  }
}

class FilterTransform extends Transform {
  constructor(predicate) {
    super({ objectMode: true });
    this.predicate = predicate;
    this.total = 0;
    this.passed = 0;
  }

  _transform(object, encoding, callback) {
    this.total += 1;

    if (this.predicate(object)) {
      this.passed += 1;
      this.push(object);
    }

    callback();
  }
}

class ObjectSink extends Writable {
  constructor(prefix = '[OBJECT]') {
    super({ objectMode: true });
    this.prefix = prefix;
    this.count = 0;
  }

  _write(object, encoding, callback) {
    this.count += 1;
    console.log(`${this.prefix} ${JSON.stringify(object)}`);
    callback();
  }
}

function transformString(input) {
  return new Promise((resolve, reject) => {
    const transform = new UpperCaseTransform();
    const output = [];

    transform.on('data', (chunk) => output.push(chunk.toString('utf8')));
    transform.on('end', () => resolve(output.join('')));
    transform.on('error', reject);
    transform.end(input);
  });
}

function createSource(lines) {
  return Readable.from(lines.map((line) => `${line}\n`), { objectMode: false });
}

async function main() {
  console.log('=== Демонстрация Transform-потока ===');

  for (const input of ['группа 478', 'студент Филеня']) {
    const output = await transformString(input);
    console.log(`Вход:  "${input}"`);
    console.log(`Выход: "${output}"\n`);
  }

  const students = [
    { id: 1, name: 'Иван', group: GROUP },
    { id: 2, name: 'Мария', group: '479' },
    { id: 3, name: 'Петр', group: GROUP }
  ];
  const lines = students.map((student) => JSON.stringify(student));

  console.log('=== Демонстрация Object Mode ===');

  const parser = new JsonParserTransform();
  const parserSink = new ObjectSink('[OBJECT]');
  await pipeline(createSource(lines), parser, parserSink);

  console.log(`\nПосле фильтрации (только группа ${GROUP}):`);

  const filteredParser = new JsonParserTransform();
  const filter = new FilterTransform((student) => student.group === GROUP);
  const filterSink = new ObjectSink('[OBJECT]');
  await pipeline(createSource(lines), filteredParser, filter, filterSink);

  console.log(`Разобрано JSON-объектов: ${parser.count}`);
  console.log(`После фильтрации: ${filter.passed} из ${filter.total}\n`);

  console.log('=== Демонстрация async iterator ===');

  const asyncSource = Readable.from(['Данные 1', 'Данные 2', 'Данные 3']);
  let index = 0;

  for await (const chunk of asyncSource) {
    index += 1;
    console.log(`[ASYNC] Получен чанк ${index}: "${chunk}"`);
  }

  console.log('[ASYNC] Поток завершён\n');

  console.log('=== Цепочка Transform ===');
  console.log('Читаем → JsonParser → Filter → Записываем');

  const chainLines = Array.from({ length: 10 }, (_, itemIndex) => JSON.stringify({
    id: itemIndex + 1,
    name: `Студент ${itemIndex + 1}`,
    group: itemIndex % 4 === 0 ? '479' : GROUP
  }));

  const chainParser = new JsonParserTransform();
  const chainFilter = new FilterTransform((student) => student.group === GROUP);
  const chainSink = new ObjectSink('[CHAIN]');

  await pipeline(createSource(chainLines), chainParser, chainFilter, chainSink);

  console.log(`✔ Обработано ${chainFilter.total} строк, оставлено ${chainFilter.passed}, отфильтровано ${chainFilter.total - chainFilter.passed}`);
}

main().catch((error) => {
  console.error(`[ERROR] ${error.message}`);
});
