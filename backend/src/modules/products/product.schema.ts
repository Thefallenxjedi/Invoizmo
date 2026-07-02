import { z } from 'zod';
import { optionalQueryString } from '../../utils/querySchema.js';

export const createProductSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  sku: z.string().max(100).optional(),
  unitPriceCents: z.number().int().min(0),
  currency: z.string().length(3).default('usd'),
  taxRateBps: z.number().int().min(0).max(10000).default(0),
});

export const updateProductSchema = createProductSchema.partial();

export const listProductsSchema = z.object({
  page: optionalQueryString(),
  limit: optionalQueryString(),
  search: optionalQueryString(),
});

export const productIdSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id'),
});
