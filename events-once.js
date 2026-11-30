const { EventEmitter } = require('events');

const GROUP = '478';

const emitter = new EventEmitter();
let onCalls = 0;
let onceCalls = 0;

function onTick(number) {
  onCalls += 1;
  console.log(`[tick #${number}] on-слушатель`);
}

function onceTick(number) {
  onceCalls += 1;
  console.log(`[tick #${number}] once-слушатель`);
}

console.log('=== Сравнение on и once ===');
emitter.on('tick', onTick);
emitter.once('tick', onceTick);

for (let number = 1; number <= 3; number += 1) {
  emitter.emit('tick', number);
}

console.log('');
console.log(`on-слушатель вызван: ${onCalls} раза`);
console.log(`once-слушатель вызван: ${onceCalls} раз`);

console.log('');
console.log('=== Управление подписками ===');

const manage = new EventEmitter();

function firstManagerListener() {
  console.log('[manage] Первый слушатель');
}

function secondManagerListener() {
  console.log('[manage] Второй слушатель');
}

function groupListener() {
  console.log(`[manage] Слушатель группы ${GROUP}`);
}

manage.on('manage', firstManagerListener);
manage.on('manage', secondManagerListener);
manage.on('manage', groupListener);

const names = manage.listeners('manage').map((listener) => listener.name).join(', ');
console.log(`Слушатели события "manage": ${names}`);
console.log(`Слушателей до удаления: ${manage.listenerCount('manage')}`);

manage.removeListener('manage', secondManagerListener);
console.log(`Слушателей после удаления одного: ${manage.listenerCount('manage')}`);

manage.removeAllListeners('manage');
console.log(`Слушателей после removeAllListeners: ${manage.listenerCount('manage')}`);

console.log('');
console.log('=== Порядок вызова ===');

const ordered = new EventEmitter();

ordered.on('order', () => {
  console.log(`1. [${GROUP}] Первый слушатель (группа ${GROUP})`);
});

ordered.on('order', () => {
  console.log('2. Второй слушатель');
});

ordered.on('order', () => {
  console.log('3. Третий слушатель');
});

ordered.emit('order');
