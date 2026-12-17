import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  AuditLogModel,
  BranchModel,
  EmployeeModel,
  ExpenseModel,
  FoodItemModel,
  InventoryModel,
  NotificationModel,
  OrderModel,
  PaymentModel,
  ReservationModel,
  SettingsModel,
  UserModel,
} from '../models';
import {
  authenticate,
  authorizeRoles,
  optionalAuth,
  resolveBranchScope,
} from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import {
  answerSupportQuery,
  getDemandForecast,
  getPersonalizedRecommendations,
  getSmartInventoryAlerts,
} from '../services/recommendation.service';

const router = Router();

// ==================== EXPENSES ====================
router.get(
  '/expenses',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    if (req.query.category) filter.category = req.query.category;

    const expenses = await ExpenseModel.find(filter)
      .populate('branchId', 'name code')
      .sort({ expenseDate: -1 })
      .limit(100);
    return sendSuccess(res, expenses);
  })
);

router.post(
  '/expenses',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      branchId: z.string(),
      category: z.enum([
        'ingredients',
        'salary',
        'electricity',
        'rent',
        'maintenance',
        'delivery',
        'marketing',
        'other',
      ]),
      title: z.string().min(2),
      description: z.string().optional(),
      amountMinor: z.number().int().min(1),
      expenseDate: z.string().or(z.date()),
      referenceNumber: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const expense = await ExpenseModel.create({
      ...req.body,
      branchId,
      recordedBy: req.user!.userId,
    });
    return sendSuccess(res, expense, 'Expense recorded', 201);
  })
);

// ==================== NOTIFICATIONS ====================
router.get(
  '/notifications',
  authenticate,
  asyncHandler(async (req, res) => {
    const notifications = await NotificationModel.find({ userId: req.user!.userId })
      .sort({ createdAt: -1 })
      .limit(50);
    const unreadCount = await NotificationModel.countDocuments({
      userId: req.user!.userId,
      isRead: false,
    });
    return sendSuccess(res, { notifications, unreadCount });
  })
);

router.patch(
  '/notifications/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    await NotificationModel.updateOne(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return sendSuccess(res, null, 'Notification marked as read');
  })
);

router.patch(
  '/notifications/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await NotificationModel.updateMany(
      { userId: req.user!.userId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return sendSuccess(res, null, 'All notifications marked as read');
  })
);

// ==================== ANALYTICS & REPORTS ====================
router.get(
  '/analytics/dashboard',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const orderMatch: Record<string, unknown> = {};
    if (branchScope) orderMatch.branchId = new mongoose.Types.ObjectId(branchScope);

    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;
    if (startDate || endDate) {
      if (endDate) endDate.setHours(23, 59, 59, 999);
      orderMatch.createdAt = {
        ...(startDate ? { $gte: startDate } : {}),
        ...(endDate ? { $lte: endDate } : {}),
      };
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayStr = startOfToday.toISOString().slice(0, 10);

    const validSalesFilter = {
      ...orderMatch,
      status: { $nin: ['Cancelled', 'Rejected', 'Refund Initiated'] },
      paymentStatus: { $nin: ['Failed', 'Refunded'] },
    };

    const [
      revenueAgg,
      todayRevenueAgg,
      totalOrders,
      todayOrders,
      pendingOrders,
      preparingOrders,
      completedOrders,
      cancelledOrders,
      totalCustomers,
      availableFoods,
      lowStockCount,
      activeDeliveryPartners,
      todayReservations,
      dailyRevenueSeries,
      statusDistribution,
      paymentMethodDistribution,
      topFoods,
      branchRevenue,
    ] = await Promise.all([
      OrderModel.aggregate([
        { $match: validSalesFilter },
        { $group: { _id: null, total: { $sum: '$totalMinor' } } },
      ]),
      OrderModel.aggregate([
        {
          $match: {
            ...validSalesFilter,
            createdAt: { $gte: startOfToday },
          },
        },
        { $group: { _id: null, total: { $sum: '$totalMinor' } } },
      ]),
      OrderModel.countDocuments(orderMatch),
      OrderModel.countDocuments({ ...orderMatch, createdAt: { $gte: startOfToday } }),
      OrderModel.countDocuments({ ...orderMatch, status: 'Order Placed' }),
      OrderModel.countDocuments({ ...orderMatch, status: 'Preparing' }),
      OrderModel.countDocuments({ ...orderMatch, status: 'Delivered' }),
      OrderModel.countDocuments({ ...orderMatch, status: 'Cancelled' }),
      UserModel.countDocuments({ role: 'customer', isDeleted: false }),
      FoodItemModel.countDocuments({ isAvailable: true, isDeleted: false }),
      InventoryModel.countDocuments({
        ...(branchScope ? { branchId: branchScope } : {}),
        $expr: { $lte: ['$currentStock', '$minStockLevel'] },
      }),
      EmployeeModel.countDocuments({
        ...(branchScope ? { branchId: branchScope } : {}),
        designation: 'Delivery Partner',
        isAvailableForDelivery: true,
        isDeleted: false,
      }),
      ReservationModel.countDocuments({
        ...(branchScope ? { branchId: branchScope } : {}),
        date: todayStr,
      }),
      OrderModel.aggregate([
        {
          $match: {
            ...orderMatch,
            createdAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
            status: { $nin: ['Cancelled', 'Rejected'] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenueMinor: { $sum: '$totalMinor' },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      OrderModel.aggregate([
        { $match: orderMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      PaymentModel.aggregate([
        { $match: branchScope ? { branchId: new mongoose.Types.ObjectId(branchScope) } : {} },
        { $group: { _id: '$method', count: { $sum: 1 }, amountMinor: { $sum: '$amountMinor' } } },
      ]),
      OrderModel.aggregate([
        { $match: { ...orderMatch, status: { $nin: ['Cancelled', 'Rejected'] } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.foodItemId',
            name: { $first: '$items.name' },
            quantity: { $sum: '$items.quantity' },
            revenueMinor: { $sum: '$items.totalPriceMinor' },
          },
        },
        { $sort: { quantity: -1 } },
        { $limit: 8 },
      ]),
      OrderModel.aggregate([
        { $match: { status: { $nin: ['Cancelled', 'Rejected'] } } },
        { $group: { _id: '$branchId', revenueMinor: { $sum: '$totalMinor' }, orders: { $sum: 1 } } },
      ]),
    ]);

    const branches = await BranchModel.find({ isDeleted: false }).select('name code').lean();
    const branchMap = new Map(branches.map((b) => [String(b._id), b]));

    return sendSuccess(res, {
      kpis: {
        totalRevenueMinor: revenueAgg[0]?.total || 0,
        todayRevenueMinor: todayRevenueAgg[0]?.total || 0,
        totalOrders,
        todayOrders,
        pendingOrders,
        preparingOrders,
        completedOrders,
        cancelledOrders,
        totalCustomers,
        availableFoods,
        lowStockIngredients: lowStockCount,
        activeDeliveryPartners,
        todayReservations,
      },
      charts: {
        dailyRevenue: dailyRevenueSeries,
        statusDistribution,
        paymentMethodDistribution,
        topSellingFoods: topFoods,
        branchRevenue: branchRevenue.map((br) => ({
          branchId: br._id,
          branchName: branchMap.get(String(br._id))?.name || 'Branch',
          revenueMinor: br.revenueMinor,
          orders: br.orders,
        })),
      },
    });
  })
);

router.get(
  '/reports/financial',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const match: Record<string, unknown> = {};
    if (branchScope) match.branchId = new mongoose.Types.ObjectId(branchScope);
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;
    const orderDateMatch: Record<string, unknown> = {};
    const expenseDateMatch: Record<string, unknown> = {};
    if (startDate || endDate) {
      if (endDate) endDate.setHours(23, 59, 59, 999);
      const range = {
        ...(startDate ? { $gte: startDate } : {}),
        ...(endDate ? { $lte: endDate } : {}),
      };
      orderDateMatch.createdAt = range;
      expenseDateMatch.expenseDate = range;
    }

    const [revenueAgg, expenseAgg] = await Promise.all([
      OrderModel.aggregate([
        {
          $match: {
            ...match,
            ...orderDateMatch,
            status: { $nin: ['Cancelled', 'Rejected', 'Refund Initiated'] },
            paymentStatus: { $nin: ['Failed', 'Refunded'] },
          },
        },
        {
          $group: {
            _id: null,
            grossRevenueMinor: { $sum: '$totalMinor' },
            netSalesMinor: { $sum: '$subtotalMinor' },
            taxCollectedMinor: { $sum: '$taxMinor' },
            discountsGivenMinor: { $sum: '$discountMinor' },
          },
        },
      ]),
      ExpenseModel.aggregate([
        { $match: { ...match, ...expenseDateMatch } },
        { $group: { _id: '$category', totalMinor: { $sum: '$amountMinor' } } },
      ]),
    ]);

    const rev = revenueAgg[0] || {
      grossRevenueMinor: 0,
      netSalesMinor: 0,
      taxCollectedMinor: 0,
      discountsGivenMinor: 0,
    };
    const totalExpensesMinor = expenseAgg.reduce((s, e) => s + (e.totalMinor as number), 0);
    const ingredientExpense =
      expenseAgg.find((e) => e._id === 'ingredients')?.totalMinor || 0;

    return sendSuccess(res, {
      ...rev,
      totalExpensesMinor,
      estimatedFoodCostMinor: ingredientExpense,
      estimatedGrossProfitMinor: rev.netSalesMinor - ingredientExpense,
      estimatedNetProfitMinor: rev.grossRevenueMinor - totalExpensesMinor,
      note: 'Estimated profit figures are operational estimates, not audited accounting statements.',
      expenseBreakdown: expenseAgg,
    });
  })
);

router.get(
  '/reports/export-csv',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;

    if (req.query.startDate || req.query.endDate) {
      const dateQuery: Record<string, Date> = {};
      if (req.query.startDate) dateQuery.$gte = new Date(String(req.query.startDate));
      if (req.query.endDate) {
        const end = new Date(String(req.query.endDate));
        end.setHours(23, 59, 59, 999);
        dateQuery.$lte = end;
      }
      filter.createdAt = dateQuery;
    }

    const orders = await OrderModel.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    const header = 'OrderNumber,OrderType,Status,PaymentStatus,TotalINR,CreatedAt\n';
    const rows = orders
      .map(
        (o) =>
          `${o.orderNumber},${o.orderType},${o.status},${o.paymentStatus},${(o.totalMinor / 100).toFixed(2)},${new Date(o.createdAt).toISOString()}`
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="orders-report.csv"');
    return res.send(header + rows);
  })
);

router.get(
  '/reports/export-pdf',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const PDFDocument = (await import('pdfkit')).default;
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {
      status: { $nin: ['Cancelled', 'Rejected', 'Refund Initiated'] },
      paymentStatus: { $nin: ['Refunded'] },
    };
    if (branchScope) filter.branchId = branchScope;
    if (req.query.startDate || req.query.endDate) {
      const dateQuery: Record<string, Date> = {};
      if (req.query.startDate) dateQuery.$gte = new Date(String(req.query.startDate));
      if (req.query.endDate) {
        const end = new Date(String(req.query.endDate));
        end.setHours(23, 59, 59, 999);
        dateQuery.$lte = end;
      }
      filter.createdAt = dateQuery;
    }

    const orders = await OrderModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const totalRevenueMinor = orders.reduce((s, o) => s + o.totalMinor, 0);

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    doc.fontSize(18).text('SpiceCraft Kitchen — Financial & Sales Report', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Generated: ${new Date().toISOString()}`);
    doc.text(`Total Orders Included: ${orders.length}`);
    doc.text(`Gross Revenue: INR ${(totalRevenueMinor / 100).toFixed(2)}`);
    doc.moveDown(1);

    orders.slice(0, 40).forEach((o, idx) => {
      doc
        .fontSize(9)
        .text(
          `${idx + 1}. ${o.orderNumber} | ${o.orderType} | ${o.status} | ${o.paymentStatus} | INR ${(o.totalMinor / 100).toFixed(2)}`
        );
    });
    doc.end();

    const buffer = await pdfPromise;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="financial-report.pdf"');
    return res.send(buffer);
  })
);

// ==================== INTELLIGENT FEATURES ====================
router.get(
  '/analytics/recommendations',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const items = await getPersonalizedRecommendations(req.user?.userId, 8);
    return sendSuccess(res, items);
  })
);

router.get(
  '/analytics/forecast',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const forecast = await getDemandForecast(branchScope);
    return sendSuccess(res, forecast);
  })
);

router.get(
  '/analytics/inventory-alerts',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const alerts = await getSmartInventoryAlerts(branchScope);
    return sendSuccess(res, alerts);
  })
);

router.post(
  '/assistant/chat',
  optionalAuth,
  validate({ body: z.object({ message: z.string().min(1).max(500) }) }),
  asyncHandler(async (req, res) => {
    const response = await answerSupportQuery(req.body.message, req.user?.userId);
    return sendSuccess(res, response);
  })
);

// ==================== SETTINGS & AUDIT LOGS ====================
router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    let settings = await SettingsModel.findOne();
    if (!settings) settings = await SettingsModel.create({});
    return sendSuccess(res, settings);
  })
);

router.put(
  '/settings',
  authenticate,
  authorizeRoles('super_admin'),
  asyncHandler(async (req, res) => {
    const settings = await SettingsModel.findOneAndUpdate({}, { $set: req.body }, { new: true, upsert: true });
    await AuditLogModel.create({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'UPDATE_SETTINGS',
      resource: 'settings',
      details: req.body,
    });
    return sendSuccess(res, settings, 'Settings updated');
  })
);

router.get(
  '/audit-logs',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (_req, res) => {
    const logs = await AuditLogModel.find()
      .populate('actorId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100);
    return sendSuccess(res, logs);
  })
);

export default router;
