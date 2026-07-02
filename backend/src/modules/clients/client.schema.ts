import { z } from 'zod';
import { optionalQueryString } from '../../utils/querySchema.js';

export const createClientSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  company: z.string().max(200).optional(),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  notes: z.string().max(2000).optional(),
});

export const updateClientSchema = createClientSchema.partial();

export const listClientsSchema = z.object({
  page: optionalQueryString(),
  limit: optionalQueryString(),
  search: optionalQueryString(),
});

export const clientIdSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid client id'),
});
