import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AttendanceModel, EmployeeModel, LeaveModel, ShiftModel, UserModel } from '../models';
import { authenticate, authorizeRoles, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { assignPendingDeliveriesToPartner } from '../services/order.service';
import { UserRole } from '../types/roles';

const router = Router();

const DESIGNATION_TO_ROLE: Record<string, UserRole> = {
  'Restaurant Manager': 'branch_admin',
  Chef: 'kitchen_staff',
  'Kitchen Assistant': 'kitchen_staff',
  Waiter: 'waiter',
  Cashier: 'cashier',
  'Delivery Partner': 'delivery_partner',
};

router.get(
  '/employees',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = { isDeleted: false };
    if (branchScope) filter.branchId = branchScope;
    if (req.query.designation) filter.designation = req.query.designation;

    const employees = await EmployeeModel.find(filter)
      .populate('userId', 'name email phone role isActive')
      .populate('branchId', 'name code')
      .sort({ createdAt: -1 });
    return sendSuccess(res, employees);
  })
);

router.post(
  '/employees',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      name: z.string().min(2),
      email: z.string().email(),
      phone: z.string().min(8),
      password: z.string().min(6).default('Password@123'),
      branchId: z.string(),
      designation: z.enum([
        'Restaurant Manager',
        'Chef',
        'Kitchen Assistant',
        'Waiter',
        'Cashier',
        'Delivery Partner',
      ]),
      salaryMinor: z.number().int().min(0).default(2500000),
      joiningDate: z.string().optional(),
      shiftStart: z.string().default('09:00'),
      shiftEnd: z.string().default('18:00'),
      status: z.enum(['Active', 'On Leave', 'Inactive', 'Terminated']).default('Active'),
      vehicleNumber: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const existing = await UserModel.findOne({ email: req.body.email.toLowerCase() });
    if (existing) throw new AppError('Email already exists', 409, 'EMAIL_EXISTS');

    const role = DESIGNATION_TO_ROLE[req.body.designation] || 'waiter';
    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const isActive = !['Inactive', 'Terminated'].includes(req.body.status);

    const user = await UserModel.create({
      name: req.body.name,
      email: req.body.email.toLowerCase(),
      phone: req.body.phone,
      passwordHash,
      role,
      branchId,
      isActive,
      isEmailVerified: true,
    });

    const employee = await EmployeeModel.create({
      userId: user._id,
      employeeCode: `EMP-${Date.now().toString().slice(-5)}`,
      branchId,
      designation: req.body.designation,
      joiningDate: req.body.joiningDate ? new Date(req.body.joiningDate) : new Date(),
      salaryMinor: req.body.salaryMinor,
      shiftStart: req.body.shiftStart,
      shiftEnd: req.body.shiftEnd,
      status: req.body.status,
      vehicleNumber: req.body.vehicleNumber,
    });

    if (role === 'delivery_partner' && isActive) {
      await assignPendingDeliveriesToPartner(String(user._id), branchId);
    }

    return sendSuccess(res, { employee, user }, 'Employee registered', 201);
  })
);

router.get(
  '/attendance',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    if (req.query.date) filter.date = req.query.date;

    const records = await AttendanceModel.find(filter)
      .populate({ path: 'employeeId', populate: { path: 'userId', select: 'name email' } })
      .sort({ date: -1 })
      .limit(100);
    return sendSuccess(res, records);
  })
);

router.post(
  '/attendance',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      employeeId: z.string(),
      branchId: z.string(),
      date: z.string(),
      status: z.enum(['Present', 'Absent', 'Half Day', 'Leave']),
      notes: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const record = await AttendanceModel.findOneAndUpdate(
      { employeeId: req.body.employeeId, date: req.body.date },
      { ...req.body, branchId, checkIn: new Date() },
      { new: true, upsert: true }
    );
    return sendSuccess(res, record, 'Attendance recorded');
  })
);

router.get(
  '/shifts',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff', 'waiter', 'cashier'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    const shifts = await ShiftModel.find(filter)
      .populate({ path: 'employeeId', populate: { path: 'userId', select: 'name' } })
      .sort({ date: -1 });
    return sendSuccess(res, shifts);
  })
);

router.post(
  '/shifts',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const shift = await ShiftModel.create({ ...req.body, branchId });
    return sendSuccess(res, shift, 'Shift scheduled', 201);
  })
);

router.get(
  '/leaves',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (!['super_admin', 'branch_admin'].includes(req.user!.role)) {
      const emp = await EmployeeModel.findOne({ userId: req.user!.userId });
      if (emp) filter.employeeId = emp._id;
    } else {
      const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
      if (branchScope) filter.branchId = branchScope;
    }
    const leaves = await LeaveModel.find(filter)
      .populate({ path: 'employeeId', populate: { path: 'userId', select: 'name' } })
      .sort({ createdAt: -1 });
    return sendSuccess(res, leaves);
  })
);

router.post(
  '/leaves',
  authenticate,
  asyncHandler(async (req, res) => {
    const emp = await EmployeeModel.findOne({ userId: req.user!.userId });
    if (!emp) throw new AppError('Employee record not found', 404, 'NOT_FOUND');
    const leave = await LeaveModel.create({
      ...req.body,
      employeeId: emp._id,
      branchId: emp.branchId,
    });
    return sendSuccess(res, leave, 'Leave request submitted', 201);
  })
);

router.patch(
  '/leaves/:id/status',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({ body: z.object({ status: z.enum(['Approved', 'Rejected']) }) }),
  asyncHandler(async (req, res) => {
    const leave = await LeaveModel.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status, reviewedBy: req.user!.userId } },
      { new: true }
    );
    if (!leave) throw new AppError('Leave request not found', 404, 'NOT_FOUND');
    return sendSuccess(res, leave, 'Leave status updated');
  })
);

export default router;
