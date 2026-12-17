import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  DeliveryModel,
  EmployeeModel,
  OrderModel,
  OrderStatusHistoryModel,
  PaymentModel,
  UserModel,
} from '../models';
import { authenticate, authorizeRoles, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { emitOrderUpdate } from '../sockets';
import { createNotification } from '../services/notification.service';
import { assignPendingDeliveriesToPartner } from '../services/order.service';

const router = Router();

router.get(
  '/deliveries',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'delivery_partner'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'delivery_partner') {
      filter.deliveryPartnerId = req.user!.userId;
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) filter.branchId = branchScope;
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.statusGroup === 'assigned') {
      filter.status = { $in: ['Assigned', 'Accepted'] };
    } else if (req.query.statusGroup === 'active') {
      filter.status = { $in: ['Picked Up', 'Out for Delivery'] };
    } else if (req.query.statusGroup === 'completed') {
      filter.status = 'Delivered';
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

    const sortDir = req.query.sort === 'oldest' ? 1 : -1;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const [deliveries, total] = await Promise.all([
      DeliveryModel.find(filter)
        .populate(
          'orderId',
          'orderNumber customerInfo deliveryAddress deliveryInstructions totalMinor paymentMethod paymentStatus status items createdAt estimatedDeliveryTime'
        )
        .populate('branchId', 'name address phone')
        .populate('deliveryPartnerId', 'name phone')
        .sort({ createdAt: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      DeliveryModel.countDocuments(filter),
    ]);

    const search = ((req.query.search as string) || '').trim().toLowerCase();
    const filtered = search
      ? deliveries.filter((d) => {
          const ord = d.orderId as unknown as { orderNumber?: string; customerInfo?: { name?: string } };
          return (
            ord?.orderNumber?.toLowerCase().includes(search) ||
            ord?.customerInfo?.name?.toLowerCase().includes(search)
          );
        })
      : deliveries;

    return sendSuccess(res, filtered, 'Deliveries fetched', 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.get(
  '/deliveries/stats',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'delivery_partner'),
  asyncHandler(async (req, res) => {
    const match: Record<string, unknown> = {};
    if (req.user!.role === 'delivery_partner') {
      match.deliveryPartnerId = new mongoose.Types.ObjectId(req.user!.userId);
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) match.branchId = new mongoose.Types.ObjectId(branchScope);
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      todayAssigned,
      pendingPickups,
      activeDeliveries,
      completedDeliveries,
      failedDeliveries,
      avgDurationAgg,
      dailyPerformance,
      weeklyPerformance,
      statusDistribution,
      employee,
    ] = await Promise.all([
      DeliveryModel.countDocuments({ ...match, assignedAt: { $gte: startOfToday } }),
      DeliveryModel.countDocuments({ ...match, status: { $in: ['Assigned', 'Accepted'] } }),
      DeliveryModel.countDocuments({
        ...match,
        status: { $in: ['Picked Up', 'Out for Delivery'] },
      }),
      DeliveryModel.countDocuments({ ...match, status: 'Delivered' }),
      DeliveryModel.countDocuments({ ...match, status: 'Failed' }),
      DeliveryModel.aggregate([
        { $match: { ...match, status: 'Delivered', deliveredAt: { $exists: true } } },
        {
          $project: {
            durationMinutes: {
              $divide: [{ $subtract: ['$deliveredAt', '$assignedAt'] }, 60000],
            },
          },
        },
        { $group: { _id: null, avgMinutes: { $avg: '$durationMinutes' } } },
      ]),
      DeliveryModel.aggregate([
        { $match: { ...match, createdAt: { $gte: new Date(Date.now() - 7 * 86400000) } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            delivered: { $sum: { $cond: [{ $eq: ['$status', 'Delivered'] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      DeliveryModel.aggregate([
        { $match: { ...match, createdAt: { $gte: new Date(Date.now() - 28 * 86400000) } } },
        {
          $group: {
            _id: { $isoWeek: '$createdAt' },
            delivered: { $sum: { $cond: [{ $eq: ['$status', 'Delivered'] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      DeliveryModel.aggregate([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      EmployeeModel.findOne({ userId: req.user!.userId }).select('isAvailableForDelivery').lean(),
    ]);

    return sendSuccess(res, {
      kpis: {
        todayAssigned,
        pendingPickups,
        activeDeliveries,
        completedDeliveries,
        failedDeliveries,
        avgDeliveryMinutes: Math.round(avgDurationAgg[0]?.avgMinutes || 0),
      },
      isAvailableForDelivery: employee?.isAvailableForDelivery ?? true,
      charts: {
        dailyPerformance: dailyPerformance.map((d) => ({
          date: d._id.slice(5),
          delivered: d.delivered,
          total: d.total,
        })),
        weeklyPerformance: weeklyPerformance.map((w) => ({
          week: `W${w._id}`,
          delivered: w.delivered,
          total: w.total,
        })),
        statusDistribution,
      },
    });
  })
);

router.patch(
  '/deliveries/availability',
  authenticate,
  authorizeRoles('delivery_partner'),
  validate({ body: z.object({ isAvailableForDelivery: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const emp = await EmployeeModel.findOneAndUpdate(
      { userId: req.user!.userId },
      { $set: { isAvailableForDelivery: req.body.isAvailableForDelivery } },
      { new: true }
    );
    let newlyAssignedCount = 0;
    if (req.body.isAvailableForDelivery && emp) {
      newlyAssignedCount = await assignPendingDeliveriesToPartner(
        req.user!.userId,
        emp.branchId
      );
    }
    return sendSuccess(
      res,
      {
        isAvailableForDelivery: emp?.isAvailableForDelivery ?? req.body.isAvailableForDelivery,
        newlyAssignedCount,
      },
      'Availability updated'
    );
  })
);

router.post(
  '/deliveries/assign',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      orderId: z.string(),
      deliveryPartnerId: z.string(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.body.orderId);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
    if (order.orderType !== 'delivery') {
      throw new AppError(
        'Delivery partner can only be assigned to delivery orders',
        400,
        'INVALID_ORDER_TYPE'
      );
    }
    resolveBranchScope(req, String(order.branchId));

    const partner = await UserModel.findOne({
      _id: req.body.deliveryPartnerId,
      role: 'delivery_partner',
      isActive: true,
    });
    if (!partner) throw new AppError('Delivery partner not found', 404, 'NOT_FOUND');

    const otpCode = order.deliveryOtp || String(Math.floor(1000 + Math.random() * 9000));
    order.assignedDeliveryPartnerId = partner._id as never;
    order.deliveryOtp = otpCode;
    await order.save();

    const delivery = await DeliveryModel.findOneAndUpdate(
      { orderId: order._id },
      {
        orderId: order._id,
        branchId: order.branchId,
        deliveryPartnerId: partner._id,
        status: 'Assigned',
        otpCode,
        assignedAt: new Date(),
      },
      { new: true, upsert: true }
    );

    await createNotification({
      userId: partner._id as never,
      branchId: order.branchId,
      type: 'DELIVERY_ASSIGNED',
      title: `New Delivery Assigned: ${order.orderNumber}`,
      message: `Deliver to ${order.customerInfo.name} (${order.deliveryAddress?.line1 || ''})`,
      link: `/delivery`,
    });

    emitOrderUpdate(order, 'order:updated', order);
    return sendSuccess(res, delivery, 'Delivery partner assigned', 201);
  })
);

router.patch(
  '/deliveries/:id/status',
  authenticate,
  authorizeRoles('delivery_partner', 'super_admin', 'branch_admin'),
  validate({
    body: z.object({
      status: z.enum(['Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed']),
      otpCode: z.string().optional(),
      failureReason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const delivery = await DeliveryModel.findById(req.params.id);
    if (!delivery) throw new AppError('Delivery record not found', 404, 'NOT_FOUND');

    if (
      req.user!.role === 'delivery_partner' &&
      String(delivery.deliveryPartnerId) !== req.user!.userId
    ) {
      throw new AppError('You can only update deliveries assigned to you', 403, 'FORBIDDEN');
    }

    const order = await OrderModel.findById(delivery.orderId);
    if (!order) throw new AppError('Associated order not found', 404, 'NOT_FOUND');

    const { status, otpCode, failureReason } = req.body;

    if (status === 'Delivered') {
      if (delivery.status === 'Delivered' || delivery.otpVerified) {
        throw new AppError('Delivery has already been completed', 400, 'ALREADY_DELIVERED');
      }
      const expectedOtp = String(delivery.otpCode || order.deliveryOtp || '').trim();
      const providedOtp = String(otpCode || '').trim();
      if (!providedOtp || !expectedOtp || providedOtp !== expectedOtp) {
        throw new AppError('Invalid delivery confirmation OTP', 400, 'INVALID_OTP');
      }
      const prevOrderStatus = order.status;
      delivery.otpVerified = true;
      delivery.deliveredAt = new Date();
      order.status = 'Delivered';
      if (order.paymentMethod === 'cod' && order.paymentStatus === 'Pending') {
        order.paymentStatus = 'Paid';
        await PaymentModel.updateOne(
          { orderId: order._id },
          { $set: { status: 'Paid', paidAt: new Date() } }
        );
      }
      await OrderStatusHistoryModel.create({
        orderId: order._id,
        fromStatus: prevOrderStatus,
        toStatus: 'Delivered',
        changedBy: req.user!.userId,
        changedByRole: req.user!.role,
        note: 'Delivered & OTP verified',
      });
      if (order.customerId) {
        await createNotification({
          userId: order.customerId,
          branchId: order.branchId,
          type: 'ORDER_DELIVERED',
          title: `Order ${order.orderNumber} Delivered`,
          message: 'Your order has been delivered. Enjoy your meal!',
          link: `/orders/${order._id}`,
        });
      }
    } else if (status === 'Out for Delivery' || status === 'Picked Up') {
      if (!['Ready for Pickup', 'Out for Delivery'].includes(order.status)) {
        throw new AppError(
          'Cannot confirm pickup before kitchen preparation is completed',
          400,
          'ORDER_NOT_READY'
        );
      }
      if (status === 'Picked Up') delivery.pickedUpAt = new Date();
      if (order.status !== 'Out for Delivery') {
        const prev = order.status;
        order.status = 'Out for Delivery';
        await OrderStatusHistoryModel.create({
          orderId: order._id,
          fromStatus: prev,
          toStatus: 'Out for Delivery',
          changedBy: req.user!.userId,
          changedByRole: req.user!.role,
          note: 'Picked up by delivery partner',
        });
      }
    } else if (status === 'Accepted') {
      delivery.acceptedAt = new Date();
    } else if (status === 'Failed') {
      delivery.failureReason = failureReason || 'Delivery failed';
    }

    delivery.status = status;
    await delivery.save();
    await order.save();

    emitOrderUpdate(order, 'order:updated', order);
    return sendSuccess(res, { delivery, order }, 'Delivery status updated');
  })
);

export default router;
