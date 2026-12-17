import { Router } from 'express';
import { z } from 'zod';
import { AddressModel, CustomerProfileModel, OrderModel, ReviewModel, UserModel } from '../models';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

// Customer & Address routes
router.get(
  '/addresses',
  authenticate,
  asyncHandler(async (req, res) => {
    const addresses = await AddressModel.find({
      userId: req.user!.userId,
      isDeleted: false,
    }).sort({ isDefault: -1, createdAt: -1 });
    return sendSuccess(res, addresses);
  })
);

const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  recipientName: z.string().min(2),
  phone: z.string().min(8),
  line1: z.string().min(3),
  line2: z.string().optional(),
  landmark: z.string().optional(),
  city: z.string().min(2),
  state: z.string().min(2),
  postalCode: z.string().min(4),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  isDefault: z.boolean().optional(),
});

router.post(
  '/addresses',
  authenticate,
  validate({ body: addressSchema }),
  asyncHandler(async (req, res) => {
    if (req.body.isDefault) {
      await AddressModel.updateMany({ userId: req.user!.userId }, { $set: { isDefault: false } });
    }
    const address = await AddressModel.create({ ...req.body, userId: req.user!.userId });
    return sendSuccess(res, address, 'Address added', 201);
  })
);

router.put(
  '/addresses/:id',
  authenticate,
  validate({ body: addressSchema.partial() }),
  asyncHandler(async (req, res) => {
    if (req.body.isDefault) {
      await AddressModel.updateMany({ userId: req.user!.userId }, { $set: { isDefault: false } });
    }
    const address = await AddressModel.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!address) throw new AppError('Address not found', 404, 'NOT_FOUND');
    return sendSuccess(res, address, 'Address updated');
  })
);

router.delete(
  '/addresses/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const address = await AddressModel.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { isDeleted: true } },
      { new: true }
    );
    if (!address) throw new AppError('Address not found', 404, 'NOT_FOUND');
    return sendSuccess(res, null, 'Address deleted');
  })
);

router.put(
  '/profile',
  authenticate,
  validate({
    body: z.object({
      name: z.string().min(2).optional(),
      phone: z.string().min(8).optional(),
      dietaryPreferences: z
        .array(z.enum(['veg', 'non-veg', 'vegan', 'jain', 'gluten-free']))
        .optional(),
      favoriteBranchId: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { name, phone, dietaryPreferences, favoriteBranchId } = req.body;
    if (name || phone) {
      await UserModel.updateOne(
        { _id: req.user!.userId },
        { $set: { ...(name ? { name } : {}), ...(phone ? { phone } : {}) } }
      );
    }
    const profile = await CustomerProfileModel.findOneAndUpdate(
      { userId: req.user!.userId },
      {
        $set: {
          ...(dietaryPreferences ? { dietaryPreferences } : {}),
          ...(favoriteBranchId ? { favoriteBranchId } : {}),
        },
      },
      { new: true, upsert: true }
    );
    const user = await UserModel.findById(req.user!.userId);
    return sendSuccess(res, { user, profile }, 'Profile updated');
  })
);

// Admin: Customer management
router.get(
  '/customers',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const search = (req.query.search as string) || '';

    const filter: Record<string, unknown> = { role: 'customer', isDeleted: false };
    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { email: new RegExp(search, 'i') },
        { phone: new RegExp(search, 'i') },
      ];
    }
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    }

    const [customers, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    const profiles = await CustomerProfileModel.find({
      userId: { $in: customers.map((c) => c._id) },
    }).lean();
    const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

    const enriched = customers.map((c) => ({
      ...c,
      profile: profileMap.get(String(c._id)) || null,
    }));

    return sendSuccess(res, enriched, 'Customers fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.get(
  '/customers/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findOne({ _id: req.params.id, role: 'customer' }).lean();
    if (!user) throw new AppError('Customer not found', 404, 'NOT_FOUND');
    const [profile, orders, reviews] = await Promise.all([
      CustomerProfileModel.findOne({ userId: user._id }).lean(),
      OrderModel.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
      ReviewModel.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);
    return sendSuccess(res, { user, profile, orders, reviews });
  })
);

router.patch(
  '/users/:id/status',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: z.object({ isActive: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: req.body.isActive } },
      { new: true }
    );
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
    return sendSuccess(res, user, 'User status updated');
  })
);

export default router;
