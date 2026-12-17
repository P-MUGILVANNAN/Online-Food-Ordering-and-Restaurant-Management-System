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
    const table = await TableModel.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true }
    );
    if (!table) throw new AppError('Table not found', 404, 'NOT_FOUND');
    return sendSuccess(res, table, 'Table status updated');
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

export default router;
