import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import { CustomerProfileModel, EmployeeModel, UserModel } from '../models';
import { env } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { authenticate, AuthPayload, optionalAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { sendEmail } from '../services/email.service';

const router = Router();

function signTokens(user: {
  _id: unknown;
  role: AuthPayload['role'];
  branchId?: unknown;
  email: string;
  name: string;
}) {
  const payload: AuthPayload = {
    userId: String(user._id),
    role: user.role,
    branchId: user.branchId ? String(user.branchId) : undefined,
    email: user.email,
    name: user.name,
  };
  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(15),
  password: z.string().min(6).max(100),
});

router.post(
  '/register',
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const { name, email, phone, password } = req.body;
    const existing = await UserModel.findOne({ email: email.toLowerCase(), isDeleted: false });
    if (existing) {
      throw new AppError('Email is already registered', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const emailVerificationToken = crypto.randomBytes(24).toString('hex');

    const user = await UserModel.create({
      name,
      email: email.toLowerCase(),
      phone,
      passwordHash,
      role: 'customer',
      emailVerificationToken,
      isEmailVerified: false,
    });

    await CustomerProfileModel.create({ userId: user._id });

    const { accessToken, refreshToken } = signTokens(user);
    user.refreshTokenHashes = [hashToken(refreshToken)];
    await user.save();

    await sendEmail({
      to: user.email,
      subject: 'Welcome to SpiceCraft Kitchen — Verify your email',
      html: `<p>Hi ${user.name}, welcome! Your verification token is: <b>${emailVerificationToken}</b></p>`,
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return sendSuccess(
      res,
      {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isEmailVerified: user.isEmailVerified,
        },
        accessToken,
        refreshToken,
      },
      'Registration successful',
      201
    );
  })
);

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await UserModel.findOne({ email: email.toLowerCase(), isDeleted: false }).select(
      '+passwordHash +refreshTokenHashes'
    );

    if (!user || !(await user.comparePassword(password))) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError('Your account has been deactivated', 403, 'ACCOUNT_DISABLED');
    }

    const { accessToken, refreshToken } = signTokens(user);
    user.refreshTokenHashes = [...user.refreshTokenHashes.slice(-4), hashToken(refreshToken)];
    user.lastLoginAt = new Date();
    await user.save();

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return sendSuccess(
      res,
      {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          branchId: user.branchId,
          isEmailVerified: user.isEmailVerified,
        },
        accessToken,
        refreshToken,
      },
      'Login successful'
    );
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) {
      throw new AppError('Refresh token is required', 401, 'UNAUTHORIZED');
    }

    let decoded: AuthPayload;
    try {
      decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as AuthPayload;
    } catch {
      throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHORIZED');
    }

    const user = await UserModel.findOne({ _id: decoded.userId, isDeleted: false }).select(
      '+refreshTokenHashes'
    );
    if (!user || !user.isActive) {
      throw new AppError('User not found or inactive', 401, 'UNAUTHORIZED');
    }

    const incomingHash = hashToken(token);
    if (!user.refreshTokenHashes.includes(incomingHash)) {
      // Possible token reuse: revoke all refresh tokens
      user.refreshTokenHashes = [];
      await user.save();
      throw new AppError('Refresh token revoked', 401, 'TOKEN_REUSE_DETECTED');
    }

    const { accessToken, refreshToken: newRefreshToken } = signTokens(user);
    user.refreshTokenHashes = [
      ...user.refreshTokenHashes.filter((h) => h !== incomingHash),
      hashToken(newRefreshToken),
    ];
    await user.save();

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return sendSuccess(
      res,
      { accessToken, refreshToken: newRefreshToken },
      'Token refreshed successfully'
    );
  })
);

router.post(
  '/logout',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (token && req.user) {
      const incomingHash = hashToken(token);
      await UserModel.updateOne(
        { _id: req.user.userId },
        { $pull: { refreshTokenHashes: incomingHash } }
      );
    }
    res.clearCookie('refreshToken');
    return sendSuccess(res, null, 'Logged out successfully');
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await UserModel.findOne({ _id: req.user!.userId, isDeleted: false }).populate(
      'branchId',
      'name code address'
    );
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
    const [profile, employee] = await Promise.all([
      CustomerProfileModel.findOne({ userId: user._id }),
      EmployeeModel.findOne({ userId: user._id }).populate('branchId', 'name code address'),
    ]);
    return sendSuccess(res, { user, profile, employee });
  })
);

router.post(
  '/verify-email',
  validate({ body: z.object({ token: z.string().min(1) }) }),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findOne({
      emailVerificationToken: req.body.token,
      isDeleted: false,
    }).select('+emailVerificationToken');
    if (!user) throw new AppError('Invalid verification token', 400, 'INVALID_TOKEN');

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    await user.save();
    return sendSuccess(res, null, 'Email verified successfully');
  })
);

router.post(
  '/forgot-password',
  validate({ body: z.object({ email: z.string().email() }) }),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findOne({
      email: req.body.email.toLowerCase(),
      isDeleted: false,
    });
    if (user) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      user.passwordResetToken = hashToken(resetToken);
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      await sendEmail({
        to: user.email,
        subject: 'Password Reset Request',
        html: `<p>Use this reset token within 1 hour: <b>${resetToken}</b></p>`,
      });
    }
    return sendSuccess(
      res,
      null,
      'If an account exists with that email, password reset instructions have been sent.'
    );
  })
);

router.post(
  '/reset-password',
  validate({
    body: z.object({
      token: z.string().min(1),
      newPassword: z.string().min(6).max(100),
    }),
  }),
  asyncHandler(async (req, res) => {
    const hashed = hashToken(req.body.token);
    const user = await UserModel.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: new Date() },
      isDeleted: false,
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user) throw new AppError('Invalid or expired reset token', 400, 'INVALID_TOKEN');

    user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.refreshTokenHashes = [];
    await user.save();

    return sendSuccess(res, null, 'Password reset successful');
  })
);

router.post(
  '/change-password',
  authenticate,
  validate({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(6).max(100),
    }),
  }),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.userId).select('+passwordHash');
    if (!user || !(await user.comparePassword(req.body.currentPassword))) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    await user.save();
    return sendSuccess(res, null, 'Password changed successfully');
  })
);

router.delete(
  '/account',
  authenticate,
  asyncHandler(async (req, res) => {
    await UserModel.updateOne(
      { _id: req.user!.userId },
      { $set: { isDeleted: true, isActive: false, deletedAt: new Date(), refreshTokenHashes: [] } }
    );
    res.clearCookie('refreshToken');
    return sendSuccess(res, null, 'Account deleted successfully');
  })
);

export default router;
