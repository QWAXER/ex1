const { EventEmitter } = require('events');

const GROUP = '478';
const STUDENT = 'Филеня Кирилл Александрович';

const emitter = new EventEmitter();

emitter.on('greet', (name) => {
  console.log(`[greet] Привет, ${name}!`);
});

emitter.on('info', () => {
  console.log(`[info] Группа: ${GROUP}`);
  console.log(`[info] Студент: ${STUDENT}`);
});

emitter.on('bye', () => {
  console.log('[bye] До свидания!');
});

console.log(`=== Демонстрация EventEmitter (группа ${GROUP}) ===`);
console.log('');
const greetHandled = emitter.emit('greet', 'Кирилл');
emitter.emit('info');
emitter.emit('bye');
console.log('');
console.log(`Событие "unknown" без слушателей: ${emitter.emit('unknown')}`);
console.log(`Событие "greet" со слушателями: ${greetHandled}`);
