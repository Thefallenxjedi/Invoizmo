import { z } from 'zod';
import { optionalObjectId, optionalQueryEnum, optionalQueryString } from '../../utils/querySchema.js';

export const lineItemSchema = z.object({
  productId: optionalObjectId(),
  description: z.string().min(1).max(500),
  quantity: z.number().positive(),
  unitPriceCents: z.number().int().min(0),
  taxRateBps: z.number().int().min(0).max(10000).default(0),
});

export const createInvoiceSchema = z.object({
  clientId: z.string().regex(/^[a-f\d]{24}$/i),
  issueDate: z.coerce.date().optional(),
  dueDate: z.coerce.date(),
  notes: z.string().max(2000).optional(),
  lineItems: z.array(lineItemSchema).min(1),
});

export const updateInvoiceSchema = z.object({
  clientId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  dueDate: z.coerce.date().optional(),
  notes: z.string().max(2000).optional(),
  lineItems: z.array(lineItemSchema).min(1).optional(),
});

export const listInvoicesSchema = z.object({
  page: optionalQueryString(),
  limit: optionalQueryString(),
  search: optionalQueryString(),
  status: optionalQueryEnum(['draft', 'sent', 'paid', 'overdue', 'void']),
});

export const invoiceIdSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid invoice id'),
});

export type LineItemInput = z.infer<typeof lineItemSchema>;
