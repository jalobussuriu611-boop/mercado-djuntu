export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message) => new HttpError(400, 'bad_request', message);
export const unauthorized = (message = 'Autenticação necessária.') => new HttpError(401, 'unauthorized', message);
export const forbidden = (message = 'Acesso negado.') => new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Recurso não encontrado.') => new HttpError(404, 'not_found', message);
export const conflict = (message) => new HttpError(409, 'conflict', message);

export function requireFields(body, fields) {
  for (const field of fields) {
    const value = body?.[field];
    if (value === undefined || value === null || String(value).trim() === '') {
      throw badRequest(`Campo obrigatório em falta: ${field}`);
    }
  }
}

export function str(value, max = 5000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
