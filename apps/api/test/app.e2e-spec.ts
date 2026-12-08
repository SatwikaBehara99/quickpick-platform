import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrderStatus } from '@quickpick/shared-types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

describe('Quick Pick API Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testCustomerEmail = `e2e.customer.${Date.now()}@quickpick.local`;
  let createdCustomerId: string | null = null;
  let createdOrderId: string | null = null;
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
    expect(orderRes.body.pickupCode).toMatch(/^\d{6}$/);
    expect(orderRes.body.totalMinor).toBe(22000 * 1 + 16500 * 2);

    const pickupCode = orderRes.body.pickupCode as string;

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

    // Cannot verify pickup code before READY_FOR_PICKUP
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode, shopId: 'shop-hearth-crumb' })
      .expect(400);

    const merchOrdersRes = await request(app.getHttpServer())
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${merchantToken}`)
      .expect(200);
    expect(
      merchOrdersRes.body.some((o: { id: string }) => o.id === createdOrderId),
    ).toBe(true);

    const summaryRes = await request(app.getHttpServer())
      .get('/api/orders/merchant/summary')
      .set('Authorization', `Bearer ${merchantToken}`)
      .expect(200);
    expect(summaryRes.body.totalOrders).toBeGreaterThanOrEqual(1);

    // 10. Merchant advances order status through pickup completion
    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.CONFIRMED })
      .expect(200);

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
});
