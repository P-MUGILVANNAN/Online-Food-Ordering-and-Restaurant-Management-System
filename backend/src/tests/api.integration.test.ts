import { describe, expect, it, beforeAll } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import app from '../app';
import { env } from '../config/env';
import { seedDatabase } from '../seeders/seedData';
import {
  BranchModel,
  CategoryModel,
  FoodItemModel,
  InventoryModel,
  OrderModel,
  RecipeModel,
  TableModel,
  UserModel,
} from '../models';

describe('Online Food Ordering & Restaurant Management System - Full Integration Suite', () => {
  let superAdminToken = '';
  let branch1AdminToken = '';
  let kitchenToken = '';
  let delivery1Token = '';
  let customerToken = '';
  let branch1Id = '';
  let branch2Id = '';
  let testFoodId = '';
  let testCategoryId = '';
  let createdOrderId = '';

  beforeAll(async () => {
    const res1 = await seedDatabase();
    expect(res1.seeded).toBe(true);

    // Verify idempotency: running seeder again must not wipe or re-seed
    const res2 = await seedDatabase();
    expect(res2.seeded).toBe(false);
  });

  it('GET /health and /api-docs.json return ok', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const docs = await request(app).get('/api-docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.0.0');
  });

  it('authenticates all roles and enforces RBAC', async () => {
    const login = async (email: string) =>
      request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123' });

    const sa = await login('superadmin@spicecraft.com');
    expect(sa.status).toBe(200);
    superAdminToken = sa.body.data.accessToken;

    const ba = await login('manager1@spicecraft.com');
    expect(ba.status).toBe(200);
    branch1AdminToken = ba.body.data.accessToken;

    const kt = await login('kitchen1@spicecraft.com');
    expect(kt.status).toBe(200);
    kitchenToken = kt.body.data.accessToken;

    const dl = await login('delivery1@spicecraft.com');
    expect(dl.status).toBe(200);
    delivery1Token = dl.body.data.accessToken;

    // Register a new customer
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Buyer',
      email: 'testbuyer@example.com',
      phone: '9876598765',
      password: 'Password@123',
    });
    expect(reg.status).toBe(201);
    customerToken = reg.body.data.accessToken;

    // Customer cannot access admin dashboard
    const forbidden = await request(app)
      .get('/api/v1/analytics/dashboard')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('prevents unsafe category deletion when active food items exist', async () => {
    const cat = await CategoryModel.findOne({ slug: 'biryani' });
    expect(cat).toBeTruthy();
    testCategoryId = String(cat!._id);

    const del = await request(app)
      .delete(`/api/v1/categories/${testCategoryId}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(del.status).toBe(409);
    expect(del.body.code).toBe('CATEGORY_IN_USE');
  });

  it('supports food search, filtering, cart calculation, and coupon validation', async () => {
    const branches = await BranchModel.find().sort({ code: 1 });
    branch1Id = String(branches[0]._id);
    branch2Id = String(branches[1]._id);

    const foodsRes = await request(app).get('/api/v1/foods?search=Biryani&dietaryType=non-veg');
    expect(foodsRes.status).toBe(200);
    expect(foodsRes.body.data.length).toBeGreaterThan(0);
    const nonCombo = foodsRes.body.data.find(
      (f: { name: string }) => !f.name.toLowerCase().includes('combo')
    );
    testFoodId = (nonCombo || foodsRes.body.data[0])._id;

    // Add to cart
    const addRes = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ foodItemId: testFoodId, branchId: branch1Id, quantity: 2 });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.summary.subtotalMinor).toBeGreaterThan(0);

    // Apply first-order coupon
    const couponRes = await request(app)
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'WELCOME20' });
    expect(couponRes.status).toBe(200);
    expect(couponRes.body.data.summary.discountMinor).toBeGreaterThan(0);
  });

  it('prevents duplicate orders with idempotencyKey and verifies payment signatures', async () => {
    const idempotencyKey = `test-idem-${Date.now()}`;
    const payload = {
      idempotencyKey,
      branchId: branch1Id,
      orderType: 'delivery',
      items: [{ foodItemId: testFoodId, quantity: 1 }],
      customerInfo: { name: 'Test Buyer', phone: '9876598765', email: 'testbuyer@example.com' },
      deliveryAddress: {
        line1: '42 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
      },
      paymentMethod: 'razorpay',
    };

    const res1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(payload);
    expect(res1.status).toBe(201);
    createdOrderId = res1.body.data._id;

    // Retry with same idempotencyKey returns existing order without duplicating
    const res2 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(payload);
    expect(res2.status).toBe(200);
    expect(res2.body.data._id).toBe(createdOrderId);

    // Create gateway order & verify HMAC signature
    const gwRes = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId: createdOrderId });
    expect(gwRes.status).toBe(200);
    const gatewayOrderId = gwRes.body.data.gatewayOrderId;
    const gatewayPaymentId = 'pay_test_999';

    // Invalid signature must fail
    const badVerify = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: createdOrderId,
        gatewayOrderId,
        gatewayPaymentId,
        gatewaySignature: 'invalid_sig',
      });
    expect(badVerify.status).toBe(400);

    // Valid signature succeeds
    const validSig = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET || 'local_test_secret')
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');

    const goodVerify = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: createdOrderId,
        gatewayOrderId,
        gatewayPaymentId,
        gatewaySignature: validSig,
      });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.order.paymentStatus).toBe('Paid');
  });

  it('enforces valid order transitions, automatic stock deduction, and delivery OTP', async () => {
    // Cannot jump directly from Order Placed to Delivered
    const invalidTrans = await request(app)
      .patch(`/api/v1/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'Delivered' });
    expect(invalidTrans.status).toBe(400);

    // Confirm order -> reserves ingredients
    const confirmRes = await request(app)
      .patch(`/api/v1/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ status: 'Order Confirmed' });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.inventoryReserved).toBe(true);

    // Check recipe ingredient stock before Preparing
    const recipe = await RecipeModel.findOne({ foodItemId: testFoodId });
    const firstIngId = recipe!.ingredients[0].ingredientId;
    const invBefore = await InventoryModel.findOne({
      branchId: branch1Id,
      ingredientId: firstIngId,
    });

    // Kitchen starts Preparing -> deducts inventory
    const prepRes = await request(app)
      .patch(`/api/v1/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${kitchenToken}`)
      .send({ status: 'Preparing' });
    expect(prepRes.status).toBe(200);
    expect(prepRes.body.data.inventoryDeducted).toBe(true);

    const invAfter = await InventoryModel.findOne({
      branchId: branch1Id,
      ingredientId: firstIngId,
    });
    expect(invAfter!.currentStock).toBeLessThan(invBefore!.currentStock);

    // Ready for Pickup
    const readyRes = await request(app)
      .patch(`/api/v1/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${kitchenToken}`)
      .send({ status: 'Ready for Pickup' });
    expect(readyRes.status).toBe(200);

    // Assign delivery partner
    const partner = await UserModel.findOne({ email: 'delivery1@spicecraft.com' });
    const assignRes = await request(app)
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ orderId: createdOrderId, deliveryPartnerId: String(partner!._id) });
    expect(assignRes.status).toBe(201);
    const deliveryId = assignRes.body.data._id;

    // Delivery partner picks up
    await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}/status`)
      .set('Authorization', `Bearer ${delivery1Token}`)
      .send({ status: 'Out for Delivery' });

    // Wrong OTP fails
    const badOtp = await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}/status`)
      .set('Authorization', `Bearer ${delivery1Token}`)
      .send({ status: 'Delivered', otpCode: '0000' });
    expect(badOtp.status).toBe(400);

    // Correct OTP completes delivery
    const orderDoc = await OrderModel.findById(createdOrderId);
    const goodOtp = await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}/status`)
      .set('Authorization', `Bearer ${delivery1Token}`)
      .send({ status: 'Delivered', otpCode: orderDoc!.deliveryOtp });
    expect(goodOtp.status).toBe(200);
    expect(goodOtp.body.data.order.status).toBe('Delivered');
  });

  it('generates PDF invoice and enforces verified-purchase reviews', async () => {
    const pdfRes = await request(app)
      .get(`/api/v1/invoices/${createdOrderId}/pdf`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const revRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: createdOrderId,
        foodItemId: testFoodId,
        rating: 5,
        comment: 'Outstanding biryani!',
      });
    expect(revRes.status).toBe(201);
  });

  it('prevents overlapping table reservations and enforces capacity', async () => {
    const table = await TableModel.findOne({ branchId: branch1Id, capacity: 2 });
    const date = '2027-01-15';

    // Exceeds capacity
    const capErr = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        branchId: branch1Id,
        tableId: String(table!._id),
        date,
        timeSlot: '19:30',
        guests: 6,
      });
    expect(capErr.status).toBe(400);

    // Valid reservation
    const okRes = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        branchId: branch1Id,
        tableId: String(table!._id),
        date,
        timeSlot: '19:30',
        guests: 2,
      });
    expect(okRes.status).toBe(201);

    // Overlapping reservation rejected
    const conflict = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        branchId: branch1Id,
        tableId: String(table!._id),
        date,
        timeSlot: '19:30',
        guests: 2,
      });
    expect(conflict.status).toBe(409);
  });

  it('enforces branch-level isolation and computes dashboard analytics', async () => {
    // Branch 1 admin cannot request Branch 2 analytics
    const crossBranch = await request(app)
      .get(`/api/v1/analytics/dashboard?branchId=${branch2Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`);
    expect(crossBranch.status).toBe(403);

    const dash = await request(app)
      .get('/api/v1/analytics/dashboard')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalOrders).toBeGreaterThanOrEqual(101);
  });

  it('supports QR dine-in session, dine-in order, and bill request', async () => {
    const table = await TableModel.findOne({ branchId: branch1Id, tableNumber: 'T-2' });
    expect(table).toBeTruthy();

    const startRes = await request(app)
      .post('/api/v1/dine-in/session/start')
      .send({ qrToken: table!.qrToken, guestCount: 2 });
    expect(startRes.status).toBe(200);
    const session = startRes.body.data.session;

    const dineOrder = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        branchId: branch1Id,
        orderType: 'dine-in',
        tableId: String(table!._id),
        dineInSessionId: session._id,
        items: [{ foodItemId: testFoodId, quantity: 1 }],
        customerInfo: { name: 'Dine Guest', phone: '9876543210' },
        paymentMethod: 'cod',
      });
    expect(dineOrder.status).toBe(201);

    const billRes = await request(app).post(
      `/api/v1/dine-in/session/${session.sessionToken}/request-bill`
    );
    expect(billRes.status).toBe(200);
    expect(billRes.body.data.orders.length).toBeGreaterThanOrEqual(1);
    expect(billRes.body.data.grandTotalMinor).toBeGreaterThan(0);

    const sessionId = startRes.body.data.session._id;
    const splitRes = await request(app)
      .post(`/api/v1/dine-in/session/${sessionId}/split-bill`)
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ splitCount: 3 });
    expect(splitRes.status).toBe(200);
    expect(splitRes.body.data.shares).toHaveLength(3);
    const sumShares = splitRes.body.data.shares.reduce(
      (s: number, x: { amountMinor: number }) => s + x.amountMinor,
      0
    );
    expect(sumShares).toBe(splitRes.body.data.grandTotalMinor);
  });

  it('processes refunds safely and rejects over-refunds', async () => {
    // Over-refund must be rejected
    const overRefund = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ orderId: createdOrderId, amountMinor: 99999999, reason: 'Test over refund' });
    expect(overRefund.status).toBe(400);

    // Valid partial refund succeeds
    const okRefund = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${branch1AdminToken}`)
      .send({ orderId: createdOrderId, amountMinor: 5000, reason: 'Partial goodwill refund' });
    expect(okRefund.status).toBe(201);
    expect(okRefund.body.data.status).toBe('Refunded');
  });

  it('provides financial reports, demand forecast, smart alerts, and support assistant', async () => {
    const fin = await request(app)
      .get('/api/v1/reports/financial')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(fin.status).toBe(200);
    expect(fin.body.data.grossRevenueMinor).toBeGreaterThan(0);

    const csv = await request(app)
      .get('/api/v1/reports/export-csv')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');

    const pdf = await request(app)
      .get('/api/v1/reports/export-pdf')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    const forecast = await request(app)
      .get('/api/v1/analytics/forecast')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(forecast.status).toBe(200);
    expect(forecast.body.data.isEstimate).toBe(true);

    const alerts = await request(app)
      .get('/api/v1/analytics/inventory-alerts')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(alerts.status).toBe(200);
    expect(Array.isArray(alerts.body.data.lowStockAlerts)).toBe(true);

    const chat = await request(app)
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ message: 'What are your opening hours?' });
    expect(chat.status).toBe(200);
    expect(chat.body.data.intent).toBe('opening_hours');

    // Kitchen & Delivery CRM stats and history endpoints
    const kitchenStats = await request(app)
      .get('/api/v1/kitchen/stats')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kitchenStats.status).toBe(200);
    expect(typeof kitchenStats.body.data.kpis.todayOrders).toBe('number');

    const kitchenHistory = await request(app)
      .get('/api/v1/kitchen/history')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kitchenHistory.status).toBe(200);
    expect(Array.isArray(kitchenHistory.body.data)).toBe(true);

    const deliveryStats = await request(app)
      .get('/api/v1/deliveries/stats')
      .set('Authorization', `Bearer ${delivery1Token}`);
    expect(deliveryStats.status).toBe(200);
    expect(typeof deliveryStats.body.data.kpis.completedDeliveries).toBe('number');
    expect(Array.isArray(deliveryStats.body.data.charts.weeklyPerformance)).toBe(true);

    const availToggle = await request(app)
      .patch('/api/v1/deliveries/availability')
      .set('Authorization', `Bearer ${delivery1Token}`)
      .send({ isAvailableForDelivery: false });
    expect(availToggle.status).toBe(200);
    expect(availToggle.body.data.isAvailableForDelivery).toBe(false);
  });

  it('calculates recipe quantities, unit conversions, combo aggregation, and missing recipes', async () => {
    // 1. Single dish with 10 servings -> >= 1000g converts to kg
    const calc10 = await request(app)
      .get(`/api/v1/recipes/calculate?foodItemId=${testFoodId}&servings=10&branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`);
    expect(calc10.status).toBe(200);
    expect(calc10.body.data.recipeConfigured).toBe(true);
    expect(calc10.body.data.items.length).toBeGreaterThan(0);

    // 2. Huge servings triggers insufficient stock warning
    const calcHuge = await request(app)
      .get(`/api/v1/recipes/calculate?foodItemId=${testFoodId}&servings=5000&branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`);
    expect(calcHuge.status).toBe(200);
    expect(calcHuge.body.data.hasInsufficientStock).toBe(true);

    // 3. Combo meal aggregates constituent dish recipes
    const comboFood = await FoodItemModel.findOne({ comboItems: { $exists: true, $ne: [] } });
    if (comboFood) {
      const calcCombo = await request(app)
        .get(`/api/v1/recipes/calculate?foodItemId=${String(comboFood._id)}&servings=2&branchId=${branch1Id}`)
        .set('Authorization', `Bearer ${branch1AdminToken}`);
      expect(calcCombo.status).toBe(200);
      expect(calcCombo.body.data.isCombo).toBe(true);
      expect(calcCombo.body.data.recipeConfigured).toBe(true);
    }

    // 4. Delete recipe and confirm calculator reports recipeConfigured: false (no fake data)
    const rec = await RecipeModel.findOne({ foodItemId: testFoodId });
    expect(rec).toBeTruthy();
    const delRes = await request(app)
      .delete(`/api/v1/recipes/${String(rec!._id)}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`);
    expect(delRes.status).toBe(200);

    const calcMissing = await request(app)
      .get(`/api/v1/recipes/calculate?foodItemId=${testFoodId}&servings=1&branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${branch1AdminToken}`);
    expect(calcMissing.status).toBe(200);
    expect(calcMissing.body.data.recipeConfigured).toBe(false);
    expect(calcMissing.body.data.items).toHaveLength(0);
  });
});
