import { Schema, model, type Document, type Types } from 'mongoose';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'void';

export interface ILineItem {
  productId?: Types.ObjectId;
  description: string;
  quantity: number;
  unitPriceCents: number;
  taxRateBps: number;
  lineTotalCents: number;
}

export interface IInvoice extends Document {
  userId: Types.ObjectId;
  clientId: Types.ObjectId;
  clientName: string;
  clientEmail: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  lineItems: ILineItem[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  issueDate: Date;
  dueDate: Date;
  sentAt?: Date;
  paidAt?: Date;
  notes?: string;
  paymentLinkUrl?: string;
  stripeCheckoutSessionId?: string;
  lastReminderAt?: Date;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const lineItemSchema = new Schema<ILineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    description: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPriceCents: { type: Number, required: true, min: 0 },
    taxRateBps: { type: Number, default: 0 },
    lineTotalCents: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const invoiceSchema = new Schema<IInvoice>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    clientName: { type: String, required: true },
    clientEmail: { type: String, required: true },
    invoiceNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ['draft', 'sent', 'paid', 'overdue', 'void'],
      default: 'draft',
    },
    lineItems: { type: [lineItemSchema], required: true },
    subtotalCents: { type: Number, required: true },
    taxCents: { type: Number, required: true },
    totalCents: { type: Number, required: true },
    currency: { type: String, default: 'usd' },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    sentAt: { type: Date },
    paidAt: { type: Date },
    notes: { type: String },
    paymentLinkUrl: { type: String },
    stripeCheckoutSessionId: { type: String },
    lastReminderAt: { type: Date },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

invoiceSchema.index({ userId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ userId: 1, status: 1, isDeleted: 1 });
invoiceSchema.index({ invoiceNumber: 'text', clientName: 'text', clientEmail: 'text' });
invoiceSchema.index({ status: 1, dueDate: 1 });
invoiceSchema.index({ isDeleted: 1, deletedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60, partialFilterExpression: { isDeleted: true } });

export const Invoice = model<IInvoice>('Invoice', invoiceSchema);
