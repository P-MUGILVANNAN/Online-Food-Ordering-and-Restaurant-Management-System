import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  AddonModel,
  BranchModel,
  CartModel,
  CouponModel,
  CustomerProfileModel,
  DeliveryModel,
  DineInSessionModel,
  EmployeeModel,
  FoodItemModel,
  FoodVariationModel,
  InvoiceModel,
  LoyaltyTransactionModel,
  OrderModel,
  OrderStatusHistoryModel,
  PaymentModel,
  SettingsModel,
  UserModel,
} from '../models';
import { authenticate, authorizeRoles, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { calculatePercentage } from '../utils/money';
import {
  autoAssignAvailableDeliveryPartner,
  generateOrderNumber,
  generateOtpCode,
  isValidOrderTransition,
} from '../services/order.service';
import {
  deductIngredientsForOrder,
  recordWastageForCancelledPreparedOrder,
  releaseReservedIngredientsForOrder,
  reserveIngredientsForOrder,
} from '../services/inventory.service';
import { emitOrderUpdate } from '../sockets';
import { createNotification } from '../services/notification.service';
import { ensureInvoiceForOrder, generateInvoicePdfBuffer } from '../services/invoice.service';

const router = Router();

const checkoutSchema = z.object({
  idempotencyKey: z.string().min(6).optional(),
  branchId: z.string(),
  orderType: z.enum(['delivery', 'takeaway', 'dine-in']),
  tableId: z.string().optional(),
  dineInSessionId: z.string().optional(),
  items: z
    .array(
      z.object({
        foodItemId: z.string(),
        variationId: z.string().optional(),
        addonIds: z.array(z.string()).default([]),
        spiceLevel: z.string().optional(),
        quantity: z.number().int().min(1).max(50),
        specialInstructions: z.string().max(300).optional(),
      })
    )
    .min(1),
  customerInfo: z.object({
    name: z.string().min(2),
    phone: z.string().min(8),
    email: z.string().email().optional(),
  }),
  deliveryAddress: z
    .object({
      line1: z.string(),
      line2: z.string().optional(),
      landmark: z.string().optional(),
      city: z.string(),
      state: z.string(),
      postalCode: z.string(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
    })
    .optional(),
  deliveryInstructions: z.string().max(300).optional(),
  preferredPickupTime: z.string().optional(),
  couponCode: z.string().optional(),
  redeemLoyaltyPoints: z.number().int().min(0).default(0),
  paymentMethod: z.enum(['cod', 'razorpay', 'upi', 'card']).default('cod'),
});

router.post(
  '/orders',
  authenticate,
  validate({ body: checkoutSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const customerId = req.user!.userId;

    if (body.idempotencyKey) {
      const existing = await OrderModel.findOne({ idempotencyKey: body.idempotencyKey });
      if (existing) {
        return sendSuccess(res, existing, 'Order already placed', 200);
      }
    }

    if (body.orderType === 'delivery' && !body.deliveryAddress?.line1) {
      throw new AppError('Delivery address is required for delivery orders', 400, 'ADDRESS_REQUIRED');
    }

    const [branch, settings] = await Promise.all([
      BranchModel.findOne({ _id: body.branchId, isActive: true, isDeleted: false }),
      SettingsModel.findOne(),
    ]);

    if (!branch) throw new AppError('Selected restaurant branch not found', 404, 'BRANCH_NOT_FOUND');
    if (branch.isTemporarilyClosed || settings?.isTemporarilyClosed) {
      throw new AppError('Restaurant is temporarily closed for orders', 400, 'RESTAURANT_CLOSED');
    }

    let createdOrder: InstanceType<typeof OrderModel> | null = null;
    let claimedCouponCode: string | undefined;
    let redeemedLoyaltyPoints = 0;

    try {
      const orderItems = [];
      let subtotalMinor = 0;
      let maxPrep = 15;

      for (const item of body.items) {
        const food = await FoodItemModel.findOne({
          _id: item.foodItemId,
          isDeleted: false,
        });

        if (!food || !food.isAvailable) {
          throw new AppError(
            `${food?.name || 'Requested item'} is currently unavailable`,
            400,
            'ITEM_UNAVAILABLE'
          );
        }

        const variation = item.variationId
          ? await FoodVariationModel.findById(item.variationId)
          : null;
        const addons =
          item.addonIds && item.addonIds.length > 0
            ? await AddonModel.find({ _id: { $in: item.addonIds } })
            : [];

        const unitPriceMinor =
          food.sellingPriceMinor +
          (variation?.priceDeltaMinor || 0) +
          addons.reduce((s, a) => s + a.priceMinor, 0);
        const totalPriceMinor = unitPriceMinor * item.quantity;
        subtotalMinor += totalPriceMinor;
        maxPrep = Math.max(maxPrep, food.prepTimeMinutes);

        orderItems.push({
          foodItemId: food._id,
          name: food.name,
          image: food.images[0],
          variationId: variation?._id,
          variationName: variation?.name,
          addons: addons.map((a) => ({
            addonId: a._id,
            name: a.name,
            priceMinor: a.priceMinor,
          })),
          spiceLevel: item.spiceLevel,
          quantity: item.quantity,
          unitPriceMinor,
          totalPriceMinor,
          specialInstructions: item.specialInstructions,
        });
      }

      if (subtotalMinor < branch.minOrderAmountMinor && body.orderType === 'delivery') {
        throw new AppError('Order does not meet branch minimum order amount', 400, 'MIN_ORDER_NOT_MET');
      }

      let discountMinor = 0;
      let appliedCouponCode: string | undefined;
      if (body.couponCode) {
        const now = new Date();
        const couponCheck = await CouponModel.findOne({
          code: body.couponCode.toUpperCase(),
          isActive: true,
          isDeleted: false,
          startDate: { $lte: now },
          expiryDate: { $gte: now },
        });

        if (!couponCheck) {
          throw new AppError('Invalid or expired coupon code', 400, 'INVALID_COUPON');
        }
        if (subtotalMinor < couponCheck.minOrderMinor) {
          throw new AppError('Order subtotal does not meet coupon minimum', 400, 'MIN_ORDER_COUPON');
        }
        if (couponCheck.firstOrderOnly) {
          const prevOrders = await OrderModel.countDocuments({
            customerId,
            status: { $nin: ['Cancelled', 'Rejected'] },
          });
          if (prevOrders > 0) {
            throw new AppError('Coupon is valid for first order only', 400, 'FIRST_ORDER_ONLY');
          }
        }

        // Atomic conditional increment so usageLimit cannot be exceeded concurrently
        const coupon = await CouponModel.findOneAndUpdate(
          {
            _id: couponCheck._id,
            $expr: { $lt: ['$usedCount', '$usageLimit'] },
          },
          { $inc: { usedCount: 1 } },
          { new: true }
        );
        if (!coupon) {
          throw new AppError('Coupon usage limit reached', 400, 'COUPON_EXHAUSTED');
        }
        claimedCouponCode = coupon.code;

        discountMinor =
          coupon.discountType === 'percentage'
            ? calculatePercentage(subtotalMinor, coupon.discountValue)
            : coupon.discountValue;
        if (coupon.maxDiscountMinor) {
          discountMinor = Math.min(discountMinor, coupon.maxDiscountMinor);
        }
        discountMinor = Math.min(discountMinor, subtotalMinor);
        appliedCouponCode = coupon.code;
      }

      // Atomic loyalty redemption
      let loyaltyDiscountMinor = 0;
      if (body.redeemLoyaltyPoints > 0) {
        const profile = await CustomerProfileModel.findOneAndUpdate(
          { userId: customerId, loyaltyPoints: { $gte: body.redeemLoyaltyPoints } },
          { $inc: { loyaltyPoints: -body.redeemLoyaltyPoints } },
          { new: true }
        );
        if (!profile) {
          throw new AppError('Insufficient loyalty points', 400, 'INSUFFICIENT_POINTS');
        }
        redeemedLoyaltyPoints = body.redeemLoyaltyPoints;

        const pointValue = settings?.loyaltyRedeemValueMinorPerPoint ?? 100;
        loyaltyDiscountMinor = Math.min(
          redeemedLoyaltyPoints * pointValue,
          Math.max(0, subtotalMinor - discountMinor)
        );

        await LoyaltyTransactionModel.create({
          customerId,
          type: 'redeemed',
          points: -redeemedLoyaltyPoints,
          description: 'Redeemed at checkout',
          balanceAfter: profile.loyaltyPoints,
        });
      }

      const taxableBase = Math.max(0, subtotalMinor - discountMinor - loyaltyDiscountMinor);
      const taxMinor = calculatePercentage(taxableBase, branch.taxRatePercent);
      const packagingChargeMinor = body.orderType === 'dine-in' ? 0 : branch.packagingChargeMinor;
      const deliveryChargeMinor =
        body.orderType !== 'delivery'
          ? 0
          : subtotalMinor >= branch.freeDeliveryThresholdMinor
            ? 0
            : branch.deliveryChargeMinor;
      const totalMinor = taxableBase + taxMinor + packagingChargeMinor + deliveryChargeMinor;

      const orderNumber = generateOrderNumber();
      const deliveryOtp = body.orderType === 'delivery' ? generateOtpCode() : undefined;

      const order = await OrderModel.create({
        orderNumber,
        idempotencyKey: body.idempotencyKey,
        customerId,
        branchId: branch._id,
        orderType: body.orderType,
        tableId: body.tableId,
        dineInSessionId: body.dineInSessionId,
        items: orderItems,
        customerInfo: body.customerInfo,
        deliveryAddress: body.deliveryAddress,
        deliveryInstructions: body.deliveryInstructions,
        preferredPickupTime: body.preferredPickupTime
          ? new Date(body.preferredPickupTime)
          : undefined,
        couponCode: appliedCouponCode,
        loyaltyPointsRedeemed: redeemedLoyaltyPoints,
        loyaltyDiscountMinor,
        subtotalMinor,
        discountMinor,
        taxMinor,
        packagingChargeMinor,
        deliveryChargeMinor,
        totalMinor,
        paymentMethod: body.paymentMethod,
        paymentStatus: 'Pending',
        status: 'Order Placed',
        estimatedPrepMinutes: maxPrep,
        estimatedDeliveryTime: new Date(Date.now() + (maxPrep + 20) * 60000),
        deliveryOtp,
      });

      await OrderStatusHistoryModel.create({
        orderId: order._id,
        toStatus: 'Order Placed',
        changedBy: customerId,
        changedByRole: req.user!.role,
        note: 'Order placed by customer',
      });

      await PaymentModel.create({
        orderId: order._id,
        customerId,
        branchId: branch._id,
        amountMinor: totalMinor,
        method: body.paymentMethod,
        status: 'Pending',
        receiptNumber: `RCPT-${orderNumber.replace('ORD-', '')}`,
      });

      if (body.paymentMethod === 'cod') {
        await CartModel.updateOne(
          { userId: customerId },
          { $set: { items: [], couponCode: undefined } }
        );
      }

      if (body.dineInSessionId) {
        await DineInSessionModel.updateOne(
          { _id: body.dineInSessionId },
          { $push: { orderIds: order._id } }
        );
      }

      createdOrder = order;
    } catch (err) {
      // Compensate claimed coupon / loyalty points if order creation failed
      if (claimedCouponCode) {
        await CouponModel.updateOne(
          { code: claimedCouponCode, usedCount: { $gt: 0 } },
          { $inc: { usedCount: -1 } }
        );
      }
      if (redeemedLoyaltyPoints > 0) {
        await CustomerProfileModel.updateOne(
          { userId: customerId },
          { $inc: { loyaltyPoints: redeemedLoyaltyPoints } }
        );
      }
      // If a concurrent duplicate request hit unique idempotencyKey index, return existing order
      const anyErr = err as { code?: number };
      if (anyErr?.code === 11000 && body.idempotencyKey) {
        const existing = await OrderModel.findOne({ idempotencyKey: body.idempotencyKey });
        if (existing) {
          return sendSuccess(res, existing, 'Order already placed', 200);
        }
      }
      throw err;
    }

    if (createdOrder) {
      const ord = createdOrder as InstanceType<typeof OrderModel>;
      await ensureInvoiceForOrder(ord);
      if (ord.paymentMethod === 'cod') {
        await autoAssignAvailableDeliveryPartner(ord);
        emitOrderUpdate(ord, 'order:created', ord);

        // Notify branch admins & kitchen staff
        const branchStaff = await UserModel.find({
          branchId: ord.branchId,
          role: { $in: ['branch_admin', 'kitchen_staff'] },
          isActive: true,
        }).select('_id');

        for (const staff of branchStaff) {
          await createNotification({
            userId: staff._id as mongoose.Types.ObjectId,
            branchId: ord.branchId,
            type: 'ORDER_PLACED',
            title: `New Order ${ord.orderNumber}`,
            message: `New ${ord.orderType} order received (${ord.items.length} items).`,
            link: `/admin/orders`,
          });
        }
      }
    }

    return sendSuccess(res, createdOrder, 'Order placed successfully', 201);
  })
);

router.get(
  '/orders',
  authenticate,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const status = req.query.status as string | undefined;
    const orderType = req.query.orderType as string | undefined;
    const search = req.query.search as string | undefined;

    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'customer') {
      filter.customerId = req.user!.userId;
    } else if (req.user!.role === 'delivery_partner') {
      filter.assignedDeliveryPartnerId = req.user!.userId;
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) filter.branchId = branchScope;
      // Hide unpaid online orders from admin/kitchen until payment is completed
      filter.$nor = [{ paymentMethod: { $ne: 'cod' }, paymentStatus: { $in: ['Pending', 'Failed'] } }];
    }

    if (status) filter.status = status;
    if (orderType) filter.orderType = orderType;
    if (search) {
      filter.$or = [
        { orderNumber: new RegExp(search, 'i') },
        { 'customerInfo.name': new RegExp(search, 'i') },
        { 'customerInfo.phone': new RegExp(search, 'i') },
      ];
    }

    const [orders, total] = await Promise.all([
      OrderModel.find(filter)
        .populate('branchId', 'name code address phone')
        .populate('assignedDeliveryPartnerId', 'name phone')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      OrderModel.countDocuments(filter),
    ]);

    return sendSuccess(res, orders, 'Orders fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.get(
  '/orders/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const idParam = String(req.params.id);
    const query = idParam.match(/^[0-9a-fA-F]{24}$/)
      ? { _id: idParam }
      : { orderNumber: idParam };
    const order = await OrderModel.findOne(query)
      .populate('branchId', 'name code address phone')
      .populate('assignedDeliveryPartnerId', 'name phone')
      .populate('tableId', 'tableNumber floorZone')
      .lean();

    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    if (
      req.user!.role === 'customer' &&
      String(order.customerId) !== req.user!.userId
    ) {
      throw new AppError('Unauthorized to view this order', 403, 'FORBIDDEN');
    }

    if (
      req.user!.role === 'delivery_partner' &&
      String(order.assignedDeliveryPartnerId?._id || order.assignedDeliveryPartnerId) !==
        req.user!.userId
    ) {
      throw new AppError('Unauthorized to view this delivery order', 403, 'FORBIDDEN');
    }

    if (!['customer', 'super_admin', 'delivery_partner'].includes(req.user!.role)) {
      resolveBranchScope(req, String((order.branchId as { _id?: unknown })?._id || order.branchId));
    }

    const [history, payment, invoice] = await Promise.all([
      OrderStatusHistoryModel.find({ orderId: order._id }).sort({ createdAt: 1 }).lean(),
      PaymentModel.findOne({ orderId: order._id }).lean(),
      InvoiceModel.findOne({ orderId: order._id }).lean(),
    ]);

    return sendSuccess(res, { order, history, payment, invoice });
  })
);

router.patch(
  '/orders/:id/status',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff', 'delivery_partner', 'waiter'),
  validate({
    body: z.object({
      status: z.enum([
        'Order Placed',
        'Order Confirmed',
        'Preparing',
        'Ready for Pickup',
        'Out for Delivery',
        'Delivered',
        'Rejected',
        'Cancelled',
        'Refund Initiated',
      ]),
      note: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    resolveBranchScope(req, String(order.branchId));

    const nextStatus = req.body.status;
    if (!isValidOrderTransition(order.orderType, order.status, nextStatus)) {
      throw new AppError(
        `Invalid status transition from "${order.status}" to "${nextStatus}" for ${order.orderType} order`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const prevStatus = order.status;

    if (nextStatus === 'Order Confirmed') {
      await reserveIngredientsForOrder(order, req.user!.userId);
      await autoAssignAvailableDeliveryPartner(order);
    } else if (nextStatus === 'Preparing') {
      await deductIngredientsForOrder(order, req.user!.userId);
    } else if (nextStatus === 'Cancelled' || nextStatus === 'Rejected') {
      if (order.inventoryDeducted) {
        await recordWastageForCancelledPreparedOrder(order, req.user!.userId);
      } else {
        await releaseReservedIngredientsForOrder(order, req.user!.userId);
      }
      if (req.body.note) {
        if (nextStatus === 'Rejected') order.rejectionReason = req.body.note;
        else order.cancellationReason = req.body.note;
      }
    } else if (nextStatus === 'Delivered') {
      if (order.paymentMethod === 'cod' && order.paymentStatus === 'Pending') {
        order.paymentStatus = 'Paid';
        await PaymentModel.updateOne(
          { orderId: order._id },
          { $set: { status: 'Paid', paidAt: new Date() } }
        );
      }
      // Award loyalty points
      if (order.customerId) {
        const pointsEarned = Math.floor(order.totalMinor / 10000);
        if (pointsEarned > 0) {
          const profile = await CustomerProfileModel.findOneAndUpdate(
            { userId: order.customerId },
            {
              $inc: {
                loyaltyPoints: pointsEarned,
                totalOrdersCount: 1,
                totalSpentMinor: order.totalMinor,
              },
            },
            { new: true, upsert: true }
          );
          await LoyaltyTransactionModel.create({
            customerId: order.customerId,
            orderId: order._id,
            type: 'earned',
            points: pointsEarned,
            description: `Earned from order ${order.orderNumber}`,
            balanceAfter: profile.loyaltyPoints,
          });
        }
      }
    }

    // Atomic conditional update prevents concurrent status transition races
    const updatedOrder = await OrderModel.findOneAndUpdate(
      { _id: order._id, status: prevStatus },
      {
        $set: {
          status: nextStatus,
          paymentStatus: order.paymentStatus,
          inventoryReserved: order.inventoryReserved,
          inventoryDeducted: order.inventoryDeducted,
          ...(order.rejectionReason ? { rejectionReason: order.rejectionReason } : {}),
          ...(order.cancellationReason ? { cancellationReason: order.cancellationReason } : {}),
        },
      },
      { new: true }
    );
    if (!updatedOrder) {
      throw new AppError('Order status was modified concurrently; please retry', 409, 'CONCURRENT_UPDATE');
    }

    await OrderStatusHistoryModel.create({
      orderId: updatedOrder._id,
      fromStatus: prevStatus,
      toStatus: nextStatus,
      changedBy: req.user!.userId,
      changedByRole: req.user!.role,
      note: req.body.note,
    });

    emitOrderUpdate(updatedOrder, 'order:updated', updatedOrder);
    if (updatedOrder.customerId) {
      await createNotification({
        userId: updatedOrder.customerId,
        branchId: updatedOrder.branchId,
        type: 'ORDER_STATUS',
        title: `Order ${updatedOrder.orderNumber}: ${updatedOrder.status}`,
        message: `Your order status has been updated to ${updatedOrder.status}.`,
        link: `/orders/${updatedOrder._id}`,
        emailTo: updatedOrder.customerInfo.email,
      });
    }

    return sendSuccess(res, updatedOrder, 'Order status updated');
  })
);

router.post(
  '/orders/:id/cancel',
  authenticate,
  validate({ body: z.object({ reason: z.string().min(3).optional() }) }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.params.id);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    if (req.user!.role === 'customer' && String(order.customerId) !== req.user!.userId) {
      throw new AppError('Unauthorized', 403, 'FORBIDDEN');
    }

    if (!['Order Placed', 'Order Confirmed'].includes(order.status)) {
      throw new AppError(
        'Order cannot be cancelled once food preparation has started',
        400,
        'CANCELLATION_WINDOW_CLOSED'
      );
    }

    const prevStatus = order.status;
    await releaseReservedIngredientsForOrder(order, req.user!.userId);
    const reason = req.body.reason || 'Cancelled by customer';
    const nextPaymentStatus = order.paymentStatus === 'Paid' ? 'Refund Pending' : order.paymentStatus;

    const updatedOrder = await OrderModel.findOneAndUpdate(
      { _id: order._id, status: { $in: ['Order Placed', 'Order Confirmed'] } },
      {
        $set: {
          status: 'Cancelled',
          cancellationReason: reason,
          paymentStatus: nextPaymentStatus,
          inventoryReserved: order.inventoryReserved,
        },
      },
      { new: true }
    );
    if (!updatedOrder) {
      throw new AppError(
        'Order cannot be cancelled once food preparation has started',
        400,
        'CANCELLATION_WINDOW_CLOSED'
      );
    }

    await OrderStatusHistoryModel.create({
      orderId: updatedOrder._id,
      fromStatus: prevStatus,
      toStatus: 'Cancelled',
      changedBy: req.user!.userId,
      changedByRole: req.user!.role,
      note: reason,
    });

    emitOrderUpdate(updatedOrder, 'order:updated', updatedOrder);
    return sendSuccess(res, updatedOrder, 'Order cancelled successfully');
  })
);

router.post(
  '/orders/:id/reorder',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findOne({ _id: req.params.id, customerId: req.user!.userId });
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    let cart = await CartModel.findOne({ userId: req.user!.userId });
    if (!cart) {
      cart = await CartModel.create({
        userId: req.user!.userId,
        branchId: order.branchId,
        items: [],
      });
    } else {
      cart.branchId = order.branchId;
    }

    const unavailable: string[] = [];
    for (const item of order.items) {
      const food = await FoodItemModel.findOne({ _id: item.foodItemId, isDeleted: false });
      if (!food || !food.isAvailable) {
        unavailable.push(item.name);
        continue;
      }
      const addonIds = (item.addons || []).map((a) => String(a.addonId));
      const sig = `${String(food._id)}|${item.variationId ? String(item.variationId) : ''}|${addonIds.sort().join(',')}|${item.spiceLevel || ''}|${item.specialInstructions || ''}`;
      const existing = cart.items.find((ci) => ci.customizationSignature === sig);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        cart.items.push({
          foodItemId: food._id as never,
          variationId: item.variationId as never,
          addonIds: addonIds as never,
          spiceLevel: item.spiceLevel as never,
          quantity: item.quantity,
          specialInstructions: item.specialInstructions,
          customizationSignature: sig,
        });
      }
    }

    await cart.save();
    return sendSuccess(res, { unavailable }, 'Available items added to cart');
  })
);

// ==================== KITCHEN DISPLAY SYSTEM ====================
router.get(
  '/kitchen/orders',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {
      status: { $in: ['Order Placed', 'Order Confirmed', 'Preparing', 'Ready for Pickup'] },
    };
    if (branchScope) filter.branchId = branchScope;

    const orders = await OrderModel.find(filter)
      .populate('branchId', 'name code')
      .populate('tableId', 'tableNumber')
      .sort({ createdAt: 1 })
      .lean();

    return sendSuccess(res, orders);
  })
);

router.get(
  '/kitchen/history',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const search = (req.query.search as string) || '';
    const orderType = req.query.orderType as string | undefined;
    const status = req.query.status as string | undefined;
    const sortOrder = req.query.sort === 'oldest' ? 1 : -1;

    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    if (orderType) filter.orderType = orderType;
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $in: ['Ready for Pickup', 'Out for Delivery', 'Delivered', 'Cancelled', 'Rejected'] };
    }
    if (search) {
      filter.orderNumber = new RegExp(search, 'i');
    }
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;
    if (startDate || endDate) {
      if (endDate) endDate.setHours(23, 59, 59, 999);
      filter.createdAt = {
        ...(startDate ? { $gte: startDate } : {}),
        ...(endDate ? { $lte: endDate } : {}),
      };
    }

    const [orders, total] = await Promise.all([
      OrderModel.find(filter)
        .populate('branchId', 'name code')
        .populate('tableId', 'tableNumber')
        .sort({ createdAt: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      OrderModel.countDocuments(filter),
    ]);

    const orderIds = orders.map((o) => o._id);
    const histories = await OrderStatusHistoryModel.find({
      orderId: { $in: orderIds },
      toStatus: { $in: ['Preparing', 'Ready for Pickup'] },
    }).lean();

    const historyMap = new Map<string, { prepStartedAt?: Date; prepCompletedAt?: Date }>();
    for (const h of histories) {
      const key = String(h.orderId);
      const entry = historyMap.get(key) || {};
      if (h.toStatus === 'Preparing' && !entry.prepStartedAt) entry.prepStartedAt = h.createdAt;
      if (h.toStatus === 'Ready for Pickup') entry.prepCompletedAt = h.createdAt;
      historyMap.set(key, entry);
    }

    const enriched = orders.map((o) => {
      const times = historyMap.get(String(o._id)) || {};
      const durationMinutes =
        times.prepStartedAt && times.prepCompletedAt
          ? Math.max(
              1,
              Math.round(
                (new Date(times.prepCompletedAt).getTime() - new Date(times.prepStartedAt).getTime()) /
                  60000
              )
            )
          : o.estimatedPrepMinutes;
      return {
        ...o,
        prepStartedAt: times.prepStartedAt || null,
        prepCompletedAt: times.prepCompletedAt || null,
        totalPrepDurationMinutes: durationMinutes,
      };
    });

    return sendSuccess(res, enriched, 'Kitchen history fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.get(
  '/kitchen/stats',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const branchMatch: Record<string, unknown> = {};
    if (branchScope) branchMatch.branchId = new mongoose.Types.ObjectId(branchScope);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      todayOrders,
      newOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      avgPrepAgg,
      statusDistribution,
      hourlyActivity,
      recentCompleted,
    ] = await Promise.all([
      OrderModel.countDocuments({ ...branchMatch, createdAt: { $gte: startOfToday } }),
      OrderModel.countDocuments({
        ...branchMatch,
        status: { $in: ['Order Placed', 'Order Confirmed'] },
      }),
      OrderModel.countDocuments({ ...branchMatch, status: 'Preparing' }),
      OrderModel.countDocuments({ ...branchMatch, status: 'Ready for Pickup' }),
      OrderModel.countDocuments({
        ...branchMatch,
        status: 'Delivered',
        createdAt: { $gte: startOfToday },
      }),
      OrderModel.aggregate([
        { $match: branchMatch },
        { $group: { _id: null, avgPrep: { $avg: '$estimatedPrepMinutes' } } },
      ]),
      OrderModel.aggregate([
        { $match: branchMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      OrderModel.aggregate([
        { $match: { ...branchMatch, createdAt: { $gte: new Date(Date.now() - 24 * 3600000) } } },
        { $group: { _id: { $hour: '$createdAt' }, orders: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      OrderModel.find({
        ...branchMatch,
        status: { $in: ['Ready for Pickup', 'Delivered'] },
      })
        .populate('tableId', 'tableNumber')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
    ]);

    return sendSuccess(res, {
      kpis: {
        todayOrders,
        newOrders,
        preparingOrders,
        readyOrders,
        completedOrders,
        avgPrepMinutes: Math.round(avgPrepAgg[0]?.avgPrep || 0),
      },
      charts: {
        statusDistribution,
        hourlyActivity: hourlyActivity.map((h) => ({
          hour: `${String(h._id).padStart(2, '0')}:00`,
          orders: h.orders,
        })),
      },
      recentCompleted,
    });
  })
);

// ==================== INVOICES ====================
router.get(
  '/invoices/:orderId/pdf',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.params.orderId);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

    if (req.user!.role === 'customer' && String(order.customerId) !== req.user!.userId) {
      throw new AppError('Unauthorized', 403, 'FORBIDDEN');
    }

    const pdfBuffer = await generateInvoicePdfBuffer(order);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.orderNumber}.pdf"`);
    return res.send(pdfBuffer);
  })
);

export default router;
