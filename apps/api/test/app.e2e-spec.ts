import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  OrderStatus,
  ProductModerationStatus,
  ShopStatus,
} from '@quickpick/shared-types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

describe('Quick Pick API Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testCustomerEmail = `e2e.customer.${Date.now()}@quickpick.local`;
  const testGovCustomerEmail = `e2e.gov.cust.${Date.now()}@quickpick.local`;
  let createdCustomerId: string | null = null;
  let createdGovCustomerId: string | null = null;
  let createdAdminShopId: string | null = null;
  let createdAdminProductId: string | null = null;
  let createdOrderId: string | null = null;
  let rejectedOrderId: string | null = null;
  const purchasedItems: Array<{ productId: string; quantity: number }> = [
    { productId: 'prod-hc-1', quantity: 1 },
    { productId: 'prod-hc-2', quantity: 2 },
  ];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (rejectedOrderId) {
      await prisma.orderItem.deleteMany({ where: { orderId: rejectedOrderId } });
      await prisma.order.deleteMany({ where: { id: rejectedOrderId } });
    }
    if (createdOrderId) {
      await prisma.orderItem.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.order.deleteMany({ where: { id: createdOrderId } });
      for (const item of purchasedItems) {
        await prisma.product.update({
          where: { id: item.productId },
          data: { stockCount: { increment: item.quantity } },
        });
      }
    }
    if (createdCustomerId) {
      await prisma.user.deleteMany({ where: { id: createdCustomerId } });
    }
    if (createdAdminProductId) {
      await prisma.product.deleteMany({ where: { id: createdAdminProductId } });
    }
    if (createdAdminShopId) {
      await prisma.shop.deleteMany({ where: { id: createdAdminShopId } });
    }
    if (createdGovCustomerId) {
      await prisma.user.deleteMany({ where: { id: createdGovCustomerId } });
    }
    await app.close();
  });

  it('executes full flow: health -> register -> login -> shops -> products -> order -> merchant fulfillment', async () => {
    // 1. Health & DB check
    const healthRes = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.database).toBe('connected');

    // 2. Customer registration
    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register/customer')
      .send({
        email: testCustomerEmail,
        password: 'TestUser@123',
        fullName: 'E2E Test Customer',
      })
      .expect(201);

    expect(regRes.body.accessToken).toBeDefined();
    createdCustomerId = regRes.body.user.id;

    // 3. Customer login
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: testCustomerEmail,
        password: 'TestUser@123',
      })
      .expect(200);
    const customerToken = loginRes.body.accessToken as string;

    // 4. Browse cities and nearby shops
    const citiesRes = await request(app.getHttpServer())
      .get('/api/cities')
      .expect(200);
    expect(citiesRes.body.length).toBeGreaterThanOrEqual(5);

    const shopsRes = await request(app.getHttpServer())
      .get('/api/shops?cityId=bengaluru&lat=12.9716&lng=77.5946')
      .expect(200);
    expect(shopsRes.body.length).toBeGreaterThanOrEqual(3);
    expect(typeof shopsRes.body[0].distanceKm).toBe('number');

    // 5. View shop details and products
    await request(app.getHttpServer())
      .get('/api/shops/shop-hearth-crumb')
      .expect(200);

    const productsRes = await request(app.getHttpServer())
      .get('/api/shops/shop-hearth-crumb/products?inStockOnly=true')
      .expect(200);
    expect(productsRes.body.length).toBeGreaterThanOrEqual(2);

    // 6. Customer creates order with multiple products
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: 'shop-hearth-crumb',
        items: purchasedItems,
        pickupWindowLabel: 'Express Pickup (15–20 mins)',
        pickupOffsetMinutes: 20,
        notes: 'E2E test pickup',
      })
      .expect(201);

    createdOrderId = orderRes.body.id;
    expect(orderRes.body.status).toBe(OrderStatus.PENDING);
    expect(orderRes.body.pickupCode).toBe('••••••');
    expect(orderRes.body.totalMinor).toBe(22000 * 1 + 16500 * 2);

    let pickupCode = '123456';

    // 7. Security: Unauthenticated & Customer role blocked from merchant APIs
    await request(app.getHttpServer()).get('/api/shops/merchant/my').expect(401);
    await request(app.getHttpServer()).get('/api/orders/merchant').expect(401);
    await request(app.getHttpServer()).get('/api/orders/merchant/summary').expect(401);
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .send({ pickupCode })
      .expect(401);
    await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb/open')
      .send({ isOpen: false })
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/shops/merchant/my')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/shops')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cityId: 'bengaluru',
        name: 'Unauthorized Shop',
        neighborhood: 'Test',
        category: 'Bakery',
        address: '123 Test',
        latitude: 12.97,
        longitude: 77.59,
      })
      .expect(403);
    await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb/open')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ isOpen: false })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/shops/shop-hearth-crumb/products')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        name: 'Blocked Loaf',
        category: 'Loaves',
        priceMinor: 10000,
        stockCount: 5,
      })
      .expect(403);
    await request(app.getHttpServer())
      .patch('/api/products/prod-hc-1')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ priceMinor: 10000 })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/orders/merchant/summary')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ pickupCode })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: OrderStatus.CONFIRMED })
      .expect(403);

    // 8. Security: Cross-merchant isolation (roaster@quickpick.local vs baker's Hearth & Crumb)
    const otherMerchLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'roaster@quickpick.local',
        password: 'QuickPick@2026',
      })
      .expect(200);
    const otherMerchantToken = otherMerchLoginRes.body.accessToken as string;

    const otherShopsRes = await request(app.getHttpServer())
      .get('/api/shops/merchant/my')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .expect(200);
    expect(
      otherShopsRes.body.some((s: { id: string }) => s.id === 'shop-hearth-crumb'),
    ).toBe(false);

    const otherOrdersRes = await request(app.getHttpServer())
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .expect(200);
    expect(
      otherOrdersRes.body.some((o: { id: string }) => o.id === createdOrderId),
    ).toBe(false);

    await request(app.getHttpServer())
      .get('/api/orders/merchant?shopId=shop-hearth-crumb')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/orders/merchant/summary?shopId=shop-hearth-crumb')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/orders/${createdOrderId}`)
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ status: OrderStatus.CONFIRMED })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/shops/shop-hearth-crumb/products')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({
        name: 'Intruder Loaf',
        category: 'Loaves',
        priceMinor: 10000,
        stockCount: 5,
      })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/products/prod-hc-1')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ priceMinor: 10000 })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb/open')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ isOpen: false })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ pickupCode })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ pickupCode, shopId: 'shop-hearth-crumb' })
      .expect(403);

    // 9. Merchant login & view incoming order
    const merchLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'baker@quickpick.local',
        password: 'QuickPick@2026',
      })
      .expect(200);
    const merchantToken = merchLoginRes.body.accessToken as string;

    const merchOrdersRes = await request(app.getHttpServer())
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${merchantToken}`)
      .expect(200);
    const merchOrderRecord = merchOrdersRes.body.find(
      (o: { id: string; pickupCode?: string }) => o.id === createdOrderId,
    );
    expect(merchOrderRecord).toBeDefined();
    expect(merchOrderRecord.pickupCode).toBe('••••••');

    const summaryRes = await request(app.getHttpServer())
      .get('/api/orders/merchant/summary')
      .set('Authorization', `Bearer ${merchantToken}`)
      .expect(200);
    expect(summaryRes.body.totalOrders).toBeGreaterThanOrEqual(1);

    // 10. Merchant accepts order -> merchant still sees masked OTP -> cannot verify pickup before READY_FOR_PICKUP
    const confirmOrderRes = await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.CONFIRMED })
      .expect(200);
    expect(confirmOrderRes.body.pickupCode).toBe('••••••');

    const custConfirmedRes = await request(app.getHttpServer())
      .get(`/api/orders/${createdOrderId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(custConfirmedRes.body.pickupCode).toMatch(/^\d{6}$/);
    pickupCode = custConfirmedRes.body.pickupCode as string;

    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode, shopId: 'shop-hearth-crumb' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.PREPARING })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.READY_FOR_PICKUP })
      .expect(200);

    // Customer sees updated READY_FOR_PICKUP status with their plaintext 6-digit pickupCode
    const custReadyRes = await request(app.getHttpServer())
      .get(`/api/orders/${createdOrderId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(custReadyRes.body.status).toBe(OrderStatus.READY_FOR_PICKUP);
    expect(custReadyRes.body.pickupCode).toBe(pickupCode);

    // Cross-merchant pickup verify attempt still blocked when READY_FOR_PICKUP
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${otherMerchantToken}`)
      .send({ pickupCode })
      .expect(404);

    // Wrong pickup code rejected and leaves READY_FOR_PICKUP intact
    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.PICKED_UP, pickupCode: '000000' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode: '000000', shopId: 'shop-hearth-crumb' })
      .expect(404);

    // Valid pickup code via verify-pickup endpoint succeeds
    const pickedUpRes = await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode, shopId: 'shop-hearth-crumb' })
      .expect(201);

    expect(pickedUpRes.body.status).toBe(OrderStatus.PICKED_UP);
    expect(pickedUpRes.body.pickupCode).toBe(pickupCode);

    // Verify Admin observes completed order in platform orders list
    const adminVerifyLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const adminVerifyOrdersRes = await request(app.getHttpServer())
      .get('/api/admin/orders?status=PICKED_UP')
      .set('Authorization', `Bearer ${adminVerifyLoginRes.body.accessToken}`)
      .expect(200);
    expect(
      adminVerifyOrdersRes.body.items.some((o: { id: string }) => o.id === createdOrderId),
    ).toBe(true);

    // Verify Merchant rejecting an order restores reserved product stock
    const preProdRes = await request(app.getHttpServer())
      .get('/api/products/prod-hc-1')
      .expect(200);
    const stockBefore = preProdRes.body.stockCount as number;
    const secondOrdRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: 'shop-hearth-crumb',
        items: [{ productId: 'prod-hc-1', quantity: 1 }],
      })
      .expect(201);
    rejectedOrderId = secondOrdRes.body.id as string;
    await request(app.getHttpServer())
      .patch(`/api/orders/${rejectedOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        status: OrderStatus.REJECTED,
        rejectionReason: 'Closing early for inventory restocking.',
      })
      .expect(200);
    const postProdRes = await request(app.getHttpServer())
      .get('/api/products/prod-hc-1')
      .expect(200);
    expect(postProdRes.body.stockCount).toBe(stockBefore);

    // Repeated verification cannot complete the same order twice
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode, shopId: 'shop-hearth-crumb' })
      .expect(400);

    // Toggle shop closed and back open as merchant owner
    const closedRes = await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb/open')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ isOpen: false })
      .expect(200);
    expect(closedRes.body.isOpen).toBe(false);

    const reopenedRes = await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb/open')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ isOpen: true })
      .expect(200);
    expect(reopenedRes.body.isOpen).toBe(true);
  });

  it('enforces admin RBAC, prevents role escalation, approves/rejects/suspends shops, moderates products, and suspends users', async () => {
    // 1. Register temporary customer & ensure client cannot escalate role during registration
    await request(app.getHttpServer())
      .post('/api/auth/register/customer')
      .send({
        email: `escalate.${Date.now()}@quickpick.local`,
        password: 'TestUser@123',
        fullName: 'Role Escalation Attempt',
        role: 'ADMIN',
      })
      .expect(400);

    const custReg = await request(app.getHttpServer())
      .post('/api/auth/register/customer')
      .send({
        email: testGovCustomerEmail,
        password: 'TestUser@123',
        fullName: 'Governance Customer',
      })
      .expect(201);
    createdGovCustomerId = custReg.body.user.id as string;
    const customerToken = custReg.body.accessToken as string;

    const merchLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'roaster@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const merchantToken = merchLogin.body.accessToken as string;

    // 2. Unauthenticated access rejected (401) across admin endpoints
    await request(app.getHttpServer()).get('/api/admin/overview').expect(401);
    await request(app.getHttpServer()).get('/api/admin/analytics').expect(401);
    await request(app.getHttpServer()).get('/api/admin/shops').expect(401);
    await request(app.getHttpServer()).get('/api/admin/users').expect(401);
    await request(app.getHttpServer()).get('/api/admin/orders').expect(401);
    await request(app.getHttpServer()).get('/api/admin/products').expect(401);
    await request(app.getHttpServer())
      .patch('/api/admin/shops/shop-hearth-crumb/status')
      .send({ status: ShopStatus.SUSPENDED })
      .expect(401);

    // 3. Customer & Merchant denied (403) across ALL admin endpoints
    for (const token of [customerToken, merchantToken]) {
      await request(app.getHttpServer())
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/admin/analytics')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/admin/shops')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .patch('/api/admin/shops/shop-hearth-crumb/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: ShopStatus.SUSPENDED })
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/api/admin/users/${createdGovCustomerId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ isActive: false })
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/admin/orders')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/admin/products')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(app.getHttpServer())
        .patch('/api/admin/products/prod-hc-1/moderation')
        .set('Authorization', `Bearer ${token}`)
        .send({ moderationStatus: ProductModerationStatus.REJECTED })
        .expect(403);
    }

    // 4. Admin login & PostgreSQL overview / analytics
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken as string;
    const adminUserId = adminLogin.body.user.id as string;

    const overviewRes = await request(app.getHttpServer())
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(overviewRes.body.totalShops).toBeGreaterThanOrEqual(6);
    expect(overviewRes.body.paymentModel).toBe('PAY_AT_PICKUP');

    const analyticsRes = await request(app.getHttpServer())
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Array.isArray(analyticsRes.body.ordersOverTime)).toBe(true);
    expect(analyticsRes.body.totalsNote).toContain('Pay-at-Pickup');

    // 5. Merchant creates a PENDING_APPROVAL shop + product -> blocked from orders until Admin approves
    const shopRes = await request(app.getHttpServer())
      .post('/api/shops')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        cityId: 'bengaluru',
        name: `E2E Pending Roastery ${Date.now()}`,
        neighborhood: 'Koramangala',
        category: 'Coffee',
        address: '99 80ft Rd, Koramangala, Bengaluru',
        latitude: 12.934,
        longitude: 77.621,
      })
      .expect(201);
    createdAdminShopId = shopRes.body.id as string;

    const prodRes = await request(app.getHttpServer())
      .post(`/api/shops/${createdAdminShopId}/products`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: 'E2E Governance Espresso',
        category: 'Coffee',
        priceMinor: 18000,
        stockCount: 10,
      })
      .expect(201);
    createdAdminProductId = prodRes.body.id as string;

    // Customer cannot order from PENDING_APPROVAL shop
    await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: createdAdminShopId,
        items: [{ productId: createdAdminProductId, quantity: 1 }],
      })
      .expect(400);

    // Admin rejects shop -> customer still blocked & hidden from /shops
    await request(app.getHttpServer())
      .patch(`/api/admin/shops/${createdAdminShopId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ShopStatus.REJECTED })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/shops/${createdAdminShopId}`)
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: createdAdminShopId,
        items: [{ productId: createdAdminProductId, quantity: 1 }],
      })
      .expect(400);

    // Admin approves shop -> visible to customer -> Admin suspends shop -> hidden & blocked again
    await request(app.getHttpServer())
      .patch(`/api/admin/shops/${createdAdminShopId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ShopStatus.APPROVED })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/shops/${createdAdminShopId}`)
      .expect(200);

    // Admin rejects product -> hidden from /api/products/:id and blocked from ordering
    await request(app.getHttpServer())
      .patch(`/api/admin/products/${createdAdminProductId}/moderation`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ moderationStatus: ProductModerationStatus.REJECTED })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/products/${createdAdminProductId}`)
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: createdAdminShopId,
        items: [{ productId: createdAdminProductId, quantity: 1 }],
      })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/admin/shops/${createdAdminShopId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ShopStatus.SUSPENDED })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/shops/${createdAdminShopId}`)
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: createdAdminShopId,
        items: [{ productId: createdAdminProductId, quantity: 1 }],
      })
      .expect(400);

    // 6. Admin self-suspension blocked; customer suspension revokes login & active JWT
    await request(app.getHttpServer())
      .patch(`/api/admin/users/${adminUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/admin/users/${createdGovCustomerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: testGovCustomerEmail, password: 'TestUser@123' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/admin/users/${createdGovCustomerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true })
      .expect(200);
  });

  it('executes smart-search with deterministic fallback, real PostgreSQL matching, and excludes suspended shops / rejected products', async () => {
    // 1. Natural query matching real catalog (Country Sourdough Boule) with quantity extraction
    const sourdoughRes = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({ query: 'I want 2 sourdough loaf', cityId: 'bengaluru' })
      .expect(200);

    expect(sourdoughRes.body.intent.quantity).toBe(2);
    expect(sourdoughRes.body.intent.productQuery).toContain('sourdough');
    expect(sourdoughRes.body.products.length).toBeGreaterThanOrEqual(1);
    const sourdoughMatch = sourdoughRes.body.products.find(
      (p: { product: { id: string } }) => p.product.id === 'prod-hc-1',
    );
    expect(sourdoughMatch).toBeDefined();
    expect(sourdoughMatch.product.priceMinor).toBe(22000);
    // API key/secret must never appear in response payload
    expect(JSON.stringify(sourdoughRes.body)).not.toContain('GEMINI_API_KEY');
    expect(JSON.stringify(sourdoughRes.body)).not.toContain('AIza');

    // 2. Excludes disabled product (prod-hc-4) and suspended shop / rejected product created above
    expect(
      sourdoughRes.body.products.some(
        (p: { product: { id: string } }) =>
          p.product.id === 'prod-hc-4' || p.product.id === createdAdminProductId,
      ),
    ).toBe(false);

    if (createdAdminShopId) {
      expect(
        sourdoughRes.body.shops.some(
          (s: { shop: { id: string } }) => s.shop.id === createdAdminShopId,
        ),
      ).toBe(false);
    }

    // 3. Explicit quantity + unit + pickup preference
    const sweetsRes = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({ query: 'I want 2 kg sweets for tomorrow' })
      .expect(200);
    expect(sweetsRes.body.intent.quantity).toBe(2);
    expect(sweetsRes.body.intent.unit).toBe('kg');
    expect(sweetsRes.body.intent.pickupPreference).toBe('Tomorrow');

    // 4. Unlisted city never fabricates results
    const unlistedRes = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({ query: 'Find a bakery in Kochi', cityId: 'bengaluru' })
      .expect(200);
    expect(unlistedRes.body.shops).toEqual([]);
    expect(unlistedRes.body.intent.needsClarification).toBe(true);
    expect(unlistedRes.body.intent.clarificationPrompt).toContain('Kochi');

    // 5. Ambiguous query requests clarification
    const ambiguousRes = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({ query: 'hello' })
      .expect(200);
    expect(ambiguousRes.body.intent.needsClarification).toBe(true);
    expect(ambiguousRes.body.shops).toEqual([]);

    // 6. Configurable nearby radius excludes Hearth & Crumb (~5.07 km from Bengaluru center) at 3 km, includes at 10 km
    const r3Res = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({
        query: 'Find sourdough within 3 km',
        cityId: 'bengaluru',
        lat: 12.9716,
        lng: 77.5946,
      })
      .expect(200);
    expect(r3Res.body.intent.radiusKm).toBe(3);
    expect(
      r3Res.body.shops.some((s: { shop: { id: string } }) => s.shop.id === 'shop-hearth-crumb'),
    ).toBe(false);

    const r10Res = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({
        query: 'Find sourdough within 10 km',
        cityId: 'bengaluru',
        lat: 12.9716,
        lng: 77.5946,
      })
      .expect(200);
    expect(r10Res.body.intent.radiusKm).toBe(10);
    expect(
      r10Res.body.shops.some((s: { shop: { id: string } }) => s.shop.id === 'shop-hearth-crumb'),
    ).toBe(true);

    // 7. Same-shop multi-product query succeeds when one shop carries both, never returns partial matches when absent
    const sameShopFound = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({
        query: 'I need sourdough and babka from the same shop',
        cityId: 'bengaluru',
      })
      .expect(200);
    expect(sameShopFound.body.intent.requestedItems).toEqual(['sourdough', 'babka']);
    expect(sameShopFound.body.shops.length).toBeGreaterThanOrEqual(1);
    expect(sameShopFound.body.shops[0].shop.id).toBe('shop-hearth-crumb');

    const sameShopMissed = await request(app.getHttpServer())
      .post('/api/ai/smart-search')
      .send({
        query: 'I need sourdough and paracetamol from the same shop',
        cityId: 'bengaluru',
      })
      .expect(200);
    expect(sameShopMissed.body.shops).toEqual([]);
    expect(sameShopMissed.body.intent.needsClarification).toBe(true);
  });

  it('supports customer order cancellation with stock restoration and merchant shop profile editing', async () => {
    const custLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'customer@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const custToken = custLogin.body.accessToken as string;

    const merchLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'baker@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const merchToken = merchLogin.body.accessToken as string;

    const otherMerchLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'roaster@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const otherMerchToken = otherMerchLogin.body.accessToken as string;

    // Measure stock before placing order
    const beforeProd = await request(app.getHttpServer()).get('/api/products/prod-hc-1').expect(200);
    const initialStock = beforeProd.body.stockCount as number;

    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        shopId: 'shop-hearth-crumb',
        items: [{ productId: 'prod-hc-1', quantity: 1 }],
        pickupWindowLabel: 'In 20 mins',
        pickupOffsetMinutes: 20,
      })
      .expect(201);
    const cancelOrderId = orderRes.body.id as string;

    try {
      // Non-owner merchant cannot cancel customer order
      await request(app.getHttpServer())
        .patch(`/api/orders/${cancelOrderId}/cancel`)
        .set('Authorization', `Bearer ${merchToken}`)
        .expect(403);

      // Customer owner cancels PENDING order -> restores stock
      const cancelRes = await request(app.getHttpServer())
        .patch(`/api/orders/${cancelOrderId}/cancel`)
        .set('Authorization', `Bearer ${custToken}`)
        .expect(200);
      expect(cancelRes.body.status).toBe(OrderStatus.CANCELLED);

      const afterCancelProd = await request(app.getHttpServer())
        .get('/api/products/prod-hc-1')
        .expect(200);
      expect(afterCancelProd.body.stockCount).toBe(initialStock);

      // Duplicate cancellation rejected
      await request(app.getHttpServer())
        .patch(`/api/orders/${cancelOrderId}/cancel`)
        .set('Authorization', `Bearer ${custToken}`)
        .expect(400);
    } finally {
      await prisma.orderItem.deleteMany({ where: { orderId: cancelOrderId } });
      await prisma.order.deleteMany({ where: { id: cancelOrderId } });
    }

    // Merchant shop profile edit: non-owner denied, owner succeeds and restores original tagline
    const origShop = await request(app.getHttpServer())
      .get('/api/shops/shop-hearth-crumb')
      .expect(200);
    const origTagline = origShop.body.tagline as string;

    await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb')
      .set('Authorization', `Bearer ${otherMerchToken}`)
      .send({ tagline: 'Unauthorized edit' })
      .expect(403);

    const updatedShop = await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb')
      .set('Authorization', `Bearer ${merchToken}`)
      .send({ tagline: 'Slow-fermented organic loaves & pastries' })
      .expect(200);
    expect(updatedShop.body.tagline).toBe('Slow-fermented organic loaves & pastries');

    await request(app.getHttpServer())
      .patch('/api/shops/shop-hearth-crumb')
      .set('Authorization', `Bearer ${merchToken}`)
      .send({ tagline: origTagline })
      .expect(200);
  });
});
