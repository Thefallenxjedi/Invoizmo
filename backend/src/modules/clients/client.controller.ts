import type { Request, Response, NextFunction } from 'express';
import {
  createClient,
  deleteClient,
  getClient,
  listClients,
  updateClient,
} from './client.service.js';
import { paginatedResponse, successResponse } from '../../utils/errors.js';
import { getParamId, getUserId } from '../../types/express.js';

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const client = await createClient(getUserId(req), req.body);
    res.status(201).json(successResponse(client));
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await listClients(getUserId(req), req.query);
    res.json(paginatedResponse(result.items, result.pagination));
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const client = await getClient(getUserId(req), getParamId(req));
    res.json(successResponse(client));
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const client = await updateClient(getUserId(req), getParamId(req), req.body);
    res.json(successResponse(client));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteClient(getUserId(req), getParamId(req));
    res.json(successResponse({ message: 'Client deleted' }));
  } catch (err) {
    next(err);
  }
}
