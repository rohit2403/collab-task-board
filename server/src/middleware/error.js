import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// Centralised error handler. Must have 4 args for Express to recognise it.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  // Prisma unique-constraint violation.
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'Resource already exists' });
  }
  // Prisma record-not-found.
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Resource not found' });
  }

  if (!env.isTest) {
    console.error('[error]', err);
  }
  return res.status(500).json({ error: 'Internal server error' });
}
