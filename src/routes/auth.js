const Router = require('@koa/router');
const controller = require('../controllers/authController');
const { validate } = require('../middleware/validation');
const { authMiddleware } = require('../middleware/auth');
const { register, login, refresh } = require('../validation/schemas');

const router = new Router({ prefix: '/api/auth' });

router.post('/register', validate(register), controller.register);
router.post('/login', validate(login), controller.login);
router.post('/refresh', validate(refresh), controller.refresh);
router.post('/logout', authMiddleware, controller.logout);
router.get('/me', authMiddleware, controller.me);

module.exports = router;
