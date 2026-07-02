import * as Sentry from '@sentry/node';
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import { corsOrigins, env } from './config/env.js';
import { isDBReady } from './config/db.js';
import { configurePassport } from './config/passport.js';
import apiRouter from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sanitizeRequest } from './middleware/sanitizeRequest.js';

export function createApp(): Express {
  const app = express();

  if (env.SENTRY_DSN) {
    Sentry.init({
      dsn: env.SENTRY_DSN,
      environment: env.NODE_ENV,
      tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
      beforeSend(event) {
        if (event.request?.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
        }
        return event;
      },
    });
    Sentry.setupExpressErrorHandler(app);
  }

  app.get('/health', (_req, res) => {
    res.status(200).json({ success: true, data: { status: 'ok' } });
  });

  app.get('/ready', (_req, res) => {
    if (isDBReady()) {
      res.status(200).json({ success: true, data: { status: 'ready' } });
    } else {
      res.status(503).json({
        success: false,
        error: { code: 'NOT_READY', message: 'Database not connected' },
      });
    }
  });

  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );
  app.use(cookieParser());
  app.use((req, res, next) => {
    if (req.originalUrl.startsWith('/api/v1/payments/webhook')) {
      express.raw({ type: 'application/json' })(req, res, next);
    } else {
      express.json({ limit: '10kb' })(req, res, next);
    }
  });
  app.use(express.urlencoded({ extended: true }));
  app.use(sanitizeRequest);

  if (env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
  }

  configurePassport();
  app.use(passport.initialize());

  const globalLimiter = rateLimit({
    windowMs: 60_000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.path === '/ready',
  });
  app.use('/api', globalLimiter);

  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
  });
  app.use('/api/v1/auth', authLimiter);

  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
