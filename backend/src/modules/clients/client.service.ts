import { Types } from 'mongoose';
import { Client } from './client.model.js';
import { assertOwnership, buildSearchFilter, paginationMeta, parsePagination } from '../../utils/ownershipCheck.js';
import { AppError, ErrorCodes } from '../../utils/errors.js';
import type { z } from 'zod';
import type { createClientSchema, listClientsSchema, updateClientSchema } from './client.schema.js';

type CreateInput = z.infer<typeof createClientSchema>;
type UpdateInput = z.infer<typeof updateClientSchema>;
type ListQuery = z.infer<typeof listClientsSchema>;

export async function createClient(userId: string, input: CreateInput) {
  return Client.create({
    ...input,
    userId: new Types.ObjectId(userId),
  });
}

export async function listClients(userId: string, query: ListQuery) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  };

  if (query.search?.trim()) {
    Object.assign(filter, buildSearchFilter(query.search, ['name', 'email', 'company']));
  }

  const [items, total] = await Promise.all([
    Client.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Client.countDocuments(filter),
  ]);

  return { items, pagination: paginationMeta(total, page, limit) };
}

export async function getClient(userId: string, id: string) {
  return assertOwnership(Client, id, userId);
}

export async function updateClient(userId: string, id: string, input: UpdateInput) {
  const client = await assertOwnership(Client, id, userId);
  Object.assign(client, input);
  await client.save();
  return client;
}

export async function deleteClient(userId: string, id: string) {
  const client = await assertOwnership(Client, id, userId);
  client.isDeleted = true;
  client.deletedAt = new Date();
  await client.save();
  return client;
}

export async function getClientForUser(userId: string, clientId: string) {
  const client = await Client.findOne({
    _id: new Types.ObjectId(clientId),
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  });
  if (!client) {
    throw new AppError(404, ErrorCodes.NOT_FOUND, 'Client not found');
  }
  return client;
}
