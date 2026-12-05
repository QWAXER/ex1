const Router = require('@koa/router');
const users = require('./users');
const auth = require('./auth');
const admin = require('./admin');
const docs = require('./docs');

const router = new Router();

router.use(users.routes(), users.allowedMethods());
router.use(auth.routes(), auth.allowedMethods());
router.use(admin.routes(), admin.allowedMethods());
router.use(docs.routes(), docs.allowedMethods());

module.exports = router;
