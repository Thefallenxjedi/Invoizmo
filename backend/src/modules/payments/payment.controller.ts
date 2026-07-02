import type { Request, Response, NextFunction } from 'express';
import { createPaymentLink } from './payment.service.js';
import { successResponse } from '../../utils/errors.js';
import { getParamId, getUserId } from '../../types/express.js';

export async function createInvoicePaymentLink(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await createPaymentLink(getUserId(req), getParamId(req));
    res.json(successResponse(result));
  } catch (err) {
    next(err);
  }
}

export async function stripeWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = req.headers['stripe-signature'] as string | undefined;
    const rawBody = req.body as Buffer;
    const { handleStripeWebhook } = await import('./payment.service.js');
    const result = await handleStripeWebhook(rawBody, signature);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
