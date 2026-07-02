import { Router } from 'express';
import { stripeWebhook } from './payment.controller.js';

const router = Router();

router.post('/webhook', stripeWebhook);

export default router;
