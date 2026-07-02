import type { Request, Response, NextFunction } from 'express';
import {
  createInvoice,
  deleteInvoice,
  getInvoice,
  getInvoicePdf,
  listInvoices,
  sendInvoice,
  updateInvoice,
  voidInvoice,
} from './invoice.service.js';
import { paginatedResponse, successResponse } from '../../utils/errors.js';
import { getParamId, getUserId } from '../../types/express.js';

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await createInvoice(getUserId(req), req.body);
    res.status(201).json(successResponse(invoice));
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await listInvoices(getUserId(req), req.query);
    res.json(paginatedResponse(result.items, result.pagination));
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await getInvoice(getUserId(req), getParamId(req));
    res.json(successResponse(invoice));
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await updateInvoice(getUserId(req), getParamId(req), req.body);
    res.json(successResponse(invoice));
  } catch (err) {
    next(err);
  }
}

export async function send(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await sendInvoice(getUserId(req), getParamId(req));
    res.json(successResponse(invoice));
  } catch (err) {
    next(err);
  }
}

export async function voidHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await voidInvoice(getUserId(req), getParamId(req));
    res.json(successResponse(invoice));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteInvoice(getUserId(req), getParamId(req));
    res.json(successResponse({ message: 'Invoice deleted' }));
  } catch (err) {
    next(err);
  }
}

export async function downloadPdf(req: Request, res: Response, next: NextFunction) {
  try {
    const id = getParamId(req);
    const pdf = await getInvoicePdf(getUserId(req), id);
    const invoice = await getInvoice(getUserId(req), id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}
