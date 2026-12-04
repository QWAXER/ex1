const Router = require('@koa/router');
const controller = require('../controllers/student-controller');
const { validateStudent, validateBatch } = require('../middleware/validation');

const router = new Router({ prefix: '/api/students' });

router.get('/stats', controller.stats);
router.get('/search', controller.search);
router.post('/batch', validateBatch(), controller.batch);

router.get('/', controller.list);
router.post('/', validateStudent(), controller.create);
router.get('/:id', controller.getById);
router.put('/:id', validateStudent({ partial: true }), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
