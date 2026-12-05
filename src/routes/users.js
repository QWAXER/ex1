const Router = require('@koa/router');
const controller = require('../controllers/userController');
const { validate } = require('../middleware/validation');
const { authMiddleware, requireSelfOrRole } = require('../middleware/auth');
const { createUser, updateUser, listQuery, searchQuery } = require('../validation/schemas');
const upload = require('../middleware/upload');

const router = new Router({ prefix: '/api/users' });

router.get('/', validate(listQuery, 'query'), controller.list);
router.get('/search', validate(searchQuery, 'query'), controller.search);
router.get('/stats', controller.stats);
router.get('/export', controller.exportUsers);

router.post('/import', authMiddleware, controller.importUsers);
router.post('/', authMiddleware, validate(createUser), controller.create);

router.get('/:id', controller.get);
router.put(
  '/:id',
  authMiddleware,
  requireSelfOrRole('admin'),
  validate(updateUser),
  controller.update
);
router.delete('/:id', authMiddleware, requireSelfOrRole('admin'), controller.remove);
router.post(
  '/:id/avatar',
  authMiddleware,
  requireSelfOrRole('admin'),
  upload.single('avatar'),
  controller.uploadAvatar
);

module.exports = router;
