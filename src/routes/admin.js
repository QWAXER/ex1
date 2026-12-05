const Router = require('@koa/router');
const controller = require('../controllers/adminController');
const { validate } = require('../middleware/validation');
const { authMiddleware, requireRole } = require('../middleware/auth');
const { listQuery } = require('../validation/schemas');

const router = new Router({ prefix: '/api/admin' });

router.get(
  '/users',
  authMiddleware,
  requireRole('admin'),
  validate(listQuery, 'query'),
  controller.listUsers
);

module.exports = router;
