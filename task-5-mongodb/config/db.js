const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/bbmo_01_23';
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';

let client = null;
let database = null;

async function connect() {
  if (database) {
    return database;
  }

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    heartbeatFrequencyMS: Number(process.env.HEARTBEAT_MS || 2000),
  });

  await client.connect();
  database = client.db(dbName);
  await database.command({ ping: 1 });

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

async function ensureIndexes() {
  const { schema } = require('../models/student');
  const database = getDb();
  const existing = await database
    .listCollections({ name: 'students' }, { nameOnly: true })
    .toArray();

  if (existing.length === 0) {
    await database.createCollection('students', {
      validator: { $jsonSchema: schema },
      validationLevel: 'strict',
      validationAction: 'error',
    });
  }

  const students = database.collection('students');

  return students.createIndexes([
    { key: { group_name: 1 }, name: 'group_name_1' },
    { key: { group_name: 1, grade: -1 }, name: 'group_name_1_grade_-1' },
    { key: { email: 1 }, name: 'email_1', unique: true, sparse: true },
    { key: { name: 'text' }, name: 'name_text' },
  ]);
}

async function close() {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

module.exports = { connect, getDb, getClient, ensureIndexes, close, uri, dbName };
