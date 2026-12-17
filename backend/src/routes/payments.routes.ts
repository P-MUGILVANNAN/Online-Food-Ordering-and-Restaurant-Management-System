import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { CartModel, OrderModel, PaymentModel, RefundModel, UserModel } from '../models';
import { authenticate, authorizeRoles, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import {
  createGatewayOrder,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from '../services/payment.service';
import { createNotification } from '../services/notification.service';
import { autoAssignAvailableDeliveryPartner } from '../services/order.service';
import { emitOrderUpdate } from '../sockets';

const router = Router();

router.post(
  '/payments/create-order',
  authenticate,
  validate({ body: z.object({ orderId: z.string() }) }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.body.orderId);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
    if (String(order.customerId) !== req.user!.userId) {
      throw new AppError('Unauthorized', 403, 'FORBIDDEN');
    }
    if (order.paymentStatus === 'Paid') {
      throw new AppError('Order is already paid', 400, 'ALREADY_PAID');
    }

    const gatewayOrder = await createGatewayOrder({
      amountMinor: order.totalMinor,
      receipt: order.orderNumber,
    });

    const upiUri = `upi://pay?pa=spicecraft@okicici&pn=SpiceCraft%20Kitchen&am=${(
      order.totalMinor / 100
    ).toFixed(2)}&cu=INR&tn=${encodeURIComponent(order.orderNumber)}`;
    const upiQrDataUrl = await QRCode.toDataURL(upiUri);

    await PaymentModel.updateOne(
      { orderId: order._id },
      { $set: { gatewayOrderId: gatewayOrder.gatewayOrderId } }
    );

    return sendSuccess(
      res,
      { ...gatewayOrder, upiQrDataUrl, upiId: 'spicecraft@okicici' },
      'Payment order initialized'
    );
  })
);

router.post(
  '/payments/verify',
  authenticate,
  validate({
    body: z.object({
      orderId: z.string(),
      gatewayOrderId: z.string(),
      gatewayPaymentId: z.string(),
      gatewaySignature: z.string(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { orderId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;
    const order = await OrderModel.findById(orderId);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
    if (
      req.user!.role === 'customer' &&
      String(order.customerId) !== req.user!.userId
    ) {
      throw new AppError('Unauthorized to verify payment for this order', 403, 'FORBIDDEN');
    }

    const isValid = verifyRazorpaySignature({
      gatewayOrderId,
      gatewayPaymentId,
      gatewaySignature,
    });

    if (!isValid) {
      await PaymentModel.updateOne(
        { orderId: order._id },
        { $set: { status: 'Failed', failureReason: 'Invalid payment signature' } }
      );
      order.paymentStatus = 'Failed';
      await order.save();
      throw new AppError('Payment signature verification failed', 400, 'INVALID_SIGNATURE');
    }

    const payment = await PaymentModel.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          status: 'Paid',
          gatewayOrderId,
          gatewayPaymentId,
          gatewaySignature,
          paidAt: new Date(),
        },
      },
      { new: true }
    );

    order.paymentStatus = 'Paid';
    await order.save();
    await autoAssignAvailableDeliveryPartner(order);
    emitOrderUpdate(order, 'order:updated', order);
    emitOrderUpdate(order, 'order:created', order);

    if (order.customerId) {
      await CartModel.updateOne(
        { userId: order.customerId },
        { $set: { items: [], couponCode: undefined } }
      );
      await createNotification({
        userId: order.customerId,
        branchId: order.branchId,
        type: 'PAYMENT_SUCCESS',
        title: `Payment Confirmed for ${order.orderNumber}`,
        message: 'Your payment has been verified successfully.',
        link: `/orders/${order._id}`,
      });
    }

    const branchStaff = await UserModel.find({
      branchId: order.branchId,
      role: { $in: ['branch_admin', 'kitchen_staff'] },
      isActive: true,
    }).select('_id');
    for (const staff of branchStaff) {
      await createNotification({
        userId: staff._id as never,
        branchId: order.branchId,
        type: 'ORDER_PLACED',
        title: `New Paid Order ${order.orderNumber}`,
        message: `New ${order.orderType} order received (${order.items.length} items).`,
        link: `/admin/orders`,
      });
    }

    return sendSuccess(res, { payment, order }, 'Payment verified successfully');
  })
);

router.post(
  '/payments/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const rawBody = JSON.stringify(req.body);
    if (!signature || !verifyWebhookSignature(rawBody, signature)) {
      throw new AppError('Invalid webhook signature', 400, 'INVALID_WEBHOOK');
    }

    const event = req.body?.event;
    if (event === 'payment.captured') {
      const entity = req.body?.payload?.payment?.entity;
      if (entity?.order_id) {
        const payment = await PaymentModel.findOneAndUpdate(
          { gatewayOrderId: entity.order_id },
          {
            $set: {
              status: 'Paid',
              gatewayPaymentId: entity.id,
              paidAt: new Date(),
            },
          },
          { new: true }
        );
        if (payment) {
          await OrderModel.updateOne({ _id: payment.orderId }, { $set: { paymentStatus: 'Paid' } });
        }
      }
    }

    return sendSuccess(res, { received: true });
  })
);

router.get(
  '/payments',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'customer') {
      filter.customerId = req.user!.userId;
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) filter.branchId = branchScope;
    }

    const payments = await PaymentModel.find(filter)
      .populate('orderId', 'orderNumber orderType status')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, payments);
  })
);

// ==================== REFUNDS ====================
router.get(
  '/refunds',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;

    const refunds = await RefundModel.find(filter)
      .populate('orderId', 'orderNumber totalMinor')
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, refunds);
  })
);

router.post(
  '/refunds',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      orderId: z.string(),
      amountMinor: z.number().int().min(1).optional(),
      reason: z.string().min(3),
    }),
  }),
  asyncHandler(async (req, res) => {
    const order = await OrderModel.findById(req.body.orderId);
    if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
    resolveBranchScope(req, String(order.branchId));

    const payment = await PaymentModel.findOne({ orderId: order._id });
    if (!payment || !['Paid', 'Partially Refunded'].includes(payment.status)) {
      throw new AppError('Only paid orders can be refunded', 400, 'NOT_REFUNDABLE');
    }

    const existingRefunds = await RefundModel.find({
      paymentId: payment._id,
      status: 'Refunded',
    }).lean();
    const alreadyRefundedMinor = existingRefunds.reduce((sum, r) => sum + r.amountMinor, 0);
    const remainingRefundableMinor = payment.amountMinor - alreadyRefundedMinor;

    const refundAmount = req.body.amountMinor || remainingRefundableMinor;
    if (refundAmount <= 0 || refundAmount > remainingRefundableMinor) {
      throw new AppError('Refund amount exceeds remaining refundable amount', 400, 'INVALID_REFUND_AMOUNT');
    }

    const refund = await RefundModel.create({
      paymentId: payment._id,
      orderId: order._id,
      customerId: order.customerId,
      branchId: order.branchId,
      amountMinor: refundAmount,
      reason: req.body.reason,
      status: 'Refunded',
      processedBy: req.user!.userId,
      processedAt: new Date(),
    });

    const isFull = alreadyRefundedMinor + refundAmount >= payment.amountMinor;
    payment.status = isFull ? 'Refunded' : 'Partially Refunded';
    await payment.save();

    order.paymentStatus = payment.status;
    order.status = 'Refund Initiated';
    await order.save();

    return sendSuccess(res, refund, 'Refund processed successfully', 201);
  })
);

export default router;
