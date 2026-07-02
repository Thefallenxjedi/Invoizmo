import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { env } from '../../config/env.js';
import { User, type IUser, type UserDoc } from '../users/user.model.js';
import { AppError, ErrorCodes } from '../../utils/errors.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt.js';
import { generateSecureToken } from '../../utils/encryption.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_COOKIE = 'refreshToken';

function sanitizeUser(user: IUser) {
  return {
    _id: user._id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getRefreshExpiryDate(): Date {
  const days = env.JWT_REFRESH_EXPIRES_IN.endsWith('d')
    ? parseInt(env.JWT_REFRESH_EXPIRES_IN, 10)
    : 7;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
  });
}

async function hashRefreshToken(token: string): Promise<string> {
  return bcrypt.hash(token, BCRYPT_ROUNDS);
}

async function storeRefreshToken(user: UserDoc, token: string): Promise<void> {
  const tokenHash = await hashRefreshToken(token);
  user.refreshTokens.push({
    tokenHash,
    expiresAt: getRefreshExpiryDate(),
    createdAt: new Date(),
  });
  // Keep only last 5 refresh tokens
  if (user.refreshTokens.length > 5) {
    user.refreshTokens = user.refreshTokens.slice(-5);
  }
  await user.save();
}

async function findMatchingRefreshToken(user: UserDoc, token: string) {
  const now = new Date();
  for (const entry of user.refreshTokens) {
    if (entry.expiresAt < now) continue;
    const match = await bcrypt.compare(token, entry.tokenHash);
    if (match) return entry;
  }
  return null;
}

function issueTokens(user: UserDoc) {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });
  const refreshToken = signRefreshToken(user._id.toString());
  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput) {
  const existing = await User.findOne({ email: input.email.toLowerCase(), isDeleted: false });
  if (existing) {
    throw new AppError(409, ErrorCodes.CONFLICT, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await User.create({
    email: input.email.toLowerCase(),
    passwordHash,
    name: input.name,
    role: 'owner',
  });

  const { accessToken, refreshToken } = issueTokens(user);
  await storeRefreshToken(user, refreshToken);

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function loginUser(input: LoginInput) {
  const user = await User.findOne({ email: input.email.toLowerCase(), isDeleted: false });
  if (!user || !user.passwordHash) {
    throw new AppError(401, ErrorCodes.UNAUTHORIZED, 'Invalid email or password');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(429, ErrorCodes.ACCOUNT_LOCKED, 'Account temporarily locked. Try again later.');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      user.failedLoginAttempts = 0;
    }
    await user.save();
    throw new AppError(401, ErrorCodes.UNAUTHORIZED, 'Invalid email or password');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();

  const { accessToken, refreshToken } = issueTokens(user);
  await storeRefreshToken(user, refreshToken);

  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export async function refreshSession(refreshTokenFromCookie: string | undefined) {
  if (!refreshTokenFromCookie) {
    throw new AppError(401, ErrorCodes.REFRESH_TOKEN_INVALID, 'Refresh token missing');
  }

  const payload = verifyRefreshToken(refreshTokenFromCookie);
  const user = await User.findOne({ _id: payload.sub, isDeleted: false });
  if (!user) {
    throw new AppError(401, ErrorCodes.REFRESH_TOKEN_INVALID, 'Invalid refresh token');
  }

  const match = await findMatchingRefreshToken(user, refreshTokenFromCookie);
  if (!match) {
    // Breach detection: revoke all tokens
    user.refreshTokens = [];
    await user.save();
    throw new AppError(401, ErrorCodes.REFRESH_TOKEN_INVALID, 'Refresh token reuse detected');
  }

  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== match.tokenHash);
  await user.save();

  const { accessToken, refreshToken } = issueTokens(user);
  await storeRefreshToken(user, refreshToken);

  return { accessToken, refreshToken, user: sanitizeUser(user) };
}

export async function logoutUser(userId: string, refreshTokenFromCookie?: string) {
  const user = await User.findOne({ _id: userId, isDeleted: false });
  if (!user) return;

  if (refreshTokenFromCookie) {
    const match = await findMatchingRefreshToken(user, refreshTokenFromCookie);
    if (match) {
      user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== match.tokenHash);
    }
  } else {
    user.refreshTokens = [];
  }
  await user.save();
}

export async function findOrCreateGoogleUser(profile: {
  googleId: string;
  email: string;
  name?: string;
}) {
  let user = await User.findOne({
    $or: [{ googleId: profile.googleId }, { email: profile.email.toLowerCase() }],
    isDeleted: false,
  });

  if (user) {
    if (!user.googleId) {
      user.googleId = profile.googleId;
      await user.save();
    }
  } else {
    user = await User.create({
      email: profile.email.toLowerCase(),
      googleId: profile.googleId,
      name: profile.name,
      role: 'owner',
    });
  }

  const { accessToken, refreshToken } = issueTokens(user);
  await storeRefreshToken(user, refreshToken);
  return { user: sanitizeUser(user), accessToken, refreshToken };
}

export function generateOAuthState(): string {
  return generateSecureToken(16);
}
