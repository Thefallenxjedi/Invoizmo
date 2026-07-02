import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { deleteAccountSchema } from '../auth/auth.schema.js';
import { deleteMe, exportMe, getMe } from './user.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMe);
router.get('/me/export', exportMe);
router.delete('/me', validate(deleteAccountSchema), deleteMe);

export default router;
