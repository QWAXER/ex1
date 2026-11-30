const { EventEmitter } = require('events');

const GROUP = '478';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class PluginManager extends EventEmitter {
  constructor() {
    super();
    this.plugins = new Map();

    this.on('newListener', (event) => {
      if (event === 'newListener' || event === 'removeListener') {
        return;
      }
      console.log(`[newListener] Добавлен слушатель "${event}"`);
    });

    this.on('removeListener', (event) => {
      if (event === 'newListener' || event === 'removeListener') {
        return;
      }
      console.log(`[removeListener] Удалён слушатель "${event}"`);
    });
  }

  register(plugin) {
    this.plugins.set(plugin.name, plugin);
    this.emit('plugin:registered', plugin);
    this.on(plugin.event, plugin.handler);
  }

  unregister(name) {
    const plugin = this.plugins.get(name);

    if (!plugin) {
      return;
    }

    this.removeListener(plugin.event, plugin.handler);
    this.plugins.delete(name);
    this.emit('plugin:removed', plugin);
  }
}

async function demoAsyncListeners() {
  console.log('');
  console.log('=== Асинхронные слушатели ===');

  const bus = new EventEmitter();
  let asyncFinished = false;

  bus.on('async', async () => {
    await delay(100);
    asyncFinished = true;
    console.log(`[${GROUP}] async-слушатель завершён через 100ms`);
  });

  bus.on('deferred', () => {
    setImmediate(() => {
      console.log(`[${GROUP}] setImmediate-слушатель выполнен после emit`);
    });
  });

  console.log(`[${GROUP}] emit вызван (не ждёт async-слушатель)`);
  bus.emit('async');
  console.log(`[${GROUP}] синхронный код после emit выполнился сразу`);

  bus.emit('deferred');
  await delay(250);

  console.log(`[${GROUP}] проверка завершения async-слушателя: ${asyncFinished}`);
}

async function main() {
  console.log(`=== Система плагинов (группа ${GROUP}) ===`);

  const manager = new PluginManager();

  manager.on('plugin:registered', (plugin) => {
    console.log(`[PLUGIN] Зарегистрирован: ${plugin.name}`);
  });

  manager.on('plugin:removed', (plugin) => {
    console.log(`[PLUGIN] Удалён: ${plugin.name}`);
  });

  console.log('');

  manager.register({
    name: 'LoggerPlugin',
    event: 'log',
    handler: (message) => {
      console.log(`[PLUGIN] [${GROUP}] LoggerPlugin: ${message}`);
    }
  });

  console.log('');
  manager.emit('log', 'запись в журнал');
  console.log('');

  manager.register({
    name: 'AlertPlugin',
    event: 'alert',
    handler: (message) => {
      console.log(`[PLUGIN] [${GROUP}] AlertPlugin: ${message}`);
    }
  });

  console.log('');
  manager.unregister('LoggerPlugin');
  console.log('');

  console.log('=== Демонстрация утечки ===');

  const leaky = new EventEmitter();
  leaky.setMaxListeners(2000);

  for (let index = 0; index < 10; index += 1) {
    leaky.on('leak', () => {});
  }

  console.log(`Слушателей до: ${leaky.listenerCount('leak')}`);

  for (let index = 0; index < 1000; index += 1) {
    leaky.on('leak', () => {});
  }

  console.log(`Слушателей после добавления 1000: ${leaky.listenerCount('leak')}`);

  leaky.removeAllListeners('leak');
  console.log(`Слушателей после removeAllListeners: ${leaky.listenerCount('leak')}`);

  await demoAsyncListeners();
}

main();
