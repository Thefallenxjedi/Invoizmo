import type { Request, Response, NextFunction } from 'express';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from './product.service.js';
import { paginatedResponse, successResponse } from '../../utils/errors.js';
import { getParamId, getUserId } from '../../types/express.js';

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await createProduct(getUserId(req), req.body);
    res.status(201).json(successResponse(product));
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await listProducts(getUserId(req), req.query);
    res.json(paginatedResponse(result.items, result.pagination));
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await getProduct(getUserId(req), getParamId(req));
    res.json(successResponse(product));
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await updateProduct(getUserId(req), getParamId(req), req.body);
    res.json(successResponse(product));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteProduct(getUserId(req), getParamId(req));
    res.json(successResponse({ message: 'Product deleted' }));
  } catch (err) {
    next(err);
  }
}
