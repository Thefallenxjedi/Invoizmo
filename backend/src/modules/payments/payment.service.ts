import Stripe from 'stripe';
import { Types } from 'mongoose';
import { env, isStripeEnabled } from '../../config/env.js';
import { StripeEvent } from '../shared/shared.models.js';
import { assertOwnership } from '../../utils/ownershipCheck.js';
import { Invoice } from '../invoices/invoice.model.js';
import { markInvoicePaid } from '../invoices/invoice.service.js';
import { AppError, ErrorCodes } from '../../utils/errors.js';
import { logger } from '../../config/logger.js';

let stripe: Stripe | null = null;

function getStripe(): Stripe {
  if (!isStripeEnabled || !env.STRIPE_SECRET_KEY) {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Stripe is not configured');
  }
  if (!stripe) {
    stripe = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripe;
}

export async function createPaymentLink(userId: string, invoiceId: string) {
  const invoice = await assertOwnership(Invoice, invoiceId, userId);

  if (invoice.status !== 'sent' && invoice.status !== 'overdue') {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Payment link only for sent or overdue invoices');
  }

  if (invoice.paymentLinkUrl && invoice.stripeCheckoutSessionId) {
    return { url: invoice.paymentLinkUrl, sessionId: invoice.stripeCheckoutSessionId };
  }

  const stripeClient = getStripe();
  let session: Stripe.Checkout.Session;
  try {
    session = await stripeClient.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: invoice.currency,
            product_data: {
              name: `Invoice ${invoice.invoiceNumber}`,
              description: `Payment for ${invoice.clientName}`,
            },
            unit_amount: invoice.totalCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${env.CLIENT_URL}/invoices/${invoice._id}?payment=success`,
      cancel_url: `${env.CLIENT_URL}/invoices/${invoice._id}?payment=cancelled`,
      metadata: {
        invoiceId: invoice._id.toString(),
        userId: userId,
      },
    });
  } catch (err) {
    logger.warn('Stripe checkout session failed', { err, invoiceId });
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Stripe payment link failed — check API keys');
  }

  invoice.paymentLinkUrl = session.url ?? undefined;
  invoice.stripeCheckoutSessionId = session.id;
  await invoice.save();

  return { url: session.url, sessionId: session.id };
}

export async function handleStripeWebhook(rawBody: Buffer, signature: string | undefined) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Stripe webhook not configured');
  }
  if (!signature) {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Missing Stripe signature');
  }

  const stripeClient = getStripe();
  let event: Stripe.Event;

  try {
    event = stripeClient.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn('Stripe webhook signature verification failed', { err });
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Invalid webhook signature');
  }

  const existing = await StripeEvent.findOne({ eventId: event.id });
  if (existing) {
    return { received: true, duplicate: true };
  }

  await StripeEvent.create({ eventId: event.id, type: event.type });

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const invoiceId = session.metadata?.invoiceId;
    if (invoiceId && Types.ObjectId.isValid(invoiceId)) {
      await markInvoicePaid(invoiceId, session.url ?? undefined);
    }
  }

  return { received: true, type: event.type };
}
