import { Schema, model, type Document, type Types } from 'mongoose';

export interface IStripeEvent extends Document {
  eventId: string;
  type: string;
  processedAt: Date;
}

const stripeEventSchema = new Schema<IStripeEvent>(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

stripeEventSchema.index({ processedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const StripeEvent = model<IStripeEvent>('StripeEvent', stripeEventSchema);

export interface IInvoiceCounter extends Document {
  userId: Types.ObjectId;
  seq: number;
}

const invoiceCounterSchema = new Schema<IInvoiceCounter>({
  userId: { type: Schema.Types.ObjectId, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const InvoiceCounter = model<IInvoiceCounter>('InvoiceCounter', invoiceCounterSchema);
