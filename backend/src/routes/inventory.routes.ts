import { Router } from 'express';
import { z } from 'zod';
import {
  IngredientModel,
  InventoryModel,
  PurchaseOrderModel,
  RecipeModel,
  StockTransactionModel,
  SupplierModel,
} from '../models';
import { authenticate, authorizeRoles, resolveBranchScope } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

const router = Router();

// ==================== INGREDIENTS ====================
router.get(
  '/ingredients',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (_req, res) => {
    const ingredients = await IngredientModel.find({ isDeleted: false }).sort({ name: 1 });
    return sendSuccess(res, ingredients);
  })
);

router.post(
  '/ingredients',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      name: z.string().min(2),
      sku: z.string().min(2),
      category: z.string().min(2),
      unit: z.enum(['grams', 'kg', 'ml', 'liters', 'pieces', 'packets']),
      defaultMinStock: z.number().min(0).default(1000),
      costPerUnitMinor: z.number().int().min(0).default(0),
    }),
  }),
  asyncHandler(async (req, res) => {
    const ingredient = await IngredientModel.create(req.body);
    return sendSuccess(res, ingredient, 'Ingredient created', 201);
  })
);

// ==================== RECIPES ====================
router.get(
  '/recipes',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.query.foodItemId) filter.foodItemId = req.query.foodItemId;
    const recipes = await RecipeModel.find(filter)
      .populate('foodItemId', 'name')
      .populate('variationId', 'name')
      .populate('ingredients.ingredientId', 'name unit sku');
    return sendSuccess(res, recipes);
  })
);

router.post(
  '/recipes',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      foodItemId: z.string(),
      variationId: z.string().optional(),
      ingredients: z
        .array(
          z.object({
            ingredientId: z.string(),
            quantity: z.number().positive(),
          })
        )
        .min(1),
      notes: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const filter = {
      foodItemId: req.body.foodItemId,
      ...(req.body.variationId
        ? { variationId: req.body.variationId }
        : { variationId: { $exists: false } }),
    };
    const recipe = await RecipeModel.findOneAndUpdate(filter, req.body, {
      new: true,
      upsert: true,
    });
    return sendSuccess(res, recipe, 'Recipe saved', 201);
  })
);

// ==================== BRANCH INVENTORY ====================
router.get(
  '/inventory',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;

    const inventory = await InventoryModel.find(filter)
      .populate('branchId', 'name code')
      .populate('ingredientId', 'name sku unit category')
      .populate('supplierId', 'name')
      .sort({ currentStock: 1 });
    return sendSuccess(res, inventory);
  })
);

router.post(
  '/inventory/adjust',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  validate({
    body: z.object({
      branchId: z.string(),
      ingredientId: z.string(),
      type: z.enum(['stock_in', 'stock_out', 'wastage', 'adjustment']),
      quantity: z.number().positive(),
      minStockLevel: z.number().min(0).optional(),
      batchNumber: z.string().optional(),
      expiryDate: z.string().optional(),
      reason: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const { ingredientId, type, quantity, minStockLevel, batchNumber, expiryDate, reason } = req.body;

    const delta = type === 'stock_in' ? quantity : -quantity;
    const setFields: Record<string, unknown> = {};
    if (minStockLevel !== undefined) setFields.minStockLevel = minStockLevel;
    if (batchNumber) setFields.batchNumber = batchNumber;
    if (expiryDate) setFields.expiryDate = new Date(expiryDate);
    if (type === 'stock_in') setFields.lastRestockedAt = new Date();

    let updatedInv;
    if (delta >= 0) {
      updatedInv = await InventoryModel.findOneAndUpdate(
        { branchId, ingredientId },
        {
          $inc: { currentStock: delta },
          $setOnInsert: { reservedStock: 0, ...(minStockLevel === undefined ? { minStockLevel: 500 } : {}) },
          ...(Object.keys(setFields).length > 0 ? { $set: setFields } : {}),
        },
        { new: true, upsert: true }
      );
    } else {
      updatedInv = await InventoryModel.findOneAndUpdate(
        { branchId, ingredientId, currentStock: { $gte: quantity } },
        {
          $inc: { currentStock: delta },
          ...(Object.keys(setFields).length > 0 ? { $set: setFields } : {}),
        },
        { new: true }
      );
      if (!updatedInv) {
        throw new AppError('Stock cannot become negative', 400, 'NEGATIVE_STOCK');
      }
    }

    await StockTransactionModel.create({
      branchId,
      ingredientId,
      type,
      quantity: delta,
      balanceAfter: updatedInv.currentStock,
      reason: reason || `Manual ${type}`,
      performedBy: req.user!.userId,
    });

    return sendSuccess(res, updatedInv, 'Inventory updated');
  })
);

router.get(
  '/inventory/transactions',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin', 'kitchen_staff'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    const txs = await StockTransactionModel.find(filter)
      .populate('ingredientId', 'name unit')
      .populate('performedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    return sendSuccess(res, txs);
  })
);

// ==================== SUPPLIERS ====================
router.get(
  '/suppliers',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (_req, res) => {
    const suppliers = await SupplierModel.find({ isDeleted: false })
      .populate('suppliedIngredientIds', 'name sku unit')
      .sort({ name: 1 });
    return sendSuccess(res, suppliers);
  })
);

router.post(
  '/suppliers',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      name: z.string().min(2),
      contactPerson: z.string().min(2),
      phone: z.string().min(8),
      email: z.string().email().optional(),
      address: z.string().min(3),
      gstNumber: z.string().optional(),
      suppliedIngredientIds: z.array(z.string()).default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const supplier = await SupplierModel.create(req.body);
    return sendSuccess(res, supplier, 'Supplier created', 201);
  })
);

// ==================== PURCHASE ORDERS ====================
router.get(
  '/purchases',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const branchScope = resolveBranchScope(req, req.query.branchId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (branchScope) filter.branchId = branchScope;
    const pos = await PurchaseOrderModel.find(filter)
      .populate('supplierId', 'name phone')
      .populate('branchId', 'name code')
      .populate('items.ingredientId', 'name unit')
      .sort({ createdAt: -1 });
    return sendSuccess(res, pos);
  })
);

router.post(
  '/purchases',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  validate({
    body: z.object({
      branchId: z.string(),
      supplierId: z.string(),
      items: z
        .array(
          z.object({
            ingredientId: z.string(),
            quantity: z.number().positive(),
            unitPriceMinor: z.number().int().min(0),
            batchNumber: z.string().optional(),
            expiryDate: z.string().optional(),
          })
        )
        .min(1),
      notes: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const branchId = resolveBranchScope(req, req.body.branchId) || req.body.branchId;
    const items = req.body.items.map((item: { quantity: number; unitPriceMinor: number }) => ({
      ...item,
      totalMinor: Math.round(item.quantity * item.unitPriceMinor),
    }));
    const totalAmountMinor = items.reduce((s: number, i: { totalMinor: number }) => s + i.totalMinor, 0);

    const po = await PurchaseOrderModel.create({
      poNumber: `PO-${Date.now().toString().slice(-6)}`,
      branchId,
      supplierId: req.body.supplierId,
      items,
      totalAmountMinor,
      notes: req.body.notes,
      createdBy: req.user!.userId,
    });
    return sendSuccess(res, po, 'Purchase order created', 201);
  })
);

router.post(
  '/purchases/:id/receive',
  authenticate,
  authorizeRoles('super_admin', 'branch_admin'),
  asyncHandler(async (req, res) => {
    const po = await PurchaseOrderModel.findById(req.params.id);
    if (!po) throw new AppError('Purchase order not found', 404, 'NOT_FOUND');
    resolveBranchScope(req, String(po.branchId));

    // Atomically claim the PO as Received so concurrent requests cannot double-restock
    const claimedPo = await PurchaseOrderModel.findOneAndUpdate(
      { _id: po._id, status: { $ne: 'Received' } },
      {
        $set: {
          status: 'Received',
          receivedBy: req.user!.userId,
          receivedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!claimedPo) {
      throw new AppError('Purchase order already received', 400, 'ALREADY_RECEIVED');
    }

    for (const item of claimedPo.items) {
      const inv = await InventoryModel.findOneAndUpdate(
        { branchId: claimedPo.branchId, ingredientId: item.ingredientId },
        {
          $inc: { currentStock: item.quantity },
          $setOnInsert: { reservedStock: 0, minStockLevel: 1000 },
          $set: {
            purchasePriceMinor: item.unitPriceMinor,
            supplierId: claimedPo.supplierId,
            lastRestockedAt: new Date(),
            ...(item.batchNumber ? { batchNumber: item.batchNumber } : {}),
            ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}),
          },
        },
        { new: true, upsert: true }
      );

      await StockTransactionModel.create({
        branchId: claimedPo.branchId,
        ingredientId: item.ingredientId,
        type: 'stock_in',
        quantity: item.quantity,
        balanceAfter: inv.currentStock,
        purchaseOrderId: claimedPo._id,
        idempotencyKey: `po:${String(claimedPo._id)}:${String(item.ingredientId)}`,
        reason: `Received PO ${claimedPo.poNumber}`,
        performedBy: req.user!.userId,
      });
    }

    return sendSuccess(res, claimedPo, 'Purchase order received and inventory updated');
  })
);

export default router;
