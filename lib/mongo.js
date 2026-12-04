const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/bbmo_01_23';
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';

function createClient(options = {}) {
  const { uri: uriOverride, ...clientOptions } = options;
  return new MongoClient(uriOverride || uri, {
    serverSelectionTimeoutMS: 5000,
    heartbeatFrequencyMS: Number(process.env.HEARTBEAT_MS || 2000),
    ...clientOptions,
  });
}

function badUri() {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:wrong-password@');
}

module.exports = { uri, dbName, createClient, badUri, MongoClient };
