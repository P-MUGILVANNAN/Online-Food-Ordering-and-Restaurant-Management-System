import { Router } from 'express';
import { z } from 'zod';
import {
  CouponModel,
  CustomerProfileModel,
  FoodItemModel,
  LoyaltyTransactionModel,
  OrderModel,
  PromotionModel,
  ReviewModel,
} from '../models';
import { authenticate, authorizeRoles, optionalAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

// ==================== REVIEWS ====================
router.get(
  '/reviews',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { isDeleted: false };
    if (req.query.foodItemId) filter.foodItemId = req.query.foodItemId;
    if (req.query.branchId) filter.branchId = req.query.branchId;
    if (!req.user || req.user.role === 'customer') {
      filter.status = 'published';
    }
    const reviews = await ReviewModel.find(filter)
      .populate('customerId', 'name')
      .populate('foodItemId', 'name images')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return sendSuccess(res, reviews);
  })
);

router.post(
  '/reviews',
  authenticate,
  validate({
    body: z.object({
      orderId: z.string(),
      foodItemId: z.string().optional(),
      rating: z.number().int().min(1).max(5),
      restaurantRating: z.number().int().min(1).max(5).optional(),
      comment: z.string().min(3).max(1000),
      images: z.array(z.string()).default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findOne({
      _id: req.body.orderId,
      customerId: req.user!.userId,
      status: 'Delivered',
    });
    if (!order) {
      throw new AppError(
        'Only verified customers with delivered orders can submit reviews',
        403,
        'REVIEW_NOT_ALLOWED'
      );
    }

    if (req.body.foodItemId) {
      const purchased = order.items.some((i) => String(i.foodItemId) === req.body.foodItemId);
      if (!purchased) {
        throw new AppError('You can only review food items from this order', 403, 'NOT_PURCHASED');
      }
    }

    const duplicate = await ReviewModel.findOne({
      customerId: req.user!.userId,
      orderId: order._id,
      ...(req.body.foodItemId ? { foodItemId: req.body.foodItemId } : {}),
      isDeleted: false,
    });
    if (duplicate) {
      throw new AppError('You have already reviewed this item for this order', 409, 'DUPLICATE_REVIEW');
    }

    const review = await ReviewModel.create({
      customerId: req.user!.userId,
      orderId: order._id,
      foodItemId: req.body.foodItemId,
      branchId: order.branchId,
      rating: req.body.rating,
      restaurantRating: req.body.restaurantRating,
      comment: req.body.comment,
      images: req.body.images,
    });

    if (req.body.foodItemId) {
      const stats = await ReviewModel.aggregate([
        { $match: { foodItemId: review.foodItemId, status: 'published', isDeleted: false } },
        { $group: { _id: '$foodItemId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]);
      if (stats[0]) {
        await FoodItemModel.updateOne(
          { _id: review.foodItemId },
          {
            $set: {
              averageRating: Number(stats[0].avg.toFixed(1)),
              reviewCount: stats[0].count,
            },
          }
        );
      }
    }

    return sendSuccess(res, review, 'Review submitted successfully', 201);
  })
);

router.put(
  '/reviews/:id',
  authenticate,
  validate({
    body: z.object({
      rating: z.number().int().min(1).max(5).optional(),
      comment: z.string().min(3).max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const review = await ReviewModel.findOneAndUpdate(
      { _id: req.params.id, customerId: req.user!.userId, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!review) throw new AppError('Review not found', 404, 'NOT_FOUND');
    return sendSuccess(res, review, 'Review updated');
  })
);

router.delete(
  '/reviews/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { _id: req.params.id };
    if (req.user!.role === 'customer') filter.customerId = req.user!.userId;
    const review = await ReviewModel.findOneAndUpdate(filter, { $set: { isDeleted: true } });
    if (!review) throw new AppError('Review not found', 404, 'NOT_FOUND');
    return sendSuccess(res, null, 'Review deleted');
  })
);

router.patch(
  '/reviews/:id/moderate',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      status: z.enum(['published', 'flagged', 'hidden']).optional(),
      adminReply: z.string().max(500).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const review = await ReviewModel.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          ...(req.body.status ? { status: req.body.status } : {}),
          ...(req.body.adminReply
            ? {
                adminReply: req.body.adminReply,
                repliedBy: req.user!.userId,
                repliedAt: new Date(),
              }
            : {}),
        },
      },
      { new: true }
    );
    if (!review) throw new AppError('Review not found', 404, 'NOT_FOUND');
    return sendSuccess(res, review, 'Review moderated');
  })
);

// ==================== COUPONS ====================
router.get(
  '/coupons',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.user && ['super_admin', 'branch_admin'].includes(req.user.role);
    const filter: Record<string, unknown> = { isDeleted: false };
    if (!isAdmin) {
      filter.isActive = true;
      filter.expiryDate = { $gte: new Date() };
    }
    const coupons = await CouponModel.find(filter).sort({ createdAt: -1 });
    return sendSuccess(res, coupons);
  })
);

const couponSchema = z.object({
  code: z.string().min(3).max(30),
  title: z.string().min(2),
  description: z.string().optional(),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().min(1),
  maxDiscountMinor: z.number().int().min(0).optional(),
  minOrderMinor: z.number().int().min(0).default(0),
  firstOrderOnly: z.boolean().default(false),
  usageLimit: z.number().int().min(1).default(1000),
  perUserLimit: z.number().int().min(1).default(5),
  startDate: z.string().or(z.date()),
  expiryDate: z.string().or(z.date()),
  isActive: z.boolean().default(true),
});

router.post(
  '/coupons',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: couponSchema }),
  asyncHandler(async (req, res) => {
    const coupon = await CouponModel.create({
      ...req.body,
      code: req.body.code.toUpperCase(),
    });
    return sendSuccess(res, coupon, 'Coupon created', 201);
  })
);

router.put(
  '/coupons/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: couponSchema.partial() }),
  asyncHandler(async (req, res) => {
    const coupon = await CouponModel.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: req.body },
      { new: true }
    );
    if (!coupon) throw new AppError('Coupon not found', 404, 'NOT_FOUND');
    return sendSuccess(res, coupon, 'Coupon updated');
  })
);

router.delete(
  '/coupons/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    await CouponModel.updateOne({ _id: req.params.id }, { $set: { isDeleted: true } });
    return sendSuccess(res, null, 'Coupon deleted');
  })
);

// ==================== PROMOTIONS ====================
router.get(
  '/promotions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const isAdmin = req.user && ['super_admin', 'branch_admin'].includes(req.user.role);
    const filter: Record<string, unknown> = {};
    if (!isAdmin) {
      filter.isActive = true;
      filter.endDate = { $gte: new Date() };
    }
    const promotions = await PromotionModel.find(filter).sort({ displayOrder: 1 });
    return sendSuccess(res, promotions);
  })
);

router.post(
  '/promotions',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const promo = await PromotionModel.create(req.body);
    return sendSuccess(res, promo, 'Promotion created', 201);
  })
);

router.delete(
  '/promotions/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    await PromotionModel.deleteOne({ _id: req.params.id });
    return sendSuccess(res, null, 'Promotion deleted');
  })
);

// ==================== LOYALTY ====================
router.get(
  '/loyalty',
  authenticate,
  asyncHandler(async (req, res) => {
    const [profile, transactions] = await Promise.all([
      CustomerProfileModel.findOne({ userId: req.user!.userId }).lean(),
      LoyaltyTransactionModel.find({ customerId: req.user!.userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);
    return sendSuccess(res, {
      points: profile?.loyaltyPoints || 0,
      transactions,
    });
  })
);

export default router;
