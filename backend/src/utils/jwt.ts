import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError, ErrorCodes } from './errors.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload & {
      iat?: number;
      exp?: number;
    };
    return { sub: decoded.sub, email: decoded.email, role: decoded.role };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, ErrorCodes.TOKEN_EXPIRED, 'Access token expired');
    }
    throw new AppError(401, ErrorCodes.TOKEN_INVALID, 'Invalid access token');
  }
}

export function verifyRefreshToken(token: string): { sub: string } {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string; type?: string };
    if (decoded.type !== 'refresh') {
      throw new AppError(401, ErrorCodes.REFRESH_TOKEN_INVALID, 'Invalid refresh token');
    }
    return { sub: decoded.sub };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, ErrorCodes.REFRESH_TOKEN_INVALID, 'Invalid refresh token');
  }
}
