import type { Request, Response, NextFunction } from 'express';
import { User } from './user.model.js';
import { AppError, ErrorCodes, successResponse } from '../../utils/errors.js';
import type { deleteAccountSchema } from '../auth/auth.schema.js';
import type { z } from 'zod';
import { getUserId } from '../../types/express.js';

function sanitizeUser(user: InstanceType<typeof User>) {
  return {
    _id: user._id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findOne({ _id: getUserId(req), isDeleted: false });
    if (!user) {
      throw new AppError(404, ErrorCodes.NOT_FOUND, 'User not found');
    }
    res.json(successResponse(sanitizeUser(user)));
  } catch (err) {
    next(err);
  }
}

export async function exportMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findOne({ _id: getUserId(req), isDeleted: false }).lean();
    if (!user) {
      throw new AppError(404, ErrorCodes.NOT_FOUND, 'User not found');
    }

    const { passwordHash, refreshTokens, ...safe } = user;
    res.json(
      successResponse({
        exportedAt: new Date().toISOString(),
        user: safe,
      }),
    );
  } catch (err) {
    next(err);
  }
}

export async function deleteMe(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as z.infer<typeof deleteAccountSchema>;
    if (body.confirmText !== 'DELETE MY ACCOUNT') {
      throw new AppError(400, ErrorCodes.CONFIRM_TEXT_MISMATCH, 'Confirmation text does not match');
    }

    const user = await User.findOne({ _id: getUserId(req), isDeleted: false });
    if (!user) {
      throw new AppError(404, ErrorCodes.NOT_FOUND, 'User not found');
    }

    user.isDeleted = true;
    user.deletedAt = new Date();
    user.refreshTokens = [];
    user.email = `deleted_${user._id}_${user.email}`;
    await user.save();

    res.json(successResponse({ message: 'Account scheduled for deletion' }));
  } catch (err) {
    next(err);
  }
}
