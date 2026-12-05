const authService = require('../services/authService');

async function register(ctx) {
  const result = await authService.register(ctx.request.body, ctx.ip);
  ctx.status = 201;
  ctx.body = result;
}

async function login(ctx) {
  const { email, password } = ctx.request.body;
  ctx.body = await authService.login(email, password, ctx.ip);
}

async function refresh(ctx) {
  const { refreshToken } = ctx.request.body;
  ctx.body = await authService.refresh(refreshToken, ctx.ip);
}

async function logout(ctx) {
  ctx.body = await authService.logout(ctx.user.userId, ctx.ip);
}

async function me(ctx) {
  ctx.body = { data: await authService.me(ctx.user.userId) };
}

module.exports = { register, login, refresh, logout, me };
