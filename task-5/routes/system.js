const Router = require('@koa/router');
const controller = require('../controllers/system-controller');

const router = new Router();

router.get('/api/cache/stats', controller.cacheStats);
router.get('/api/metrics', controller.metrics);

module.exports = router;
