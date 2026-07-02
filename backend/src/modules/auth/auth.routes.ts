import { Router } from 'express';
import { register, login, refresh, logout, googleCallback } from './auth.controller.js';
import { validate } from '../../middleware/validate.js';
import { registerSchema, loginSchema } from './auth.schema.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { googleAuthInit, googleAuthCallback } from '../../config/passport.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/refresh', refresh);
router.post('/logout', requireAuth, logout);

router.get('/google', googleAuthInit);
router.get('/google/callback', googleAuthCallback, googleCallback);

export default router;
