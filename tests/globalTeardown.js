const fs = require('fs');
const path = require('path');

module.exports = async () => {
  const file = path.join(__dirname, '.mongo-uri');

  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }

  if (global.__MONGOD__) {
    await global.__MONGOD__.stop();
  }
};
