const { MongoClient } = require('mongodb');
const config = require('./config');
const User = require('./models/user');

let client = null;
let database = null;

async function ensureIndexes(db = database) {
  if (!db) {
    throw new Error('MongoDB не подключена');
  }

  return db.collection('users').createIndexes([
    { key: { email: 1 }, name: 'email_1', unique: true },
    {
      key: { name: 'text', email: 'text' },
      name: 'name_email_text',
      weights: { name: 10, email: 5 },
    },
    { key: { group_name: 1 }, name: 'group_name_1' },
    { key: { course: 1 }, name: 'course_1' },
    { key: { age: 1 }, name: 'age_1' },
    { key: { created_at: -1 }, name: 'created_at_-1' },
  ]);
}

async function connect(options = {}) {
  if (database && !options.uri && !options.dbName) {
    return database;
  }

  const uri = options.uri || config.mongoUri;
  const dbName = options.dbName || config.dbName;

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: options.serverSelectionTimeoutMS || 5000,
  });

  await client.connect();
  database = client.db(dbName);
  await database.command({ ping: 1 });
  User.setDb(database);
  await ensureIndexes(database);

  return database;
}

function getDb() {
  if (!database) {
    throw new Error('MongoDB не подключена');
  }
  return database;
}

function getClient() {
  if (!client) {
    throw new Error('MongoDB не подключена');
  }
  return client;
}

async function close() {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

module.exports = { connect, getDb, getClient, close, ensureIndexes };
