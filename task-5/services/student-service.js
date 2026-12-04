const dao = require('../dao/student-dao');
const cache = require('../middleware/cache');
const metrics = require('../middleware/metrics');
const { getClient } = require('../config/db');

function translate(error) {
  if (error.code === 11000) {
    error.status = 409;
    error.message = 'Документ с таким email уже существует';
  }
  if (error.code === 121) {
    error.status = 400;
    error.message = 'Документ не прошёл валидацию на уровне MongoDB';
  }
  return error;
}

function notFound() {
  const error = new Error('Студент не найден');
  error.status = 404;
  return error;
}

async function findAll(query) {
  return dao.findAll(query);
}

async function findById(id) {
  return dao.findById(id);
}

async function create(data) {
  try {
    const doc = await dao.create(data);
    cache.clear();
    return doc;
  } catch (error) {
    throw translate(error);
  }
}

async function update(id, data) {
  try {
    const doc = await dao.update(id, data);
    if (!doc) {
      throw notFound();
    }
    cache.clear();
    return doc;
  } catch (error) {
    throw translate(error);
  }
}

async function remove(id) {
  try {
    const doc = await dao.delete(id);
    if (!doc) {
      throw notFound();
    }
    cache.clear();
    return doc;
  } catch (error) {
    throw translate(error);
  }
}

async function search(query, limit) {
  return dao.search(query, limit);
}

async function getStats() {
  return dao.getStats();
}

async function batchCreate(items) {
  const session = getClient().startSession();
  metrics.state.transactions += 1;

  try {
    session.startTransaction({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });

    const ids = await dao.batchCreate(items, session);
    await session.commitTransaction();
    metrics.state.committed += 1;
    cache.clear();

    return ids;
  } catch (error) {
    await session.abortTransaction();
    metrics.state.aborted += 1;
    throw translate(error);
  } finally {
    await session.endSession();
  }
}

module.exports = { findAll, findById, create, update, remove, search, getStats, batchCreate };
