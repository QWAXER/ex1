const http = require('http');
const os = require('os');
const { EventEmitter } = require('events');

const GROUP = '478';
const PORT = Number(process.env.PORT) || 3000;

class EventBus extends EventEmitter {
  constructor(group) {
    super();
    this.group = group;
    this.entries = new Map();
    this.anyListeners = [];
    this.metrics = new Map();
    this.total = 0;
    this.sequence = 0;

    this.on('error', (error, eventName) => {
      console.log(`[ERROR] [${this.group}] Ошибка в слушателе "${eventName}": ${error.message}`);
    }, 100);
  }

  on(event, listener, priority = 0) {
    if (!this.entries.has(event)) {
      this.entries.set(event, []);
    }

    this.entries.get(event).push({
      listener,
      priority,
      once: false,
      sequence: this.sequence
    });
    this.sequence += 1;

    return this;
  }

  once(event, listener, priority = 0) {
    if (!this.entries.has(event)) {
      this.entries.set(event, []);
    }

    this.entries.get(event).push({
      listener,
      priority,
      once: true,
      sequence: this.sequence
    });
    this.sequence += 1;

    return this;
  }

  onAny(listener) {
    this.anyListeners.push(listener);
    return this;
  }

  offAny(listener) {
    this.anyListeners = this.anyListeners.filter((item) => item !== listener);
    return this;
  }

  off(event, listener) {
    const entries = this.entries.get(event);

    if (entries) {
      const index = entries.findIndex((entry) => entry.listener === listener);

      if (index !== -1) {
        entries.splice(index, 1);
      }
    }

    return this;
  }

  listeners(event) {
    return (this.entries.get(event) || []).map((entry) => entry.listener);
  }

  listenerCount(event) {
    return (this.entries.get(event) || []).length;
  }

  removeAllListeners(event) {
    if (event === undefined) {
      this.entries.clear();
      this.anyListeners = [];
    } else {
      this.entries.delete(event);
    }

    return this;
  }

  emit(event, ...args) {
    const entries = (this.entries.get(event) || []).slice();

    if (event === 'error' && entries.length === 0) {
      throw args[0] instanceof Error ? args[0] : new Error(String(args[0]));
    }

    const hadListeners = entries.length > 0;

    entries.sort((left, right) => {
      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }
      return left.sequence - right.sequence;
    });

    entries.forEach((entry) => {
      if (entry.once) {
        this.removeEntry(event, entry);
      }

      try {
        entry.listener.apply(this, args);
      } catch (error) {
        this.handleListenerError(event, error);
      }
    });

    this.anyListeners.slice().forEach((listener) => {
      try {
        listener.call(this, event, ...args);
      } catch (error) {
        this.handleListenerError(event, error);
      }
    });

    this.recordMetric(event);

    return hadListeners;
  }

  removeEntry(event, target) {
    const entries = this.entries.get(event);

    if (!entries) {
      return;
    }

    const index = entries.indexOf(target);

    if (index !== -1) {
      entries.splice(index, 1);
    }
  }

  recordMetric(event) {
    const metric = this.metrics.get(event) || { calls: 0, errors: 0, lastCall: null };
    metric.calls += 1;
    metric.lastCall = new Date();
    this.metrics.set(event, metric);
    this.total += 1;
  }

  handleListenerError(event, error) {
    const metric = this.metrics.get(event) || { calls: 0, errors: 0, lastCall: null };
    metric.errors += 1;
    this.metrics.set(event, metric);

    if (event === 'error') {
      console.log(`[ERROR] [${this.group}] Ошибка в слушателе "error": ${error.message}`);
      return;
    }

    const errorEntries = (this.entries.get('error') || []).slice();
    errorEntries.sort((left, right) => right.priority - left.priority);

    errorEntries.forEach((entry) => {
      if (entry.once) {
        this.removeEntry('error', entry);
      }

      try {
        entry.listener.call(this, error, event);
      } catch (nestedError) {
        console.log(`[ERROR] [${this.group}] Ошибка в слушателе "error": ${nestedError.message}`);
      }
    });
  }

  getMetrics() {
    const events = {};
    const errors = {};
    let total = 0;
    let lastCall = null;

    this.metrics.forEach((metric, event) => {
      events[event] = metric.calls;
      errors[event] = metric.errors;
      total += metric.calls;

      if (metric.lastCall && (!lastCall || metric.lastCall > lastCall)) {
        lastCall = metric.lastCall;
      }
    });

    const listeners = {};

    this.entries.forEach((entries, event) => {
      if (entries.length > 0) {
        listeners[event] = entries.length;
      }
    });

    return {
      group: this.group,
      events,
      total,
      errors,
      listeners,
      lastCall: lastCall ? lastCall.toISOString() : null
    };
  }
}

function pluralizeCalls(count) {
  const lastTwo = count % 100;
  const lastOne = count % 10;

  if (lastTwo >= 11 && lastTwo <= 14) {
    return 'вызовов';
  }

  if (lastOne === 1) {
    return 'вызов';
  }

  if (lastOne >= 2 && lastOne <= 4) {
    return 'вызова';
  }

  return 'вызовов';
}

function systemSnapshot() {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();

  return {
    platform: os.platform(),
    arch: os.arch(),
    cores: os.cpus().length,
    totalMemoryGB: Number((totalMemory / 1024 ** 3).toFixed(2)),
    freeMemoryGB: Number((freeMemory / 1024 ** 3).toFixed(2)),
    usedPercent: Number((((totalMemory - freeMemory) / totalMemory) * 100).toFixed(1)),
    loadavg: os.loadavg()
  };
}

const bus = new EventBus(GROUP);

console.log(`=== EventBus (группа ${GROUP}) ===`);
console.log('');
console.log('--- Приоритеты ---');

bus.on('priority', () => {
  console.log('[priority 0]  Низкий приоритет');
}, 0);

bus.on('priority', () => {
  console.log('[priority 10] Высокий приоритет');
}, 10);

bus.on('priority', () => {
  console.log('[priority 5]  Средний приоритет');
}, 5);

bus.emit('priority');

console.log('');
console.log('--- Wildcard ---');

const anyLogger = (event, ...args) => {
  console.log(`[onAny] Событие "${event}" с аргументами: ${JSON.stringify(args)}`);
};

bus.on('greet', (name) => {
  console.log(`[greet] Привет, ${name}!`);
});

bus.on('info', (group) => {
  console.log(`[info] Группа: ${group}`);
});

bus.onAny(anyLogger);
bus.emit('greet', 'Кирилл');
bus.emit('info', GROUP);
bus.offAny(anyLogger);

console.log('');
console.log('--- Once-кэш ---');

let onceCalls = 0;

bus.on('tick', (number) => {
  console.log(`[tick] Вызов ${number}`);
});

bus.once('tick', () => {
  onceCalls += 1;
});

bus.emit('tick', 1);
bus.emit('tick', 2);
bus.emit('tick', 3);

console.log(`once-слушатель вызван: ${onceCalls} раз`);

console.log('');
console.log('--- Обработка ошибок ---');

bus.on('test', () => {
  throw new Error('Сбой в слушателе test');
}, 5);

bus.on('test2', () => {
  throw new Error('Сбой в слушателе test2');
}, 5);

bus.emit('test');
bus.emit('test2');

console.log('');
console.log('--- Метрики ---');

const metrics = bus.getMetrics();

Object.entries(metrics.events).forEach(([event, calls]) => {
  const errorSuffix = metrics.errors[event] > 0 ? ` (${metrics.errors[event]} ошибка)` : '';
  console.log(`${event}: ${calls} ${pluralizeCalls(calls)}${errorSuffix}`);
});

console.log(`Всего событий: ${metrics.total}`);
console.log(`Слушателей активно: ${JSON.stringify(metrics.listeners)}`);

console.log('');
console.log('--- Интеграция с os и http ---');

bus.on('system:monitor', (snapshot) => {
  console.log(
    `[OS] [${GROUP}] ${snapshot.platform}/${snapshot.arch}, ${snapshot.cores} ядер, ` +
    `RAM: ${snapshot.usedPercent}% (${snapshot.freeMemoryGB} ГБ свободно)`
  );
});

bus.on('request', (method, url) => {
  console.log(`[HTTP] [${GROUP}] ${method} ${url}`);
});

bus.emit('system:monitor', systemSnapshot());

const server = http.createServer((request, response) => {
  const url = (request.url || '/').split('?')[0];
  bus.emit('request', request.method, url);

  if (url === '/metrics') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(bus.getMetrics(), null, 2));
    return;
  }

  if (url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(`<h1>EventBus (группа ${GROUP})</h1><p><a href="/metrics">GET /metrics</a></p>`);
    return;
  }

  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('Not found');
});

server.listen(PORT, () => {
  console.log(`[HTTP] [${GROUP}] Сервер запущен: http://localhost:${PORT}/metrics`);
});
