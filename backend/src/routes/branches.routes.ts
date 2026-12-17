import { Router } from 'express';
import { z } from 'zod';
import { BranchModel } from '../models';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const filter: Record<string, unknown> = { isDeleted: false };
    if (!includeInactive) filter.isActive = true;

    const branches = await BranchModel.find(filter)
      .populate('managerId', 'name email phone')
      .sort({ createdAt: 1 });
    return sendSuccess(res, branches);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const branch = await BranchModel.findOne({ _id: req.params.id, isDeleted: false }).populate(
      'managerId',
      'name email phone'
    );
    if (!branch) throw new AppError('Branch not found', 404, 'NOT_FOUND');
    return sendSuccess(res, branch);
  })
);

const branchSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(20),
  address: z.object({
    line1: z.string().min(3),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().min(4),
    country: z.string().default('India'),
  }),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
  phone: z.string().min(8),
  email: z.string().email(),
  openingTime: z.string().default('09:00'),
  closingTime: z.string().default('23:00'),
  deliveryServiceAreas: z.array(z.string()).default([]),
  deliveryChargeMinor: z.number().int().min(0).default(4000),
  freeDeliveryThresholdMinor: z.number().int().min(0).default(49900),
  minOrderAmountMinor: z.number().int().min(0).default(14900),
  packagingChargeMinor: z.number().int().min(0).default(2000),
  taxRatePercent: z.number().min(0).max(50).default(5),
  managerId: z.string().optional().transform((v) => (v && v.trim() !== '' ? v : undefined)),
  managerName: z.string().optional(),
  isActive: z.boolean().default(true),
  isTemporarilyClosed: z.boolean().default(false),
});

router.post(
  '/',
  authenticate,
  authorizeRoles('super_admin'),
  validate({ body: branchSchema }),
  asyncHandler(async (req, res) => {
    const branch = await BranchModel.create(req.body);
    return sendSuccess(res, branch, 'Branch created successfully', 201);
  })
);

router.put(
  '/:id',
  authenticate,
  authorizeRoles('super_admin'),
  validate({ body: branchSchema.partial() }),
  asyncHandler(async (req, res) => {
    const branch = await BranchModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!branch) throw new AppError('Branch not found', 404, 'NOT_FOUND');
    return sendSuccess(res, branch, 'Branch updated successfully');
  })
);

router.delete(
  '/:id',
  authenticate,
  authorizeRoles('super_admin'),
  asyncHandler(async (req, res) => {
    const branch = await BranchModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: { isDeleted: true, isActive: false } },
      { new: true }
    );
    if (!branch) throw new AppError('Branch not found', 404, 'NOT_FOUND');
    return sendSuccess(res, null, 'Branch archived');
  })
);

export default router;
