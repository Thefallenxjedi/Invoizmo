import type { Request, Response, NextFunction } from 'express';
import {
  loginUser,
  logoutUser,
  refreshSession,
  registerUser,
  setRefreshCookie,
  clearRefreshCookie,
} from './auth.service.js';
import { successResponse } from '../../utils/errors.js';
import { env } from '../../config/env.js';
import { getUserId } from '../../types/express.js';

const OAUTH_STATE_COOKIE = 'oauth_state';

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await registerUser(req.body);
    setRefreshCookie(res, result.refreshToken);
    res.status(201).json(successResponse({ user: result.user, accessToken: result.accessToken }));
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await loginUser(req.body);
    setRefreshCookie(res, result.refreshToken);
    res.json(successResponse({ user: result.user, accessToken: result.accessToken }));
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.refreshToken as string | undefined;
    const result = await refreshSession(token);
    setRefreshCookie(res, result.refreshToken);
    res.json(successResponse({ accessToken: result.accessToken, user: result.user }));
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.user) {
      const token = req.cookies?.refreshToken as string | undefined;
      await logoutUser(getUserId(req), token);
    }
    clearRefreshCookie(res);
    res.json(successResponse({ message: 'Logged out' }));
  } catch (err) {
    next(err);
  }
}

export function googleCallback(req: Request, res: Response, next: NextFunction) {
  try {
    const stateCookie = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
    const stateQuery = req.query.state as string | undefined;
    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/api/v1/auth' });

    if (!stateCookie || !stateQuery || stateCookie !== stateQuery) {
      res.redirect(`${env.CLIENT_URL}/login?error=oauth_state`);
      return;
    }

    const oauthResult = req.oauthResult;
    if (!oauthResult?.accessToken) {
      res.redirect(`${env.CLIENT_URL}/login?error=oauth_failed`);
      return;
    }

    res.redirect(`${env.CLIENT_URL}/auth/callback?token=${oauthResult.accessToken}`);
  } catch (err) {
    next(err);
  }
}

export { OAUTH_STATE_COOKIE };
