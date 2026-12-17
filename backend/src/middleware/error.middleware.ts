import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/appError';
import { sendError } from '../utils/apiResponse';
import { env } from '../config/env';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.code, err.errors);
  }

  if (err instanceof ZodError) {
    const errors = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return sendError(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors);
  }

  const anyErr = err as {
    name?: string;
    code?: number | string;
    keyValue?: Record<string, unknown>;
    errors?: Record<string, { message: string }>;
    message?: string;
  };

  if (anyErr?.name === 'ValidationError' && anyErr.errors) {
    const errors = Object.entries(anyErr.errors).map(([field, val]) => ({
      field,
      message: val.message,
    }));
    return sendError(res, 'Database validation failed', 400, 'VALIDATION_ERROR', errors);
  }

  if (anyErr?.name === 'CastError') {
    return sendError(res, 'Invalid resource identifier', 400, 'INVALID_ID');
  }

  if (anyErr?.code === 11000) {
    const fields = Object.keys(anyErr.keyValue || {});
    return sendError(
      res,
      `Duplicate value for ${fields.join(', ') || 'unique field'}`,
      409,
      'DUPLICATE_KEY',
      fields.map((f) => ({ field: f, message: 'Already exists' }))
    );
  }

  if (anyErr?.name === 'JsonWebTokenError' || anyErr?.name === 'TokenExpiredError') {
    return sendError(res, 'Invalid or expired authentication token', 401, 'UNAUTHORIZED');
  }

  if (anyErr?.name === 'MulterError') {
    return sendError(res, anyErr.message || 'File upload failed', 400, 'UPLOAD_ERROR');
  }

  if (env.NODE_ENV !== 'test') {
    console.error('Unhandled error:', err);
  }

  return sendError(
    res,
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : anyErr?.message || 'Internal server error',
    500,
    'INTERNAL_ERROR'
  );
}

export function notFoundHandler(_req: Request, res: Response) {
  return sendError(res, 'API endpoint not found', 404, 'NOT_FOUND');
}
