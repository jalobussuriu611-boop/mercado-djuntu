import { getSessionUser } from '../services/sessions.js';
import { forbidden, unauthorized } from '../utils/http.js';

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : (req.query.token || null);
  req.user = getSessionUser(token);
  req.sessionToken = token;
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden('Permissões insuficientes.'));
    next();
  };
}
