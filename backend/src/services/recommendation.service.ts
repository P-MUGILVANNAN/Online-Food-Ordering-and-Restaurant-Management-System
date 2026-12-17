import mongoose from 'mongoose';
import {
  BranchModel,
  CustomerProfileModel,
  FavouriteModel,
  FoodItemModel,
  InventoryModel,
  OrderModel,
  ReservationModel,
  SettingsModel,
} from '../models';

/**
 * Transparent rule-based recommendation engine:
 * Scores available dishes using customer's order history, favourites, dietary preferences,
 * popularity (orderCount), and ratings.
 */
export async function getPersonalizedRecommendations(userId?: string, limit = 8) {
  const foods = await FoodItemModel.find({ isAvailable: true, isDeleted: false })
    .populate('categoryId', 'name slug')
    .lean();

  if (!userId) {
    return foods
      .sort((a, b) => b.orderCount + b.averageRating * 10 - (a.orderCount + a.averageRating * 10))
      .slice(0, limit)
      .map((f) => ({
        ...f,
        recommendationReason: f.isBestSeller ? 'Best Seller' : 'Popular Dish',
      }));
  }

  const [profile, favourites, recentOrders] = await Promise.all([
    CustomerProfileModel.findOne({ userId }).lean(),
    FavouriteModel.find({ userId }).lean(),
    OrderModel.find({ customerId: userId, status: { $nin: ['Cancelled', 'Rejected'] } })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const favFoodIds = new Set(favourites.map((f) => String(f.foodItemId)));
  const orderedCounts = new Map<string, number>();
  const orderedCategories = new Map<string, number>();

  const foodMap = new Map(foods.map((f) => [String(f._id), f]));

  for (const order of recentOrders) {
    for (const item of order.items) {
      const fId = String(item.foodItemId);
      orderedCounts.set(fId, (orderedCounts.get(fId) || 0) + item.quantity);
      const food = foodMap.get(fId);
      if (food?.categoryId) {
        const catId = String((food.categoryId as { _id?: unknown })._id || food.categoryId);
        orderedCategories.set(catId, (orderedCategories.get(catId) || 0) + 1);
      }
    }
  }

  const dietaryPrefs = new Set(profile?.dietaryPreferences || []);

  const scored = foods.map((food) => {
    let score = food.averageRating * 5 + Math.min(food.orderCount, 100) * 0.3;
    let reason = 'Popular choice';

    const fId = String(food._id);
    const catId = String((food.categoryId as { _id?: unknown })?._id || food.categoryId);

    if (orderedCounts.has(fId)) {
      score += orderedCounts.get(fId)! * 8;
      reason = 'Frequently ordered by you';
    } else if (orderedCategories.has(catId)) {
      score += orderedCategories.get(catId)! * 4;
      reason = 'Based on your favourite categories';
    }

    if (favFoodIds.has(fId)) {
      score += 12;
      reason = 'In your favourites';
    }

    if (dietaryPrefs.size > 0 && dietaryPrefs.has(food.dietaryType as never)) {
      score += 10;
      if (reason === 'Popular choice') reason = 'Matches your dietary preference';
    }

    return { ...food, _score: score, recommendationReason: reason };
  });

  return scored
    .sort((a, b) => b._score - a._score)
    .slice(0, limit)
    .map(({ _score, ...rest }) => rest);
}

/**
 * Baseline moving-average demand forecasting from historical orders.
 */
export async function getDemandForecast(branchId?: string) {
  const match: Record<string, unknown> = {
    status: { $nin: ['Cancelled', 'Rejected'] },
    createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
  };
  if (branchId) match.branchId = new mongoose.Types.ObjectId(branchId);

  const dailyOrders = await OrderModel.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        orders: { $sum: 1 },
        revenueMinor: { $sum: '$totalMinor' },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const counts = dailyOrders.map((d) => d.orders as number);
  const windowSize = Math.min(7, counts.length || 1);
  const recentWindow = counts.slice(-windowSize);
  const avgDailyOrders =
    recentWindow.length > 0
      ? Math.round(recentWindow.reduce((s, n) => s + n, 0) / recentWindow.length)
      : 0;

  const peakHours = await OrderModel.aggregate([
    { $match: match },
    { $group: { _id: { $hour: '$createdAt' }, orders: { $sum: 1 } } },
    { $sort: { orders: -1 } },
    { $limit: 5 },
  ]);

  const topItems = await OrderModel.aggregate([
    { $match: match },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.foodItemId',
        name: { $first: '$items.name' },
        totalQty: { $sum: '$items.quantity' },
      },
    },
    { $sort: { totalQty: -1 } },
    { $limit: 5 },
  ]);

  return {
    method: '7-day Simple Moving Average (Estimate)',
    isEstimate: true,
    historicalDaysAnalyzed: dailyOrders.length,
    estimatedNextDayOrders: avgDailyOrders,
    estimatedWeeklyOrders: avgDailyOrders * 7,
    peakOrderingHours: peakHours.map((p) => ({
      hour: `${String(p._id).padStart(2, '0')}:00`,
      historicalOrderCount: p.orders,
    })),
    projectedTopItems: topItems.map((i) => ({
      foodItemId: i._id,
      name: i.name,
      estimatedDailyUnits: Math.max(1, Math.round(i.totalQty / Math.max(1, dailyOrders.length))),
    })),
  };
}

export async function getSmartInventoryAlerts(branchId?: string) {
  const query: Record<string, unknown> = {};
  if (branchId) query.branchId = branchId;

  const items = await InventoryModel.find(query)
    .populate('ingredientId', 'name unit sku')
    .populate('branchId', 'name code')
    .lean();

  const now = new Date();
  const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const lowStockAlerts = items
    .filter((i) => i.currentStock - i.reservedStock <= i.minStockLevel)
    .map((i) => ({
      inventoryId: i._id,
      branch: i.branchId,
      ingredient: i.ingredientId,
      availableStock: Math.max(0, i.currentStock - i.reservedStock),
      minStockLevel: i.minStockLevel,
      severity: i.currentStock <= 0 ? 'critical' : 'warning',
    }));

  const expiryAlerts = items
    .filter((i) => i.expiryDate && new Date(i.expiryDate) <= sevenDaysFromNow)
    .map((i) => ({
      inventoryId: i._id,
      branch: i.branchId,
      ingredient: i.ingredientId,
      expiryDate: i.expiryDate,
      isExpired: i.expiryDate ? new Date(i.expiryDate) < now : false,
    }));

  return { lowStockAlerts, expiryAlerts };
}

/**
 * Customer Support Assistant: answers customer queries strictly from live MongoDB data.
 */
export async function answerSupportQuery(queryText: string, userId?: string) {
  const q = queryText.toLowerCase().trim();
  const settings = await SettingsModel.findOne().lean();

  if (q.includes('hour') || q.includes('open') || q.includes('time') || q.includes('close')) {
    const branches = await BranchModel.find({ isActive: true, isDeleted: false }).lean();
    return {
      intent: 'opening_hours',
      reply: `Our standard opening hours are ${settings?.openingHoursText || '09:00 AM - 11:00 PM'}.`,
      data: branches.map((b) => ({
        name: b.name,
        openingTime: b.openingTime,
        closingTime: b.closingTime,
        city: b.address.city,
      })),
    };
  }

  if (q.includes('cancel') || q.includes('refund')) {
    return {
      intent: 'policies',
      reply: `Cancellation Policy: ${settings?.cancellationPolicy}\nRefund Policy: ${settings?.refundPolicy}`,
      data: {
        cancellationWindowMinutes: settings?.cancellationWindowMinutes,
      },
    };
  }

  if (q.includes('order') || q.includes('track') || q.includes('status')) {
    if (!userId) {
      return {
        intent: 'order_tracking',
        reply: 'Please sign in to view your live order status and tracking details.',
        data: [],
      };
    }
    const orders = await OrderModel.find({ customerId: userId })
      .sort({ createdAt: -1 })
      .limit(3)
      .select('orderNumber status totalMinor createdAt orderType')
      .lean();

    if (orders.length === 0) {
      return {
        intent: 'order_tracking',
        reply: 'You have not placed any orders yet.',
        data: [],
      };
    }

    const latest = orders[0];
    return {
      intent: 'order_tracking',
      reply: `Your latest order ${latest.orderNumber} (${latest.orderType}) is currently "${latest.status}".`,
      data: orders,
    };
  }

  if (q.includes('reserv') || q.includes('table') || q.includes('book')) {
    if (!userId) {
      return {
        intent: 'reservation',
        reply: 'You can reserve a table from our Table Reservation page after signing in.',
        data: [],
      };
    }
    const reservations = await ReservationModel.find({ customerId: userId })
      .sort({ createdAt: -1 })
      .limit(3)
      .populate('branchId', 'name')
      .lean();
    return {
      intent: 'reservation',
      reply:
        reservations.length > 0
          ? `You have ${reservations.length} recent reservation(s). Latest: ${reservations[0].reservationCode} on ${reservations[0].date} at ${reservations[0].timeSlot} (${reservations[0].status}).`
          : 'You have no table reservations yet. Visit the Reserve Table page to book one!',
      data: reservations,
    };
  }

  if (q.includes('deliver') || q.includes('charge') || q.includes('fee')) {
    const branches = await BranchModel.find({ isActive: true, isDeleted: false }).lean();
    return {
      intent: 'delivery_info',
      reply:
        'Delivery charges and minimum order amounts vary by branch. Free delivery applies above the branch threshold.',
      data: branches.map((b) => ({
        branch: b.name,
        deliveryChargeMinor: b.deliveryChargeMinor,
        freeDeliveryThresholdMinor: b.freeDeliveryThresholdMinor,
        minOrderAmountMinor: b.minOrderAmountMinor,
      })),
    };
  }

  // Default: search available menu items matching keywords
  const keywords = q.split(/\s+/).filter((w) => w.length > 2);
  const foodFilter: Record<string, unknown> = { isAvailable: true, isDeleted: false };
  if (keywords.length > 0) {
    foodFilter.$or = keywords.map((kw) => ({ name: new RegExp(kw, 'i') }));
  }
  const foods = await FoodItemModel.find(foodFilter).limit(5).select('name sellingPriceMinor dietaryType').lean();

  return {
    intent: 'menu_search',
    reply:
      foods.length > 0
        ? `Here are some available dishes matching your query: ${foods.map((f) => f.name).join(', ')}.`
        : 'I can help you with menu items, order tracking, delivery charges, table reservations, opening hours, and cancellation policies. What would you like to check?',
    data: foods,
  };
}
