import { Router } from 'express';
import { z } from 'zod';
import {
  AddonModel,
  BranchModel,
  CartModel,
  CouponModel,
  FavouriteModel,
  FoodItemModel,
  FoodVariationModel,
  OrderModel,
  SettingsModel,
} from '../models';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { calculatePercentage } from '../utils/money';

const router = Router();

async function buildCartSummary(userId: string) {
  const cart = await CartModel.findOne({ userId });
  if (!cart || cart.items.length === 0) {
    return {
      cart: cart || { userId, items: [] },
      items: [],
      summary: {
        subtotalMinor: 0,
        discountMinor: 0,
        taxMinor: 0,
        packagingChargeMinor: 0,
        deliveryChargeMinor: 0,
        totalMinor: 0,
      },
    };
  }

  const [branch, settings] = await Promise.all([
    cart.branchId ? BranchModel.findById(cart.branchId).lean() : BranchModel.findOne({ isActive: true }).lean(),
    SettingsModel.findOne().lean(),
  ]);

  let subtotalMinor = 0;
  const enrichedItems = [];

  for (const item of cart.items) {
    const food = await FoodItemModel.findById(item.foodItemId).lean();
    if (!food || food.isDeleted) continue;

    const variation = item.variationId
      ? await FoodVariationModel.findById(item.variationId).lean()
      : null;
    const addons =
      item.addonIds && item.addonIds.length > 0
        ? await AddonModel.find({ _id: { $in: item.addonIds } }).lean()
        : [];

    const unitPriceMinor =
      food.sellingPriceMinor +
      (variation?.priceDeltaMinor || 0) +
      addons.reduce((s, a) => s + a.priceMinor, 0);
    const totalPriceMinor = unitPriceMinor * item.quantity;
    subtotalMinor += totalPriceMinor;

    enrichedItems.push({
      _id: item._id,
      foodItem: food,
      variation,
      addons,
      spiceLevel: item.spiceLevel,
      quantity: item.quantity,
      specialInstructions: item.specialInstructions,
      unitPriceMinor,
      totalPriceMinor,
      isAvailable: food.isAvailable,
    });
  }

  let discountMinor = 0;
  let couponInfo: { code: string; title: string } | null = null;
  if (cart.couponCode) {
    const coupon = await CouponModel.findOne({
      code: cart.couponCode.toUpperCase(),
      isActive: true,
      isDeleted: false,
      startDate: { $lte: new Date() },
      expiryDate: { $gte: new Date() },
    }).lean();

    if (coupon && subtotalMinor >= coupon.minOrderMinor && coupon.usedCount < coupon.usageLimit) {
      let eligible = true;
      if (coupon.firstOrderOnly) {
        const prevOrders = await OrderModel.countDocuments({
          customerId: userId,
          status: { $nin: ['Cancelled', 'Rejected'] },
        });
        if (prevOrders > 0) eligible = false;
      }
      if (eligible) {
        discountMinor =
          coupon.discountType === 'percentage'
            ? calculatePercentage(subtotalMinor, coupon.discountValue)
            : coupon.discountValue;
        if (coupon.maxDiscountMinor) {
          discountMinor = Math.min(discountMinor, coupon.maxDiscountMinor);
        }
        discountMinor = Math.min(discountMinor, subtotalMinor);
        couponInfo = { code: coupon.code, title: coupon.title };
      }
    }
  }

  const taxableBase = Math.max(0, subtotalMinor - discountMinor);
  const taxRate = branch?.taxRatePercent ?? settings?.taxRatePercent ?? 5;
  const taxMinor = calculatePercentage(taxableBase, taxRate);
  const packagingChargeMinor =
    subtotalMinor > 0
      ? branch?.packagingChargeMinor ?? settings?.defaultPackagingChargeMinor ?? 2000
      : 0;
  const freeThreshold = branch?.freeDeliveryThresholdMinor ?? 49900;
  const deliveryChargeMinor =
    subtotalMinor === 0
      ? 0
      : subtotalMinor >= freeThreshold
        ? 0
        : branch?.deliveryChargeMinor ?? settings?.defaultDeliveryChargeMinor ?? 4000;

  const totalMinor = taxableBase + taxMinor + packagingChargeMinor + deliveryChargeMinor;

  return {
    cart,
    items: enrichedItems,
    coupon: couponInfo,
    summary: {
      subtotalMinor,
      discountMinor,
      taxMinor,
      packagingChargeMinor,
      deliveryChargeMinor,
      totalMinor,
    },
  };
}

router.get(
  '/cart',
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await buildCartSummary(req.user!.userId);
    return sendSuccess(res, data);
  })
);

const addToCartSchema = z.object({
  foodItemId: z.string(),
  branchId: z.string().optional(),
  variationId: z.string().optional(),
  addonIds: z.array(z.string()).default([]),
  spiceLevel: z.enum(['mild', 'medium', 'hot', 'extra-hot']).optional(),
  quantity: z.number().int().min(1).max(50).default(1),
  specialInstructions: z.string().max(300).optional(),
});

router.post(
  '/cart/items',
  authenticate,
  validate({ body: addToCartSchema }),
  asyncHandler(async (req, res) => {
    const { foodItemId, branchId, variationId, addonIds, spiceLevel, quantity, specialInstructions } =
      req.body;

    const food = await FoodItemModel.findOne({ _id: foodItemId, isDeleted: false });
    if (!food || !food.isAvailable) {
      throw new AppError('Food item is currently unavailable', 400, 'ITEM_UNAVAILABLE');
    }

    const sortedAddons = [...addonIds].sort().join(',');
    const signature = `${foodItemId}|${variationId || ''}|${sortedAddons}|${spiceLevel || ''}|${(specialInstructions || '').trim()}`;

    let cart = await CartModel.findOne({ userId: req.user!.userId });
    if (!cart) {
      cart = await CartModel.create({
        userId: req.user!.userId,
        branchId: branchId as never,
        items: [],
      });
    } else if (branchId) {
      cart.branchId = branchId as never;
    }

    const existingIdx = cart.items.findIndex((i) => i.customizationSignature === signature);
    if (existingIdx >= 0) {
      cart.items[existingIdx].quantity += quantity;
    } else {
      cart.items.push({
        foodItemId: food._id as never,
        variationId: variationId as never,
        addonIds: addonIds as never,
        spiceLevel,
        quantity,
        specialInstructions,
        customizationSignature: signature,
      });
    }

    await cart.save();
    const summary = await buildCartSummary(req.user!.userId);
    return sendSuccess(res, summary, 'Item added to cart', 201);
  })
);

router.patch(
  '/cart/items/:itemId',
  authenticate,
  validate({
    body: z.object({
      quantity: z.number().int().min(0).max(50).optional(),
      variationId: z.string().optional(),
      addonIds: z.array(z.string()).optional(),
      spiceLevel: z.enum(['mild', 'medium', 'hot', 'extra-hot']).optional(),
      specialInstructions: z.string().max(300).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const cart = await CartModel.findOne({ userId: req.user!.userId });
    if (!cart) throw new AppError('Cart not found', 404, 'NOT_FOUND');

    const item = cart.items.find((i) => String(i._id) === req.params.itemId);
    if (!item) throw new AppError('Cart item not found', 404, 'NOT_FOUND');

    if (req.body.quantity === 0) {
      cart.items = cart.items.filter((i) => String(i._id) !== req.params.itemId);
    } else {
      if (req.body.quantity !== undefined) item.quantity = req.body.quantity;
      if (req.body.variationId !== undefined) item.variationId = req.body.variationId;
      if (req.body.addonIds !== undefined) item.addonIds = req.body.addonIds;
      if (req.body.spiceLevel !== undefined) item.spiceLevel = req.body.spiceLevel;
      if (req.body.specialInstructions !== undefined)
        item.specialInstructions = req.body.specialInstructions;

      const sortedAddons = [...(item.addonIds || []).map(String)].sort().join(',');
      item.customizationSignature = `${String(item.foodItemId)}|${item.variationId ? String(item.variationId) : ''}|${sortedAddons}|${item.spiceLevel || ''}|${(item.specialInstructions || '').trim()}`;
    }

    await cart.save();
    const summary = await buildCartSummary(req.user!.userId);
    return sendSuccess(res, summary, 'Cart updated');
  })
);

router.delete(
  '/cart/items/:itemId',
  authenticate,
  asyncHandler(async (req, res) => {
    const cart = await CartModel.findOne({ userId: req.user!.userId });
    if (!cart) throw new AppError('Cart not found', 404, 'NOT_FOUND');
    cart.items = cart.items.filter((i) => String(i._id) !== req.params.itemId);
    await cart.save();
    const summary = await buildCartSummary(req.user!.userId);
    return sendSuccess(res, summary, 'Item removed from cart');
  })
);

router.post(
  '/cart/coupon',
  authenticate,
  validate({ body: z.object({ code: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const cart = await CartModel.findOne({ userId: req.user!.userId });
    if (!cart) throw new AppError('Cart is empty', 400, 'EMPTY_CART');

    if (!req.body.code) {
      cart.couponCode = undefined;
      await cart.save();
      return sendSuccess(res, await buildCartSummary(req.user!.userId), 'Coupon removed');
    }

    const coupon = await CouponModel.findOne({
      code: req.body.code.toUpperCase(),
      isActive: true,
      isDeleted: false,
      startDate: { $lte: new Date() },
      expiryDate: { $gte: new Date() },
    });
    if (!coupon) throw new AppError('Invalid or expired coupon code', 400, 'INVALID_COUPON');

    cart.couponCode = coupon.code;
    await cart.save();
    const summary = await buildCartSummary(req.user!.userId);
    if (!summary.coupon) {
      throw new AppError(
        `Coupon requires minimum order or first-order eligibility`,
        400,
        'COUPON_INELIGIBLE'
      );
    }
    return sendSuccess(res, summary, 'Coupon applied');
  })
);

router.delete(
  '/cart',
  authenticate,
  asyncHandler(async (req, res) => {
    await CartModel.updateOne({ userId: req.user!.userId }, { $set: { items: [], couponCode: undefined } });
    return sendSuccess(res, null, 'Cart cleared');
  })
);

// ==================== FAVOURITES ====================
router.get(
  '/favourites',
  authenticate,
  asyncHandler(async (req, res) => {
    const favs = await FavouriteModel.find({ userId: req.user!.userId })
      .populate({ path: 'foodItemId', populate: { path: 'categoryId', select: 'name slug' } })
      .sort({ createdAt: -1 });
    return sendSuccess(res, favs);
  })
);

router.post(
  '/favourites/toggle',
  authenticate,
  validate({ body: z.object({ foodItemId: z.string() }) }),
  asyncHandler(async (req, res) => {
    const existing = await FavouriteModel.findOne({
      userId: req.user!.userId,
      foodItemId: req.body.foodItemId,
    });
    if (existing) {
      await existing.deleteOne();
      return sendSuccess(res, { isFavourite: false }, 'Removed from favourites');
    }
    await FavouriteModel.create({ userId: req.user!.userId, foodItemId: req.body.foodItemId });
    return sendSuccess(res, { isFavourite: true }, 'Added to favourites', 201);
  })
);

export default router;
