import { z } from 'zod';

/** Treat missing or empty query string as undefined (Postman sends status=). */
export function optionalQueryString() {
  return z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? undefined : val),
    z.string().optional(),
  );
}

export function optionalQueryEnum<T extends [string, ...string[]]>(values: T) {
  return z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? undefined : val),
    z.enum(values).optional(),
  );
}

/** Optional ObjectId in body — omit or empty string means undefined. */
export function optionalObjectId() {
  return z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? undefined : val),
    z.string().regex(/^[a-f\d]{24}$/i).optional(),
  );
}
