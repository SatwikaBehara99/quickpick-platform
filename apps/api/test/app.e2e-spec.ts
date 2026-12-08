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

    // 7. Merchant login & view incoming order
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
    expect(
      merchOrdersRes.body.some((o: { id: string }) => o.id === createdOrderId),
    ).toBe(true);

    // 8. Merchant advances order status through pickup completion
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

    // Wrong pickup code rejected
    await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.PICKED_UP, pickupCode: '000000' })
      .expect(400);

    // Valid pickup code succeeds
    const pickedUpRes = await request(app.getHttpServer())
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.PICKED_UP, pickupCode })
      .expect(200);

    expect(pickedUpRes.body.status).toBe(OrderStatus.PICKED_UP);
  });
});
