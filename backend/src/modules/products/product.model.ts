import { Schema, model, type Document, type Types } from 'mongoose';

export interface IProduct extends Document {
  userId: Types.ObjectId;
  name: string;
  description?: string;
  sku?: string;
  unitPriceCents: number;
  currency: string;
  taxRateBps: number;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String },
    sku: { type: String, trim: true },
    unitPriceCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'usd', lowercase: true },
    taxRateBps: { type: Number, default: 0, min: 0, max: 10000 },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

productSchema.index({ userId: 1, isDeleted: 1 });
productSchema.index({ name: 'text', description: 'text', sku: 'text' });
productSchema.index({ isDeleted: 1, deletedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60, partialFilterExpression: { isDeleted: true } });

export const Product = model<IProduct>('Product', productSchema);
