import mongoose from 'mongoose';
import {
  FoodItemModel,
  InventoryModel,
  IOrder,
  RecipeModel,
  StockTransactionModel,
} from '../models';
import { AppError } from '../utils/appError';

async function getRequiredIngredientsForOrder(
  order: Pick<IOrder, 'items'>
): Promise<Map<string, number>> {
  const required = new Map<string, number>();

  for (const item of order.items) {
    let recipe = item.variationId
      ? await RecipeModel.findOne({
          foodItemId: item.foodItemId,
          variationId: item.variationId,
        })
      : null;

    if (!recipe) {
      recipe = await RecipeModel.findOne({
        foodItemId: item.foodItemId,
        variationId: { $exists: false },
      });
    }

    if (!recipe) {
      recipe = await RecipeModel.findOne({ foodItemId: item.foodItemId });
    }

    if (recipe) {
      for (const ing of recipe.ingredients) {
        const key = String(ing.ingredientId);
        required.set(key, (required.get(key) || 0) + ing.quantity * item.quantity);
      }
    }
  }

  return required;
}

export async function reserveIngredientsForOrder(
  order: IOrder,
  userId?: string
): Promise<void> {
  if (order.inventoryReserved) return;

  const requiredMap = await getRequiredIngredientsForOrder(order);
  const reservedInLoop: Array<{ ingredientId: string; qty: number }> = [];

  try {
    for (const [ingredientId, qty] of requiredMap.entries()) {
      const idempotencyKey = `reserve:${String(order._id)}:${ingredientId}`;
      const existingTx = await StockTransactionModel.findOne({ idempotencyKey });
      if (existingTx) continue;

      const exists = await InventoryModel.exists({
        branchId: order.branchId,
        ingredientId,
      });
      if (!exists) continue;

      const now = new Date();
      const inv = await InventoryModel.findOneAndUpdate(
        {
          branchId: order.branchId,
          ingredientId,
          $or: [
            { expiryDate: { $exists: false } },
            { expiryDate: null },
            { expiryDate: { $gte: now } },
          ],
          $expr: { $gte: [{ $subtract: ['$currentStock', '$reservedStock'] }, qty] },
        },
        { $inc: { reservedStock: qty } },
        { new: true }
      );

      if (!inv) {
        const rawInv = await InventoryModel.findOne({ branchId: order.branchId, ingredientId });
        if (rawInv?.expiryDate && new Date(rawInv.expiryDate) < now) {
          throw new AppError(
            'Cannot reserve expired ingredient batch. Please restock fresh inventory.',
            409,
            'EXPIRED_INGREDIENT'
          );
        }
        throw new AppError(
          'Insufficient ingredient stock to confirm this order',
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      reservedInLoop.push({ ingredientId, qty });

      await StockTransactionModel.create({
        branchId: order.branchId,
        ingredientId,
        type: 'reserve',
        quantity: qty,
        balanceAfter: inv.currentStock,
        orderId: order._id,
        idempotencyKey,
        reason: `Reserved for order ${order.orderNumber}`,
        performedBy: userId ? new mongoose.Types.ObjectId(userId) : undefined,
      });
    }

    order.inventoryReserved = true;
  } catch (err) {
    // Compensate any partial reservations made in this loop
    for (const item of reservedInLoop) {
      await InventoryModel.updateOne(
        { branchId: order.branchId, ingredientId: item.ingredientId, reservedStock: { $gte: item.qty } },
        { $inc: { reservedStock: -item.qty } }
      );
      await StockTransactionModel.deleteOne({
        idempotencyKey: `reserve:${String(order._id)}:${item.ingredientId}`,
      });
    }
    throw err;
  }
}

export async function deductIngredientsForOrder(
  order: IOrder,
  userId?: string
): Promise<void> {
  if (order.inventoryDeducted) return;

  const requiredMap = await getRequiredIngredientsForOrder(order);
  const deductedInLoop: Array<{ ingredientId: string; qty: number; releasedReserve: number }> = [];

  try {
    for (const [ingredientId, qty] of requiredMap.entries()) {
      const idempotencyKey = `deduct:${String(order._id)}:${ingredientId}`;
      const existingTx = await StockTransactionModel.findOne({ idempotencyKey });
      if (existingTx) continue;

      const exists = await InventoryModel.exists({
        branchId: order.branchId,
        ingredientId,
      });
      if (!exists) continue;

      const now = new Date();
      const rawInv = await InventoryModel.findOne({ branchId: order.branchId, ingredientId });
      if (!rawInv) continue;

      if (rawInv.expiryDate && new Date(rawInv.expiryDate) < now) {
        throw new AppError(
          'Cannot prepare order with expired ingredient batch.',
          409,
          'EXPIRED_INGREDIENT'
        );
      }

      const reserveDecrement = order.inventoryReserved ? Math.min(rawInv.reservedStock, qty) : 0;

      const inv = await InventoryModel.findOneAndUpdate(
        {
          branchId: order.branchId,
          ingredientId,
          currentStock: { $gte: qty },
        },
        {
          $inc: {
            currentStock: -qty,
            ...(reserveDecrement > 0 ? { reservedStock: -reserveDecrement } : {}),
          },
        },
        { new: true }
      );

      if (!inv) {
        throw new AppError(
          'Insufficient ingredient stock to start preparation',
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      deductedInLoop.push({ ingredientId, qty, releasedReserve: reserveDecrement });

      await StockTransactionModel.create({
        branchId: order.branchId,
        ingredientId,
        type: 'stock_out',
        quantity: -qty,
        balanceAfter: inv.currentStock,
        orderId: order._id,
        idempotencyKey,
        reason: `Deducted for preparation of order ${order.orderNumber}`,
        performedBy: userId ? new mongoose.Types.ObjectId(userId) : undefined,
      });

      if (inv.currentStock <= 0) {
        await syncFoodAvailabilityForIngredient(ingredientId);
      }
    }

    order.inventoryDeducted = true;
  } catch (err) {
    // Compensate any partial deductions made in this loop
    for (const item of deductedInLoop) {
      await InventoryModel.updateOne(
        { branchId: order.branchId, ingredientId: item.ingredientId },
        {
          $inc: {
            currentStock: item.qty,
            ...(item.releasedReserve > 0 ? { reservedStock: item.releasedReserve } : {}),
          },
        }
      );
      await StockTransactionModel.deleteOne({
        idempotencyKey: `deduct:${String(order._id)}:${item.ingredientId}`,
      });
    }
    throw err;
  }
}

export async function releaseReservedIngredientsForOrder(
  order: IOrder,
  userId?: string
): Promise<void> {
  if (!order.inventoryReserved || order.inventoryDeducted) return;

  const requiredMap = await getRequiredIngredientsForOrder(order);
  for (const [ingredientId, qty] of requiredMap.entries()) {
    const idempotencyKey = `release:${String(order._id)}:${ingredientId}`;
    const existingTx = await StockTransactionModel.findOne({ idempotencyKey });
    if (existingTx) continue;

    const rawInv = await InventoryModel.findOne({ branchId: order.branchId, ingredientId });
    if (!rawInv) continue;

    const releaseQty = Math.min(rawInv.reservedStock, qty);
    const inv = await InventoryModel.findOneAndUpdate(
      {
        branchId: order.branchId,
        ingredientId,
        reservedStock: { $gte: releaseQty },
      },
      { $inc: { reservedStock: -releaseQty } },
      { new: true }
    );

    if (!inv) continue;

    await StockTransactionModel.create({
      branchId: order.branchId,
      ingredientId,
      type: 'release',
      quantity: releaseQty,
      balanceAfter: inv.currentStock,
      orderId: order._id,
      idempotencyKey,
      reason: `Released reserved stock for cancelled order ${order.orderNumber}`,
      performedBy: userId ? new mongoose.Types.ObjectId(userId) : undefined,
    });
  }

  order.inventoryReserved = false;
}

export async function recordWastageForCancelledPreparedOrder(
  order: IOrder,
  userId?: string
): Promise<void> {
  if (!order.inventoryDeducted) return;
  const requiredMap = await getRequiredIngredientsForOrder(order);
  for (const [ingredientId, qty] of requiredMap.entries()) {
    const idempotencyKey = `wastage:${String(order._id)}:${ingredientId}`;
    const existingTx = await StockTransactionModel.findOne({ idempotencyKey });
    if (existingTx) continue;

    const inv = await InventoryModel.findOne({
      branchId: order.branchId,
      ingredientId,
    });
    if (!inv) continue;

    await StockTransactionModel.create({
      branchId: order.branchId,
      ingredientId,
      type: 'wastage',
      quantity: -qty,
      balanceAfter: inv.currentStock,
      orderId: order._id,
      idempotencyKey,
      reason: `Prepared order ${order.orderNumber} cancelled`,
      performedBy: userId ? new mongoose.Types.ObjectId(userId) : undefined,
    });
  }
}

export async function syncFoodAvailabilityForIngredient(
  ingredientId: string
): Promise<void> {
  const recipes = await RecipeModel.find({ 'ingredients.ingredientId': ingredientId });
  const foodItemIds = recipes.map((r) => r.foodItemId);
  if (foodItemIds.length === 0) return;

  const inventories = await InventoryModel.find({ ingredientId });
  const hasAnyStock = inventories.some((inv) => inv.currentStock > 0);
  if (!hasAnyStock) {
    await FoodItemModel.updateMany(
      { _id: { $in: foodItemIds } },
      { $set: { isAvailable: false } }
    );
  }
}
