export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_REQUEST: 'INVALID_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  REFRESH_TOKEN_INVALID: 'REFRESH_TOKEN_INVALID',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  CONFIRM_TEXT_MISMATCH: 'CONFIRM_TEXT_MISMATCH',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: ErrorCode,
    message: string,
    public fields?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function successResponse<T>(data: T) {
  return { success: true as const, data };
}

export function paginatedResponse<T>(
  data: T[],
  pagination: { total: number; page: number; limit: number; totalPages: number },
) {
  return { success: true as const, data, pagination };
}
