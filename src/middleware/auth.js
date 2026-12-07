const { verifyAccessToken } = require('../utils/jwt');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');

async function authMiddleware(ctx, next) {
  const header = ctx.get('Authorization');

  if (!header || !header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Unauthorized');
  }

  const token = header.slice(7).trim();

  try {
    const payload = verifyAccessToken(token);

    if (payload.type !== 'access') {
      throw new Error('Неверный тип токена');
    }

    ctx.user = {
      id: payload.userId,
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
    };
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Token expired, please refresh');
    }
    throw new UnauthorizedError('Invalid token');
  }

  await next();
}

async function optionalAuthMiddleware(ctx, next) {
  const header = ctx.get('Authorization');

  if (header && header.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(header.slice(7).trim());
      if (payload.type === 'access') {
        ctx.user = {
          id: payload.userId,
          userId: payload.userId,
          email: payload.email,
          role: payload.role,
        };
      }
    } catch (error) {
      ctx.user = null;
    }
  }

  await next();
}

function requireRole(...roles) {
  return async (ctx, next) => {
    if (!ctx.user) {
      throw new UnauthorizedError('Unauthorized');
    }

    if (!roles.includes(ctx.user.role)) {
      throw new ForbiddenError(`Forbidden: ${roles.join(' or ')} role required`);
    }

    await next();
  };
}

function requireSelfOrRole(...roles) {
  return async (ctx, next) => {
    if (!ctx.user) {
      throw new UnauthorizedError('Unauthorized');
    }

    const isOwner = String(ctx.params.id) === String(ctx.user.userId);

    if (!isOwner && !roles.includes(ctx.user.role)) {
      throw new ForbiddenError('Forbidden: insufficient permissions');
    }

    await next();
  };
}

module.exports = {
  authMiddleware,
  optionalAuthMiddleware,
  requireRole,
  requireSelfOrRole,
};
