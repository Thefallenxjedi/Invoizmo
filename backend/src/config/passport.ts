import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import type { Request, Response, NextFunction } from 'express';
import { env, isGoogleOAuthEnabled } from '../config/env.js';
import {
  findOrCreateGoogleUser,
  generateOAuthState,
  setRefreshCookie,
} from '../modules/auth/auth.service.js';
import { OAUTH_STATE_COOKIE } from '../modules/auth/auth.controller.js';

export function configurePassport(): void {
  if (!isGoogleOAuthEnabled || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CALLBACK_URL) {
    return;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        callbackURL: env.GOOGLE_CALLBACK_URL,
        passReqToCallback: true,
      },
      async (req, _accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) {
            return done(new Error('Google account has no email'));
          }
          const result = await findOrCreateGoogleUser({
            googleId: profile.id,
            email,
            name: profile.displayName,
          });
          req.oauthResult = {
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
          };
          return done(null, false);
        } catch (err) {
          return done(err as Error);
        }
      },
    ),
  );
}

export function googleAuthInit(req: Request, res: Response, next: NextFunction) {
  if (!isGoogleOAuthEnabled) {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Google OAuth not configured' } });
    return;
  }
  const state = generateOAuthState();
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/api/v1/auth',
  });
  passport.authenticate('google', { scope: ['profile', 'email'], state, session: false })(req, res, next);
}

export function googleAuthCallback(req: Request, res: Response, next: NextFunction) {
  passport.authenticate('google', { session: false }, (err: Error | null) => {
    if (err) {
      return res.redirect(`${env.CLIENT_URL}/login?error=oauth_failed`);
    }
    if (req.oauthResult?.refreshToken) {
      setRefreshCookie(res, req.oauthResult.refreshToken);
    }
    next();
  })(req, res, next);
}
