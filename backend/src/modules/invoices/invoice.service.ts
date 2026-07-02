import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { InvoiceCounter } from '../shared/shared.models.js';
import { Invoice, type IInvoice, type ILineItem } from './invoice.model.js';
import { getClientForUser } from '../clients/client.service.js';
import { findProductForUser } from '../products/product.service.js';
import { assertOwnership, buildSearchFilter, paginationMeta, parsePagination } from '../../utils/ownershipCheck.js';
import { AppError, ErrorCodes } from '../../utils/errors.js';
import { generateInvoicePdf } from '../../services/pdf.service.js';
import { sendInvoiceEmail } from '../../services/email.service.js';
import { emitToUser, InvoiceEvents } from '../../sockets/index.js';
import type { z } from 'zod';
import type { createInvoiceSchema, listInvoicesSchema, updateInvoiceSchema, LineItemInput } from './invoice.schema.js';

type CreateInput = z.infer<typeof createInvoiceSchema>;
type UpdateInput = z.infer<typeof updateInvoiceSchema>;
type ListQuery = z.infer<typeof listInvoicesSchema>;

async function nextInvoiceNumber(userId: string): Promise<string> {
  const counter = await InvoiceCounter.findOneAndUpdate(
    { userId: new Types.ObjectId(userId) },
    { $inc: { seq: 1 } },
    { upsert: true, new: true },
  );
  const seq = counter?.seq ?? 1;
  return `${env.INVOICE_NUMBER_PREFIX}${String(seq).padStart(5, '0')}`;
}

async function resolveLineItems(
  userId: string,
  items: LineItemInput[],
): Promise<{ lineItems: ILineItem[]; subtotalCents: number; taxCents: number; totalCents: number }> {
  const lineItems: ILineItem[] = [];
  let subtotalCents = 0;
  let taxCents = 0;

  for (const item of items) {
    let description = item.description;
    let unitPriceCents = item.unitPriceCents;
    let taxRateBps = item.taxRateBps;

    if (item.productId) {
      const product = await findProductForUser(userId, item.productId);
      if (!product) {
        throw new AppError(400, ErrorCodes.INVALID_REQUEST, `Product ${item.productId} not found`);
      }
      description = product.name;
      unitPriceCents = product.unitPriceCents;
      taxRateBps = product.taxRateBps;
    }

    const lineSubtotal = Math.round(unitPriceCents * item.quantity);
    const lineTax = Math.round((lineSubtotal * taxRateBps) / 10000);
    const lineTotalCents = lineSubtotal + lineTax;

    lineItems.push({
      productId: item.productId ? new Types.ObjectId(item.productId) : undefined,
      description,
      quantity: item.quantity,
      unitPriceCents,
      taxRateBps,
      lineTotalCents,
    });

    subtotalCents += lineSubtotal;
    taxCents += lineTax;
  }

  return { lineItems, subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

function toPdfData(invoice: IInvoice) {
  return {
    invoiceNumber: invoice.invoiceNumber,
    clientName: invoice.clientName,
    clientEmail: invoice.clientEmail,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    status: invoice.status,
    lineItems: invoice.lineItems.map((li) => ({
      description: li.description,
      quantity: li.quantity,
      unitPriceCents: li.unitPriceCents,
      lineTotalCents: li.lineTotalCents,
    })),
    subtotalCents: invoice.subtotalCents,
    taxCents: invoice.taxCents,
    totalCents: invoice.totalCents,
    currency: invoice.currency,
    notes: invoice.notes,
  };
}

export async function createInvoice(userId: string, input: CreateInput) {
  const client = await getClientForUser(userId, input.clientId);
  const totals = await resolveLineItems(userId, input.lineItems);
  const invoiceNumber = await nextInvoiceNumber(userId);

  const invoice = await Invoice.create({
    userId: new Types.ObjectId(userId),
    clientId: client._id,
    clientName: client.name,
    clientEmail: client.email,
    invoiceNumber,
    status: 'draft',
    lineItems: totals.lineItems,
    subtotalCents: totals.subtotalCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    currency: env.STRIPE_CURRENCY,
    issueDate: input.issueDate ?? new Date(),
    dueDate: input.dueDate,
    notes: input.notes,
  });

  emitToUser(userId, InvoiceEvents.CREATED, { invoiceId: invoice._id, status: invoice.status });
  return invoice;
}

export async function listInvoices(userId: string, query: ListQuery) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {
    userId: new Types.ObjectId(userId),
    isDeleted: false,
  };

  if (query.status) filter.status = query.status;
  if (query.search?.trim()) {
    Object.assign(filter, buildSearchFilter(query.search, ['invoiceNumber', 'clientName', 'clientEmail']));
  }

  const [items, total] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Invoice.countDocuments(filter),
  ]);

  return { items, pagination: paginationMeta(total, page, limit) };
}

export async function getInvoice(userId: string, id: string) {
  return assertOwnership(Invoice, id, userId);
}

export async function updateInvoice(userId: string, id: string, input: UpdateInput) {
  const invoice = await assertOwnership(Invoice, id, userId);
  if (invoice.status !== 'draft') {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Only draft invoices can be updated');
  }

  if (input.clientId) {
    const client = await getClientForUser(userId, input.clientId);
    invoice.clientId = client._id;
    invoice.clientName = client.name;
    invoice.clientEmail = client.email;
  }

  if (input.lineItems) {
    const totals = await resolveLineItems(userId, input.lineItems);
    invoice.lineItems = totals.lineItems;
    invoice.subtotalCents = totals.subtotalCents;
    invoice.taxCents = totals.taxCents;
    invoice.totalCents = totals.totalCents;
  }

  if (input.dueDate) invoice.dueDate = input.dueDate;
  if (input.notes !== undefined) invoice.notes = input.notes;

  await invoice.save();
  emitToUser(userId, InvoiceEvents.UPDATED, { invoiceId: invoice._id, status: invoice.status });
  return invoice;
}

export async function sendInvoice(userId: string, id: string) {
  const invoice = await assertOwnership(Invoice, id, userId);
  if (invoice.status !== 'draft') {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Only draft invoices can be sent');
  }

  const pdfBuffer = await generateInvoicePdf(toPdfData(invoice));
  await sendInvoiceEmail({
    to: invoice.clientEmail,
    clientName: invoice.clientName,
    invoiceNumber: invoice.invoiceNumber,
    totalCents: invoice.totalCents,
    currency: invoice.currency,
    pdfBuffer,
  });

  invoice.status = 'sent';
  invoice.sentAt = new Date();
  await invoice.save();

  emitToUser(userId, InvoiceEvents.UPDATED, { invoiceId: invoice._id, status: invoice.status });
  return invoice;
}

export async function voidInvoice(userId: string, id: string) {
  const invoice = await assertOwnership(Invoice, id, userId);
  if (invoice.status === 'paid') {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Paid invoices cannot be voided');
  }
  if (invoice.status === 'void') {
    throw new AppError(400, ErrorCodes.INVALID_REQUEST, 'Invoice is already void');
  }

  invoice.status = 'void';
  await invoice.save();
  emitToUser(userId, InvoiceEvents.UPDATED, { invoiceId: invoice._id, status: invoice.status });
  return invoice;
}

export async function deleteInvoice(userId: string, id: string) {
  const invoice = await assertOwnership(Invoice, id, userId);
  invoice.isDeleted = true;
  invoice.deletedAt = new Date();
  await invoice.save();
  return invoice;
}

export async function getInvoicePdf(userId: string, id: string): Promise<Buffer> {
  const invoice = await assertOwnership(Invoice, id, userId);
  return generateInvoicePdf(toPdfData(invoice));
}

export async function markInvoicePaid(invoiceId: string, paymentLinkUrl?: string) {
  const invoice = await Invoice.findOne({ _id: invoiceId, isDeleted: false });
  if (!invoice || invoice.status === 'paid' || invoice.status === 'void') return null;

  invoice.status = 'paid';
  invoice.paidAt = new Date();
  if (paymentLinkUrl) invoice.paymentLinkUrl = paymentLinkUrl;
  await invoice.save();

  emitToUser(invoice.userId.toString(), InvoiceEvents.PAID, {
    invoiceId: invoice._id,
    status: invoice.status,
  });
  return invoice;
}

export async function markOverdueInvoices() {
  const now = new Date();
  const invoices = await Invoice.find({
    status: 'sent',
    dueDate: { $lt: now },
    isDeleted: false,
  });

  for (const invoice of invoices) {
    invoice.status = 'overdue';
    await invoice.save();
    emitToUser(invoice.userId.toString(), InvoiceEvents.OVERDUE, {
      invoiceId: invoice._id,
      status: invoice.status,
    });
  }

  return invoices.length;
}

export async function sendOverdueReminders() {
  const overdue = await Invoice.find({
    status: 'overdue',
    isDeleted: false,
    $or: [
      { lastReminderAt: { $exists: false } },
      { lastReminderAt: { $lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    ],
  });

  const { sendOverdueReminderEmail } = await import('../../services/email.service.js');

  for (const invoice of overdue) {
    await sendOverdueReminderEmail({
      to: invoice.clientEmail,
      clientName: invoice.clientName,
      invoiceNumber: invoice.invoiceNumber,
      dueDate: invoice.dueDate,
      totalCents: invoice.totalCents,
      currency: invoice.currency,
    });
    invoice.lastReminderAt = new Date();
    await invoice.save();
  }

  return overdue.length;
}

export { toPdfData };
