const fs = require('fs');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

module.exports = async () => {
  const server = await MongoMemoryServer.create({
    instance: { dbName: 'bbmo_01_23_test' },
  });

  global.__MONGOD__ = server;

  fs.writeFileSync(
    path.join(__dirname, '.mongo-uri'),
    server.getUri(),
    'utf8'
  );
};
