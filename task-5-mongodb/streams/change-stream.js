const { getDb } = require('../config/db');
const metrics = require('../middleware/metrics');

async function startChangeStream(broadcast) {
  const stream = getDb()
    .collection('students')
    .watch(
      [{ $match: { operationType: { $in: ['insert', 'update', 'delete', 'replace'] } } }],
      { fullDocument: 'updateLookup' }
    );

  stream.on('error', (error) => {
    console.error(`[CHANGE STREAM] ${error.message}`);
  });

  (async () => {
    for await (const change of stream) {
      metrics.state.changeEvents += 1;

      const event = {
        type: change.operationType,
        documentId: change.documentKey._id.toString(),
        document: change.fullDocument || null,
        at: new Date().toISOString(),
      };

      console.log(`[CHANGE] ${event.type}: ${event.documentId}`);
      broadcast(event);
    }
  })().catch((error) => {
    console.error(`[CHANGE STREAM] ${error.message}`);
  });

  return stream;
}

module.exports = { startChangeStream };
