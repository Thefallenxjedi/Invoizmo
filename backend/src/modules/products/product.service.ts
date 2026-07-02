import { Types } from 'mongoose';
import { Product } from './product.model.js';
import { assertOwnership, buildSearchFilter, paginationMeta, parsePagination } from '../../utils/ownershipCheck.js';
import type { z } from 'zod';
import type { createProductSchema, listProductsSchema, updateProductSchema } from './product.schema.js';

type CreateInput = z.infer<typeof createProductSchema>;
type UpdateInput = z.infer<typeof updateProductSchema>;
type ListQuery = z.infer<typeof listProductsSchema>;

export async function createProduct(userId: string, input: CreateInput) {
  return Product.create({
    ...input,
    userId: new Types.ObjectId(userId),
  });
}

export async function listProducts(userId: string, query: ListQuery) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  };

  if (query.search?.trim()) {
    Object.assign(filter, buildSearchFilter(query.search, ['name', 'description', 'sku']));
  }

  const [items, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  return { items, pagination: paginationMeta(total, page, limit) };
}

export async function getProduct(userId: string, id: string) {
  return assertOwnership(Product, id, userId);
}

export async function updateProduct(userId: string, id: string, input: UpdateInput) {
  const product = await assertOwnership(Product, id, userId);
  Object.assign(product, input);
  await product.save();
  return product;
}

export async function deleteProduct(userId: string, id: string) {
  const product = await assertOwnership(Product, id, userId);
  product.isDeleted = true;
  product.deletedAt = new Date();
  await product.save();
  return product;
}

export async function findProductForUser(userId: string, productId: string) {
  return Product.findOne({
    _id: new Types.ObjectId(productId),
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  });
}
