import type { NextFunction, Request, Response } from 'express';
import mongoSanitize from 'express-mongo-sanitize';

function sanitizeScalar(value: string): string {
  return value.replace(/\$/g, '_').replace(/\./g, '_');
}

/**
 * express-mongo-sanitize middleware is incompatible with Express 5
 * (it assigns to read-only req.query). Sanitize body/params/query in place instead.
 */
export function sanitizeRequest(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = mongoSanitize.sanitize(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    for (const key of Object.keys(req.params)) {
      const value = req.params[key];
      if (typeof value === 'string') {
        req.params[key] = sanitizeScalar(value);
      }
    }
  }

  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      const value = req.query[key];
      if (typeof value === 'string') {
        req.query[key] = sanitizeScalar(value);
      } else if (Array.isArray(value)) {
        req.query[key] = value.map((item) =>
          typeof item === 'string' ? sanitizeScalar(item) : item,
        );
      }
    }
  }

  next();
}
