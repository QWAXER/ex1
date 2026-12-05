const { connect, close, getDb, ensureIndexes } = require('../src/db');

async function prepareDatabase() {
  await connect();
  await getDb().dropDatabase();
  await ensureIndexes();
}

async function clearUsers() {
  await getDb().collection('users').deleteMany({});
}

async function teardownDatabase() {
  await getDb().dropDatabase();
  await close();
}

module.exports = { prepareDatabase, clearUsers, teardownDatabase };
