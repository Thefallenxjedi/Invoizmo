import { Schema, model, type Document, type Types } from 'mongoose';

export interface IClient extends Document {
  userId: Types.ObjectId;
  name: string;
  email: string;
  company?: string;
  address?: string;
  phone?: string;
  notes?: string;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const clientSchema = new Schema<IClient>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    company: { type: String, trim: true },
    address: { type: String },
    phone: { type: String },
    notes: { type: String },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

clientSchema.index({ userId: 1, isDeleted: 1 });
clientSchema.index({ name: 'text', email: 'text', company: 'text' });
clientSchema.index({ isDeleted: 1, deletedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60, partialFilterExpression: { isDeleted: true } });

export const Client = model<IClient>('Client', clientSchema);
