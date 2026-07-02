import { Schema, model, type Document, type Types } from 'mongoose';

export type UserRole = 'owner' | 'admin' | 'member';

export interface IRefreshTokenEntry {
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface IUser extends Document {
  email: string;
  passwordHash?: string;
  googleId?: string;
  name?: string;
  role: UserRole;
  refreshTokens: IRefreshTokenEntry[];
  failedLoginAttempts: number;
  lockUntil?: Date;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshTokenEntry>(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    googleId: { type: String, sparse: true, unique: true },
    name: { type: String, trim: true },
    role: { type: String, enum: ['owner', 'admin', 'member'], default: 'owner' },
    refreshTokens: { type: [refreshTokenSchema], default: [] },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.index({ lockUntil: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { lockUntil: { $type: 'date' } } });
userSchema.index({ isDeleted: 1, deletedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60, partialFilterExpression: { isDeleted: true } });

export const User = model<IUser>('User', userSchema);

export type UserDoc = IUser & { _id: Types.ObjectId };
