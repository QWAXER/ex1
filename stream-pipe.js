const fs = require('fs');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const GROUP = '478';
const INPUT_FILE = 'input.txt';
const OUTPUT_PIPE = 'output-pipe.txt';
const OUTPUT_PIPE_ERROR = 'output-pipe-error.txt';
const OUTPUT_PIPELINE = 'output-pipeline.txt';
const OUTPUT_PIPELINE_ERROR = 'output-pipeline-error.txt';
const OUTPUT_CHAIN = 'output-chain.txt';
const MISSING_FILE = 'missing.txt';

const line = `Node.js streams lab 21. Group ${GROUP}. Student Filenya Kirill Aleksandrovich.\n`;
let inputText = '';

while (Buffer.byteLength(inputText) < 1024) {
  inputText += line;
}

inputText = inputText.slice(0, 1024);
fs.writeFileSync(INPUT_FILE, inputText, 'utf8');

class UpperCaseTransform extends Transform {
  _transform(chunk, encoding, callback) {
    callback(null, chunk.toString('utf8').toUpperCase());
  }
}

class ReverseTransform extends Transform {
  _transform(chunk, encoding, callback) {
    callback(null, chunk.toString('utf8').split('').reverse().join(''));
  }
}

function copyWithPipe(sourcePath, destinationPath) {
  return new Promise((resolve, reject) => {
    const source = fs.createReadStream(sourcePath);
    const destination = fs.createWriteStream(destinationPath);

    destination.on('finish', resolve);
    destination.on('error', reject);
    source.on('error', reject);
    source.pipe(destination);
  });
}

async function demonstratePipe() {
  console.log('=== Демонстрация pipe() ===');
  console.log(`Чтение: ${INPUT_FILE}`);
  console.log(`Запись: ${OUTPUT_PIPE}`);

  await copyWithPipe(INPUT_FILE, OUTPUT_PIPE);

  const original = fs.readFileSync(INPUT_FILE);
  const copied = fs.readFileSync(OUTPUT_PIPE);

  console.log('✔ Копирование завершено');
  console.log(`Размер: ${fs.statSync(OUTPUT_PIPE).size} байт`);
  console.log(`Содержимое совпадает: ${original.equals(copied)}\n`);
}

function demonstratePipeError() {
  return new Promise((resolve) => {
    console.log('=== Демонстрация pipe() с ошибкой ===');
    console.log(`Чтение: ${MISSING_FILE}`);

    const source = fs.createReadStream(MISSING_FILE);
    const destination = fs.createWriteStream(OUTPUT_PIPE_ERROR);

    source.on('error', (error) => {
      console.log(`✖ Ошибка: ${error.message}`);
      console.log('⚠ Внимание: pipe() не закрыл целевой поток!');
      console.log('⚠ Возможна утечка памяти.');
      console.log(`Состояние потока записи: destroyed=${destination.destroyed}, writableEnded=${destination.writableEnded}\n`);

      destination.once('close', resolve);
      destination.destroy();
    });

    source.pipe(destination);
  });
}

async function demonstratePipeline() {
  console.log('=== Демонстрация pipeline() ===');
  console.log(`Чтение: ${INPUT_FILE}`);
  console.log(`Запись: ${OUTPUT_PIPELINE}`);

  await pipeline(
    fs.createReadStream(INPUT_FILE),
    fs.createWriteStream(OUTPUT_PIPELINE)
  );

  const original = fs.readFileSync(INPUT_FILE);
  const copied = fs.readFileSync(OUTPUT_PIPELINE);

  console.log('✔ Копирование завершено');
  console.log(`Содержимое совпадает: ${original.equals(copied)}\n`);
}

async function demonstratePipelineError() {
  console.log('=== Демонстрация pipeline() с ошибкой ===');
  console.log(`Чтение: ${MISSING_FILE}`);

  const source = fs.createReadStream(MISSING_FILE);
  const destination = fs.createWriteStream(OUTPUT_PIPELINE_ERROR);

  try {
    await pipeline(source, destination);
  } catch (error) {
    console.log(`✖ Ошибка: ${error.message}`);
    console.log('✔ Все потоки автоматически закрыты');
    console.log('✔ Утечек нет');
    console.log(`Состояние потоков: source.destroyed=${source.destroyed}, destination.destroyed=${destination.destroyed}\n`);
  }
}

function demonstrateChain() {
  return new Promise((resolve, reject) => {
    console.log('=== Цепочка потоков ===');
    console.log(`${INPUT_FILE} → uppercase → reverse → ${OUTPUT_CHAIN}`);

    const source = fs.createReadStream(INPUT_FILE);
    const upperCase = new UpperCaseTransform();
    const reverse = new ReverseTransform();
    const destination = fs.createWriteStream(OUTPUT_CHAIN);

    destination.on('finish', () => {
      console.log('✔ Обработка завершена');
      console.log(`Размер результата: ${fs.statSync(OUTPUT_CHAIN).size} байт\n`);
      resolve();
    });

    destination.on('error', reject);
    source.on('error', reject);
    upperCase.on('error', reject);
    reverse.on('error', reject);

    source.pipe(upperCase).pipe(reverse).pipe(destination);
  });
}

async function main() {
  await demonstratePipe();
  await demonstratePipeError();
  await demonstratePipeline();
  await demonstratePipelineError();
  await demonstrateChain();

  console.log('=== Содержимое выходных файлов ===');

  for (const file of [OUTPUT_PIPE, OUTPUT_PIPELINE, OUTPUT_CHAIN]) {
    const content = fs.readFileSync(file, 'utf8').slice(0, 80).replace(/\n/g, ' ');
    console.log(`${file}: ${content}...`);
  }
}

main().catch((error) => {
  console.error(`[ERROR] ${error.message}`);
});
