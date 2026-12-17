import mongoose from 'mongoose';
import {
  FoodItemModel,
  IngredientModel,
  InventoryModel,
  IOrder,
  RecipeModel,
  RecipeUnit,
  StockTransactionModel,
} from '../models';
import { AppError } from '../utils/appError';

export function convertUnitQuantity(
  quantity: number,
  fromUnit: string | undefined,
  toUnit: string
): number {
  const from = (fromUnit || toUnit).toLowerCase();
  const to = toUnit.toLowerCase();
  if (from === to) return quantity;
  if (from === 'kg' && to === 'grams') return quantity * 1000;
  if (from === 'grams' && to === 'kg') return quantity / 1000;
  if (from === 'liters' && to === 'ml') return quantity * 1000;
  if (from === 'ml' && to === 'liters') return quantity / 1000;
  return quantity;
}

export function formatSmartUnit(quantity: number, unit: string): { value: number; unit: string; label: string } {
  const u = unit.toLowerCase();
  if (u === 'grams' && Math.abs(quantity) >= 1000) {
    const val = Number((quantity / 1000).toFixed(2));
    return { value: val, unit: 'kg', label: `${val} kg` };
  }
  if (u === 'ml' && Math.abs(quantity) >= 1000) {
    const val = Number((quantity / 1000).toFixed(2));
    return { value: val, unit: 'L', label: `${val} L` };
  }
  const rounded = Number(quantity.toFixed(2));
  const shortUnit = u === 'grams' ? 'g' : u === 'liters' ? 'L' : unit;
  return { value: rounded, unit: shortUnit, label: `${rounded} ${shortUnit}` };
}

async function findRecipeForFood(foodItemId: unknown, variationId?: unknown) {
  let recipe = variationId
    ? await RecipeModel.findOne({ foodItemId, variationId }).lean()
    : null;

  if (!recipe) {
    recipe = await RecipeModel.findOne({
      foodItemId,
      $or: [{ variationId: { $exists: false } }, { variationId: null }],
    }).lean();
  }

  if (!recipe) {
    recipe = await RecipeModel.findOne({ foodItemId }).lean();
  }

  return recipe;
}

async function resolveFoodItemIngredients(
  foodItemId: unknown,
  variationId?: unknown,
  multiplier = 1,
  visited = new Set<string>()
): Promise<{
  configured: boolean;
  isCombo: boolean;
  comboCount: number;
  quantities: Map<string, number>;
}> {
  const idStr = String(foodItemId);
  const quantities = new Map<string, number>();
  if (visited.has(idStr)) {
    return { configured: false, isCombo: false, comboCount: 0, quantities };
  }
  visited.add(idStr);

  const food = await FoodItemModel.findById(foodItemId).select('comboItems').lean();
  const comboItems = food?.comboItems || [];

  if (comboItems.length > 0) {
    let anyConfigured = false;
    for (const ci of comboItems) {
      const sub = await resolveFoodItemIngredients(
        ci.foodItemId,
        undefined,
        multiplier * (ci.quantity || 1),
        new Set(visited)
      );
      if (sub.configured) anyConfigured = true;
      for (const [ingId, qty] of sub.quantities.entries()) {
        quantities.set(ingId, (quantities.get(ingId) || 0) + qty);
      }
    }
    if (anyConfigured) {
      return { configured: true, isCombo: true, comboCount: comboItems.length, quantities };
    }
  }

  const recipe = await findRecipeForFood(foodItemId, variationId);
  if (!recipe || recipe.ingredients.length === 0) {
    return {
      configured: false,
      isCombo: comboItems.length > 0,
      comboCount: comboItems.length,
      quantities,
    };
  }

  const ingIds = recipe.ingredients.map((i) => i.ingredientId);
  const ingDocs = await IngredientModel.find({ _id: { $in: ingIds } }).select('unit').lean();
  const unitMap = new Map(ingDocs.map((d) => [String(d._id), d.unit]));

  for (const ing of recipe.ingredients) {
    const key = String(ing.ingredientId);
    const targetUnit = unitMap.get(key) || 'grams';
    const convertedPerServing = convertUnitQuantity(
      ing.quantity,
      (ing as { unit?: RecipeUnit }).unit || targetUnit,
      targetUnit
    );
    quantities.set(key, (quantities.get(key) || 0) + convertedPerServing * multiplier);
  }

  return {
    configured: true,
    isCombo: comboItems.length > 0,
    comboCount: comboItems.length,
    quantities,
  };
}

async function getRequiredIngredientsForOrder(
  order: Pick<IOrder, 'items'>
): Promise<Map<string, number>> {
  const required = new Map<string, number>();

  for (const item of order.items) {
    const resolved = await resolveFoodItemIngredients(
      item.foodItemId,
      item.variationId,
      item.quantity
    );
    for (const [key, qty] of resolved.quantities.entries()) {
      required.set(key, (required.get(key) || 0) + qty);
    }
  }

  return required;
}

export async function calculateRecipeRequirements(params: {
  foodItemId: string;
  variationId?: string;
  servings: number;
  branchId?: string;
}) {
  const servings = Math.max(1, Math.floor(params.servings || 1));
  const food = await FoodItemModel.findOne({ _id: params.foodItemId, isDeleted: false })
    .populate('categoryId', 'name slug')
    .populate('comboItems.foodItemId', 'name')
    .lean();

  if (!food) {
    throw new AppError('Food item not found', 404, 'NOT_FOUND');
  }

  const resolved = await resolveFoodItemIngredients(params.foodItemId, params.variationId, 1);

  if (!resolved.configured || resolved.quantities.size === 0) {
    return {
      recipeConfigured: false,
      foodItem: food,
      isCombo: resolved.isCombo,
      comboItems: food.comboItems || [],
      servings,
      hasInsufficientStock: false,
      items: [],
    };
  }

  const ingredientIds = Array.from(resolved.quantities.keys());
  const [ingredients, inventoryRows] = await Promise.all([
    IngredientModel.find({ _id: { $in: ingredientIds }, isDeleted: false }).lean(),
    InventoryModel.find({
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ingredientId: { $in: ingredientIds },
    }).lean(),
  ]);

  const ingMap = new Map(ingredients.map((i) => [String(i._id), i]));
  const now = new Date();

  const items = ingredientIds.map((ingId) => {
    const ingDoc = ingMap.get(ingId);
    const unit = ingDoc?.unit || 'grams';
    const perServingQty = Number((resolved.quantities.get(ingId) || 0).toFixed(4));
    const totalRequiredQty = Number((perServingQty * servings).toFixed(4));

    const branchRows = inventoryRows.filter((r) => String(r.ingredientId) === ingId);
    const availableStock = branchRows.reduce(
      (sum, r) => sum + Math.max(0, r.currentStock - r.reservedStock),
      0
    );
    const minStockLevel = branchRows.reduce((sum, r) => sum + (r.minStockLevel || 0), 0);
    const isExpired = branchRows.some((r) => r.expiryDate && new Date(r.expiryDate) < now);
    const remainingStock = Number((availableStock - totalRequiredQty).toFixed(4));

    let status: 'Sufficient' | 'Low Stock' | 'Insufficient' = 'Sufficient';
    if (remainingStock < 0 || isExpired) {
      status = 'Insufficient';
    } else if (remainingStock <= minStockLevel) {
      status = 'Low Stock';
    }

    return {
      ingredientId: ingId,
      ingredientName: ingDoc?.name || 'Unknown Ingredient',
      sku: ingDoc?.sku || '',
      unit,
      perServingQty,
      totalRequiredQty,
      displayPerServing: formatSmartUnit(perServingQty, unit),
      displayTotalRequired: formatSmartUnit(totalRequiredQty, unit),
      availableStock: Number(availableStock.toFixed(2)),
      displayAvailableStock: formatSmartUnit(availableStock, unit),
      remainingStock: Number(remainingStock.toFixed(2)),
      displayRemainingStock: formatSmartUnit(Math.max(0, remainingStock), unit),
      minStockLevel,
      isExpired,
      status,
    };
  });

  const hasInsufficientStock = items.some((i) => i.status === 'Insufficient');

  return {
    recipeConfigured: true,
    foodItem: food,
    isCombo: resolved.isCombo,
    comboItems: food.comboItems || [],
    servings,
    hasInsufficientStock,
    items,
  };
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
