import crypto from 'crypto';
import { Model, Types } from 'mongoose';
import { AppError, ErrorCodes } from './errors.js';

export async function assertOwnership<T extends { userId: Types.ObjectId }>(
  ModelClass: Model<T>,
  resourceId: string,
  userId: string,
): Promise<T> {
  if (!Types.ObjectId.isValid(resourceId)) {
    throw new AppError(404, ErrorCodes.NOT_FOUND, 'Resource not found');
  }

  const doc = await ModelClass.findOne({
    _id: new Types.ObjectId(resourceId),
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  });

  if (!doc) {
    throw new AppError(404, ErrorCodes.NOT_FOUND, 'Resource not found');
  }

  return doc;
}

export function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export function parsePagination(query: { page?: string; limit?: string }) {
  const page = Math.max(1, parseInt(query.page ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '20', 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function paginationMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

export function buildSearchFilter(
  search: string | undefined,
  fields: string[],
): Record<string, unknown> {
  const term = search?.trim();
  if (!term) return {};
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    $or: fields.map((field) => ({ [field]: { $regex: escaped, $options: 'i' } })),
  };
}
