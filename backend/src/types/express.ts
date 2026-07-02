import type { Request } from 'express';

export interface AuthUser {
  _id: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface User extends AuthUser {}
    interface Request {
      user?: AuthUser;
      oauthResult?: { accessToken: string; refreshToken: string };
    }
  }
}

export function getUserId(req: Request): string {
  if (!req.user?._id) {
    throw new Error('User not authenticated');
  }
  return req.user._id;
}

export function getParamId(req: Request, key = 'id'): string {
  const value = req.params[key];
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}
