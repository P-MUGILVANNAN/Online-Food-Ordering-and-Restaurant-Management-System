import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { BranchModel, DineInSessionModel, OrderModel, ReservationModel, TableModel } from '../models';
import { authenticate, authorizeRoles, optionalAuth, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

// ==================== TABLES ====================
router.get(
  '/tables',
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { isDeleted: false };
    if (req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.status) filter.status = req.query.status;

    const tables = await TableModel.find(filter)
      .populate('branchId', 'name code')
      .sort({ tableNumber: 1 });
    return sendSuccess(res, tables);
  })
);

router.post(
  '/tables',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      branchId: z.string(),
      tableNumber: z.string().min(1),
      capacity: z.number().int().min(1).max(24),
      floorZone: z.string().default('Main Hall'),
      status: z.enum(['Available', 'Reserved', 'Occupied', 'Cleaning', 'Unavailable']).default('Available'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const branch = await BranchModel.findById(branchId);
    if (!branch) throw new AppError('Branch not found', 404, 'NOT_FOUND');

    const qrToken = crypto.randomBytes(8).toString('hex');
    const qrUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/dine-in/${branch.code}/${req.body.tableNumber}?token=${qrToken}`;
    const qrCodeDataUrl = await QRCode.toDataURL(qrUrl);

    const table = await TableModel.create({
      ...req.body,
      branchId,
      qrToken,
      qrCodeDataUrl,
    });
    return sendSuccess(res, table, 'Table created with QR code', 201);
  })
);

router.patch(
  '/tables/:id/status',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'waiter', 'cashier'),
  validate({
    body: z.object({
      status: z.enum(['Available', 'Reserved', 'Occupied', 'Cleaning', 'Unavailable']),
    }),
  }),
  asyncHandler(async (req, res) => {
    const existing = await TableModel.findById(req.params.id);
    if (!existing) throw new AppError('Table not found', 404, 'NOT_FOUND');
    resolveBranchScope(req, String(existing.branchId));

    existing.status = req.body.status;
    await existing.save();
    return sendSuccess(res, existing, 'Table status updated');
  })
);

router.put(
  '/tables/:id',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      tableNumber: z.string().min(1).optional(),
      capacity: z.number().int().min(1).max(24).optional(),
      floorZone: z.string().min(1).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const table = await TableModel.findById(req.params.id);
    if (!table || table.isDeleted) throw new AppError('Table not found', 404, 'NOT_FOUND');
    resolveBranchScope(req, String(table.branchId));

    if (req.body.tableNumber !== undefined) table.tableNumber = req.body.tableNumber;
    if (req.body.capacity !== undefined) table.capacity = req.body.capacity;
    if (req.body.floorZone !== undefined) table.floorZone = req.body.floorZone;
    await table.save();
    return sendSuccess(res, table, 'Table updated');
  })
);

// ==================== RESERVATIONS ====================
router.get(
  '/reservations',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'customer') {
      filter.customerId = req.user!.userId;
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) filter.branchId = branchScope;
    }
    if (req.query.date) filter.date = req.query.date;
    if (req.query.status) filter.status = req.query.status;

    const reservations = await ReservationModel.find(filter)
      .populate('branchId', 'name code address')
      .populate('tableId', 'tableNumber capacity floorZone')
      .populate('customerId', 'name email phone')
      .sort({ date: 1, timeSlot: 1 });

    return sendSuccess(res, reservations);
  })
);

router.post(
  '/reservations',
  authenticate,
  validate({
    body: z.object({
      branchId: z.string(),
      tableId: z.string(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      timeSlot: z.string().min(4),
      guests: z.number().int().min(1).max(24),
      specialRequests: z.string().max(500).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { branchId, tableId, date, timeSlot, guests, specialRequests } = req.body;
    const table = await TableModel.findOne({ _id: tableId, branchId, isDeleted: false });
    if (!table) throw new AppError('Table not found at selected branch', 404, 'TABLE_NOT_FOUND');

    if (guests > table.capacity) {
      throw new AppError(
        `Selected table accommodates up to ${table.capacity} guests`,
        400,
        'CAPACITY_EXCEEDED'
      );
    }

    const overlapping = await ReservationModel.findOne({
      tableId,
      date,
      timeSlot,
      status: { $in: ['Pending', 'Confirmed', 'Checked In'] },
    });
    if (overlapping) {
      throw new AppError(
        'This table is already reserved for the selected date and time slot',
        409,
        'RESERVATION_CONFLICT'
      );
    }

    const reservation = await ReservationModel.create({
      reservationCode: `RES-${Date.now().toString().slice(-6)}`,
      customerId: req.user!.userId,
      branchId,
      tableId,
      date,
      timeSlot,
      guests,
      specialRequests,
      status: 'Confirmed',
    });

    return sendSuccess(res, reservation, 'Table reserved successfully', 201);
  })
);

router.patch(
  '/reservations/:id/status',
  authenticate,
  validate({
    body: z.object({
      status: z.enum(['Pending', 'Confirmed', 'Checked In', 'Completed', 'Cancelled', 'No Show']),
      cancellationReason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const reservation = await ReservationModel.findById(req.params.id);
    if (!reservation) throw new AppError('Reservation not found', 404, 'NOT_FOUND');

    if (
      req.user!.role === 'customer' &&
      (String(reservation.customerId) !== req.user!.userId || req.body.status !== 'Cancelled')
    ) {
      throw new AppError('Unauthorized', 403, 'FORBIDDEN');
    }

    reservation.status = req.body.status;
    if (req.body.cancellationReason) reservation.cancellationReason = req.body.cancellationReason;
    await reservation.save();

    if (req.body.status === 'Checked In') {
      await TableModel.updateOne({ _id: reservation.tableId }, { $set: { status: 'Occupied' } });
    } else if (['Completed', 'Cancelled', 'No Show'].includes(req.body.status)) {
      await TableModel.updateOne({ _id: reservation.tableId }, { $set: { status: 'Available' } });
    }

    return sendSuccess(res, reservation, 'Reservation status updated');
  })
);

// ==================== QR DINE-IN SESSIONS ====================
router.post(
  '/dine-in/session/start',
  optionalAuth,
  validate({
    body: z.object({
      qrToken: z.string(),
      guestName: z.string().optional(),
      guestPhone: z.string().optional(),
      guestCount: z.number().int().min(1).default(2),
    }),
  }),
  asyncHandler(async (req, res) => {
    const table = await TableModel.findOne({ qrToken: req.body.qrToken, isDeleted: false }).populate(
      'branchId',
      'name code address'
    );
    if (!table) throw new AppError('Invalid table QR token', 404, 'INVALID_QR');

    let session = await DineInSessionModel.findOne({
      tableId: table._id,
      status: { $in: ['active', 'bill_requested'] },
    });

    if (!session) {
      session = await DineInSessionModel.create({
        sessionToken: crypto.randomBytes(12).toString('hex'),
        branchId: table.branchId,
        tableId: table._id,
        customerId: req.user?.userId,
        guestName: req.body.guestName || req.user?.name || 'Dine-In Guest',
        guestPhone: req.body.guestPhone,
        guestCount: req.body.guestCount,
      });
      table.status = 'Occupied';
      table.currentSessionId = session._id as never;
      await table.save();
    }

    return sendSuccess(res, { session, table }, 'Dine-in session active');
  })
);

router.post(
  '/dine-in/session/:sessionToken/request-bill',
  asyncHandler(async (req, res) => {
    const session = await DineInSessionModel.findOneAndUpdate(
      { sessionToken: req.params.sessionToken, status: 'active' },
      { $set: { status: 'bill_requested' } },
      { new: true }
    );
    if (!session) throw new AppError('Active dine-in session not found', 404, 'NOT_FOUND');

    const orders = await OrderModel.find({ dineInSessionId: session._id });
    const grandTotalMinor = orders.reduce((s, o) => s + o.totalMinor, 0);
    return sendSuccess(res, { session, orders, grandTotalMinor }, 'Bill requested');
  })
);

router.post(
  '/dine-in/session/:id/close',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'waiter', 'cashier'),
  asyncHandler(async (req, res) => {
    const session = await DineInSessionModel.findByIdAndUpdate(
      req.params.id,
      { $set: { status: 'closed', closedAt: new Date() } },
      { new: true }
    );
    if (!session) throw new AppError('Session not found', 404, 'NOT_FOUND');
    await TableModel.updateOne(
      { _id: session.tableId },
      { $set: { status: 'Available', currentSessionId: null } }
    );
    return sendSuccess(res, session, 'Table cleared and session closed');
  })
);

router.get(
  '/dine-in/sessions',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'waiter', 'cashier'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = { status: { $in: ['active', 'bill_requested'] } };
    if (branchScope) filter.branchId = branchScope;

    const sessions = await DineInSessionModel.find(filter)
      .populate('tableId', 'tableNumber floorZone capacity')
      .populate('branchId', 'name code')
      .sort({ createdAt: -1 })
      .lean();

    const sessionIds = sessions.map((s) => s._id);
    const orders = await OrderModel.find({
      dineInSessionId: { $in: sessionIds },
      status: { $nin: ['Cancelled', 'Rejected'] },
    })
      .select('dineInSessionId orderNumber totalMinor status paymentStatus')
      .lean();

    const enriched = sessions.map((s) => {
      const sOrders = orders.filter((o) => String(o.dineInSessionId) === String(s._id));
      const grandTotalMinor = sOrders.reduce((sum, o) => sum + o.totalMinor, 0);
      return { ...s, orders: sOrders, grandTotalMinor };
    });

    return sendSuccess(res, enriched);
  })
);

router.post(
  '/dine-in/sessions/merge',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'waiter', 'cashier'),
  validate({
    body: z.object({
      sourceSessionId: z.string(),
      targetSessionId: z.string(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { sourceSessionId, targetSessionId } = req.body;
    if (sourceSessionId === targetSessionId) {
      throw new AppError('Cannot merge a session into itself', 400, 'INVALID_MERGE');
    }

    const [source, target] = await Promise.all([
      DineInSessionModel.findById(sourceSessionId),
      DineInSessionModel.findById(targetSessionId),
    ]);
    if (!source || !target) throw new AppError('Dine-in session not found', 404, 'NOT_FOUND');
    if (String(source.branchId) !== String(target.branchId)) {
      throw new AppError('Cannot merge sessions across different branches', 400, 'CROSS_BRANCH_MERGE');
    }
    resolveBranchScope(req, String(target.branchId));

    if (source.status === 'closed' || target.status === 'closed') {
      throw new AppError('Both sessions must be active to merge', 400, 'SESSION_CLOSED');
    }

    // Reassign orders without duplicating order totals
    await OrderModel.updateMany(
      { dineInSessionId: source._id },
      { $set: { dineInSessionId: target._id } }
    );

    const uniqueOrderIds = Array.from(
      new Set([...target.orderIds.map(String), ...source.orderIds.map(String)])
    );
    target.orderIds = uniqueOrderIds as never;
    target.guestCount += source.guestCount;
    await target.save();

    source.orderIds = [];
    source.status = 'closed';
    source.closedAt = new Date();
    await source.save();

    await TableModel.updateOne(
      { _id: source.tableId },
      { $set: { status: 'Available', currentSessionId: null } }
    );

    const mergedOrders = await OrderModel.find({
      dineInSessionId: target._id,
      status: { $nin: ['Cancelled', 'Rejected'] },
    }).lean();
    const grandTotalMinor = mergedOrders.reduce((sum, o) => sum + o.totalMinor, 0);

    return sendSuccess(
      res,
      { session: target, orders: mergedOrders, grandTotalMinor },
      'Bills merged successfully'
    );
  })
);

router.post(
  '/dine-in/session/:id/split-bill',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'waiter', 'cashier'),
  validate({
    body: z.object({
      splitCount: z.number().int().min(2).max(20),
    }),
  }),
  asyncHandler(async (req, res) => {
    const session = await DineInSessionModel.findById(req.params.id);
    if (!session) throw new AppError('Session not found', 404, 'NOT_FOUND');
    resolveBranchScope(req, String(session.branchId));

    const orders = await OrderModel.find({
      dineInSessionId: session._id,
      status: { $nin: ['Cancelled', 'Rejected'] },
    }).lean();

    const grandTotalMinor = orders.reduce((sum, o) => sum + o.totalMinor, 0);
    const { splitCount } = req.body;
    const baseShareMinor = Math.floor(grandTotalMinor / splitCount);
    const remainderMinor = grandTotalMinor % splitCount;

    const shares = Array.from({ length: splitCount }, (_, idx) => ({
      guestIndex: idx + 1,
      amountMinor: baseShareMinor + (idx < remainderMinor ? 1 : 0),
    }));

    return sendSuccess(res, {
      sessionId: session._id,
      grandTotalMinor,
      splitCount,
      shares,
    });
  })
);

export default router;
