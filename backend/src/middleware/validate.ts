import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError, ErrorCodes } from '../utils/errors.js';

type RequestPart = 'body' | 'query' | 'params';

export function validate(schema: ZodType, part: RequestPart = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const fields: Record<string, string[]> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || part;
        fields[key] = fields[key] ?? [];
        fields[key].push(issue.message);
      }
      next(new AppError(400, ErrorCodes.VALIDATION_ERROR, 'Validation failed', fields));
      return;
    }
    if (part === 'body') {
      req.body = result.data;
    } else if (part === 'params') {
      req.params = result.data as Request['params'];
    }
    // Express 5: req.query is read-only — parse-only validation, do not assign
    next();
  };
}
