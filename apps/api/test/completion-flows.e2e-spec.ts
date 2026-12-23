import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  OrderItemApprovalStatus,
  OrderItemKind,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
  ScheduleNegotiationStatus,
  SupportTicketStatus,
} from '@quickpick/shared-types';
import {
  expandSearchAliases,
  findCatalogProductCandidates,
  matchCatalogProduct,
  parseShoppingListInput,
  validateScheduleTimeAgainstShop,
} from '@quickpick/validation';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

describe('Quick Pick Final Completion Flows (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdOrderIds: string[] = [];
  const createdTicketIds: string[] = [];
  let createdOtpCustomerId: string | null = null;
  let createdTestMerchantId: string | null = null;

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
    for (const ticketId of createdTicketIds) {
      await prisma.supportTicket.deleteMany({ where: { id: ticketId } });
    }
    for (const orderId of createdOrderIds) {
      await prisma.notification.deleteMany({ where: { orderId } });
      await prisma.orderItem.deleteMany({ where: { orderId } });
      await prisma.order.deleteMany({ where: { id: orderId } });
    }
    await prisma.product.updateMany({
      where: { id: 'prod-gs-1' },
      data: { stockCount: 30 },
    });
    if (createdOtpCustomerId) {
      await prisma.user.deleteMany({ where: { id: createdOtpCustomerId } });
    }
    if (createdTestMerchantId) {
      await prisma.notification.deleteMany({ where: { userId: createdTestMerchantId } });
      await prisma.shop.deleteMany({ where: { ownerId: createdTestMerchantId } });
      await prisma.user.deleteMany({ where: { id: createdTestMerchantId } });
    }
    await app.close();
  });

  it('parses natural-language shopping lists, matches live aliases, and enforces schedule validation', () => {
    const parsed = parseShoppingListInput(
      '4 Mirchi Bajjis\n1 Mixture Packet\n3 White Notebooks, 200 Pages\nHalf-Kilogram Eggs\n4 Onion Dosa - Sri Kanaka Mahalakshmi Tiffins',
    );
    expect(parsed).toHaveLength(5);
    expect(parsed[0]).toMatchObject({ quantity: 4, normalizedName: 'Mirchi Bajjis' });
    expect(parsed[1]).toMatchObject({ quantity: 1, unit: 'packet', normalizedName: 'Mixture Packet' });
    expect(parsed[2]).toMatchObject({
      quantity: 3,
      normalizedName: 'White Notebooks',
      attributes: '200 Pages',
    });
    expect(parsed[3]).toMatchObject({ quantity: 0.5, unit: 'kg', orderQuantity: 1, normalizedName: 'Eggs' });
    expect(parsed[4]).toMatchObject({
      quantity: 4,
      normalizedName: 'Onion Dosa',
      shopHint: 'Sri Kanaka Mahalakshmi Tiffins',
    });

    expect(expandSearchAliases('mirchi bajji')).toEqual(
      expect.arrayContaining(['mirchi', 'mirapakaya', 'bajji']),
    );

    const pastResult = validateScheduleTimeAgainstShop(
      new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    );
    expect(pastResult.valid).toBe(false);

    // Intelligent matching + exact customer preservation + broad varieties (no fixed bundles)
    const smartCatalog = [
      {
        id: 'prod-bundle',
        name: 'Hot Mirchi Bajji (4 pcs)',
        category: 'Hot Snacks',
        unitLabel: 'Plate of 4 pcs',
        description: 'Four coastal bajjis',
        priceMinor: 4500,
        isAvailable: true,
        stockCount: 30,
      },
      {
        id: 'prod-unit-bajji',
        name: 'Hot Mirchi Bajji',
        category: 'Hot Snacks',
        unitLabel: 'piece',
        description: 'Single crisp chilli bajji',
        priceMinor: 2000,
        isAvailable: true,
        stockCount: 40,
      },
      {
        id: 'prod-ravva-dosa',
        name: 'Ravva Dosa',
        category: 'Dosas',
        unitLabel: '1 dosa',
        description: 'Crisp semolina crepe',
        priceMinor: 5500,
        isAvailable: true,
        stockCount: 25,
      },
      {
        id: 'prod-onion-dosai',
        name: 'Onion Dosai',
        category: 'Dosas',
        unitLabel: '1 dosa',
        description: 'Crisp onion dosa',
        priceMinor: 6000,
        isAvailable: true,
        stockCount: 30,
      },
      {
        id: 'prod-ice-choc',
        name: 'Chocolate Ice Cream',
        category: 'Ice Cream',
        unitLabel: '1 scoop',
        description: 'Belgian dark chocolate scoop',
        priceMinor: 6000,
        isAvailable: true,
        stockCount: 20,
      },
      {
        id: 'prod-ice-van',
        name: 'Vanilla Ice Cream',
        category: 'Ice Cream',
        unitLabel: '1 scoop',
        description: 'Classic vanilla bean scoop',
        priceMinor: 5000,
        isAvailable: true,
        stockCount: 20,
      },
      {
        id: 'prod-ice-straw',
        name: 'Strawberry Ice Cream',
        category: 'Ice Cream',
        unitLabel: '1 scoop',
        description: 'Fresh berry scoop',
        priceMinor: 5500,
        isAvailable: true,
        stockCount: 20,
      },
      {
        id: 'prod-water-ok',
        name: 'Packaged Drinking Water Bottle',
        category: 'Beverages',
        unitLabel: 'bottle',
        description: 'Chilled 1 L drinking water',
        priceMinor: 2000,
        isAvailable: true,
        stockCount: 50,
      },
      {
        id: 'prod-bandage',
        name: 'Waterproof Adhesive Bandage',
        category: 'First Aid',
        unitLabel: 'box',
        description: 'Sterile adhesive strips',
        priceMinor: 8500,
        isAvailable: true,
        stockCount: 15,
      },
    ];

    // 4 Mirchi Bajji -> matches single-unit Hot Mirchi Bajji (never 4-pcs bundle)
    const mirchiMatch = matchCatalogProduct(
      { normalizedName: 'Mirchi Bajji', rawText: '4 Mirchi Bajji', attributes: null },
      'shop-1',
      smartCatalog,
    );
    expect(mirchiMatch?.id).toBe('prod-unit-bajji');

    // 2 Mirapakaya Bajji -> Indian alias matches Hot Mirchi Bajji
    const mirapakayaMatch = matchCatalogProduct(
      { normalizedName: 'Mirapakaya Bajji', rawText: '2 Mirapakaya Bajji', attributes: null },
      'shop-1',
      smartCatalog,
    );
    expect(mirapakayaMatch?.id).toBe('prod-unit-bajji');

    // Rava Dosa <-> Ravva Dosa and Onion Dosa <-> Onion Dosai
    expect(
      matchCatalogProduct(
        { normalizedName: 'Rava Dosa', rawText: '2 Rava Dosa', attributes: null },
        'shop-1',
        smartCatalog,
      )?.id,
    ).toBe('prod-ravva-dosa');
    expect(
      matchCatalogProduct(
        { normalizedName: 'Onion Dosa', rawText: '3 Onion Dosa', attributes: null },
        'shop-1',
        smartCatalog,
      )?.id,
    ).toBe('prod-onion-dosai');

    // Generic "2 Bajji" must NOT auto-select bundle or multi-word specialty item
    expect(
      matchCatalogProduct(
        { normalizedName: 'Bajji', rawText: '2 Bajji', attributes: null },
        'shop-1',
        smartCatalog,
      ),
    ).toBeNull();
    expect(
      findCatalogProductCandidates(
        { normalizedName: 'Bajji', rawText: '2 Bajji', attributes: null },
        smartCatalog,
      ).some((p) => p.id === 'prod-bundle'),
    ).toBe(false);

    // Broad "Ice Cream" returns all 3 varieties and never arbitrarily picks one
    expect(
      findCatalogProductCandidates(
        { normalizedName: 'Ice Cream', rawText: 'Ice Cream', attributes: null },
        smartCatalog,
      ).map((p) => p.id),
    ).toEqual(expect.arrayContaining(['prod-ice-choc', 'prod-ice-van', 'prod-ice-straw']));
    expect(
      matchCatalogProduct(
        { normalizedName: 'Ice Cream', rawText: 'Ice Cream', attributes: null },
        'shop-1',
        smartCatalog,
      ),
    ).toBeNull();

    // Irrelevant "Waterproof Adhesive Bandage" is excluded for "2 Water Bottles"
    const waterMatches = findCatalogProductCandidates(
      { normalizedName: 'Water Bottles', rawText: '2 Water Bottles', attributes: null },
      smartCatalog,
    );
    expect(waterMatches.map((p) => p.id)).toEqual(['prod-water-ok']);
  });

  it('executes full shopping list -> custom item -> schedule negotiation -> UPI demo -> OTP verify -> CRM oversight flow', async () => {
    // 1. Live suggestions match local Indian alias "mirchi" & shop-combined "4 Pesarattu - Sri Kanaka Mahalakshmi Tiffins"
    const sugRes = await request(app.getHttpServer())
      .get('/api/products/suggestions?q=mirchi&cityId=bengaluru')
      .expect(200);
    expect(sugRes.body.some((s: { shopId: string }) => s.shopId === 'shop-ganesh-sweets')).toBe(
      true,
    );

    const vzmSugRes = await request(app.getHttpServer())
      .get(
        `/api/products/suggestions?q=${encodeURIComponent('4 Pesarattu - Sri Kanaka Mahalakshmi Tiffins')}&cityId=vizianagaram`,
      )
      .expect(200);
    expect(
      vzmSugRes.body.some(
        (s: { shopId: string }) => s.shopId === 'shop-vzm-kanaka-tiffins',
      ),
    ).toBe(true);

    // 2. Demo OTP customer sign-in (phone identifier) & merchant block
    await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .send({ identifier: 'baker@quickpick.local' })
      .expect(403);

    const otpReqRes = await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .send({ identifier: '+919876543210' })
      .expect(200);
    expect(otpReqRes.body.mode).toBe('DEMO_LOCAL');
    expect(otpReqRes.body.demoOtp).toMatch(/^\d{6}$/);

    // Reject wrong OTP code cleanly
    await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ identifier: '+919876543210', otp: '000000' })
      .expect(401);

    const otpVerifyRes = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ identifier: '+919876543210', otp: otpReqRes.body.demoOtp })
      .expect(200);
    const customerToken = otpVerifyRes.body.accessToken as string;
    expect(otpVerifyRes.body.user.email).toBe('customer@quickpick.local');

    // Merchant & Admin tokens
    const merchantLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'baker@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const merchantToken = merchantLogin.body.accessToken as string;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken as string;

    // Pick a valid 12:30 PM IST (07:00 UTC) timestamp inside shop open hours
    const futureValid = new Date(Date.now() + 24 * 60 * 60 * 1000);
    futureValid.setUTCHours(7, 0, 0, 0);

    // 3. Reject past requestedTime
    await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: 'shop-ganesh-sweets',
        items: [{ productId: 'prod-gs-1', quantity: 1, customText: '1 Mirapakaya Bajji Request' }],
        scheduleMode: ScheduleMode.READY_BY,
        requestedTime: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      })
      .expect(400);

    // 4. Create mixed Catalog + Custom free-text order with READY_BY + UPI_DEMO
    const createRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shopId: 'shop-ganesh-sweets',
        items: [{ productId: 'prod-gs-1', quantity: 1, customText: '1 Mirapakaya Bajji Request' }],
        customItems: [
          { customText: '1 Open Notebook Packet', quantity: 1, requestedQuantityText: '1 packet' },
        ],
        scheduleMode: ScheduleMode.READY_BY,
        requestedTime: futureValid.toISOString(),
        pickupWindowLabel: 'Ready By 12:30 PM',
        paymentMethod: PaymentMethod.UPI_DEMO,
        notes: 'Keep spicy chutney separate',
      })
      .expect(201);

    const orderId = createRes.body.id as string;
    createdOrderIds.push(orderId);

    // Pickup OTP is masked until merchant accepts
    expect(createRes.body.pickupCode).toBe('••••••');
    expect(createRes.body.status).toBe(OrderStatus.PENDING);
    expect(createRes.body.scheduleMode).toBe(ScheduleMode.READY_BY);
    expect(createRes.body.paymentMethod).toBe(PaymentMethod.UPI_DEMO);
    expect(createRes.body.paymentStatus).toBe(PaymentStatus.DEMO_PENDING);
    expect(createRes.body.totalMinor).toBe(8000);
    const customItem = createRes.body.items.find(
      (i: { itemKind: OrderItemKind }) => i.itemKind === OrderItemKind.CUSTOM_TEXT,
    );
    expect(customItem.approvalStatus).toBe(OrderItemApprovalStatus.PENDING_MERCHANT);

    // 5. Simulate UPI Demo payment independently of OrderStatus
    const payRes = await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/demo-payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'APPROVE' })
      .expect(201);
    expect(payRes.body.paymentStatus).toBe(PaymentStatus.DEMO_PAID);
    expect(payRes.body.status).toBe(OrderStatus.PENDING);

    // 6. Verify old multi-step proposal endpoints are retired (404)
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/merchant-review`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ scheduleDecision: 'ACCEPT' })
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/respond-changes`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ acceptAlternativeTime: true })
      .expect(404);

    // 7. Rejecting without a reason fails validation/business rule (400)
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.REJECTED, rejectionReason: '  ' })
      .expect(400);

    // 8. Merchant directly accepts in one step -> sees customer phone & masked OTP while customer sees plaintext OTP
    const confirmRes = await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.CONFIRMED })
      .expect(200);
    expect(confirmRes.body.pickupCode).toBe('••••••');
    expect(confirmRes.body.customerPhone).toBe('+919876543210');

    // Customer sees "Your order has been accepted" notification & visible pickup OTP
    const notifRes = await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(
      notifRes.body.items.some(
        (n: { orderId: string; title: string }) =>
          n.orderId === orderId && n.title === 'Your order has been accepted.',
      ),
    ).toBe(true);

    const custConfirmedRes = await request(app.getHttpServer())
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const confirmedPickupCode = custConfirmedRes.body.pickupCode as string;
    expect(confirmedPickupCode).toMatch(/^\d{6}$/);

    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.PREPARING })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ status: OrderStatus.READY_FOR_PICKUP })
      .expect(200);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode: confirmedPickupCode, shopId: 'shop-ganesh-sweets' })
      .expect(201);
    expect(verifyRes.body.status).toBe(OrderStatus.PICKED_UP);

    // Duplicate OTP attempt rejected cleanly
    await request(app.getHttpServer())
      .post('/api/orders/merchant/verify-pickup')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({ pickupCode: confirmedPickupCode, shopId: 'shop-ganesh-sweets' })
      .expect(400);

    // 10. Customer creates support ticket -> Admin inspects payments, activity logs, & resolves ticket
    const ticketRes = await request(app.getHttpServer())
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId,
        subject: 'Invoice confirmation check',
        message: 'Checking demo UPI receipt entry in Admin CRM.',
      })
      .expect(201);
    createdTicketIds.push(ticketRes.body.id);

    // Customer cannot access Admin CRM
    await request(app.getHttpServer())
      .get('/api/admin/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    const adminPayments = await request(app.getHttpServer())
      .get('/api/admin/payments?paymentMethod=UPI_DEMO')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      adminPayments.body.items.some(
        (p: { orderId: string; isSimulated: boolean; paymentStatus: PaymentStatus }) =>
          p.orderId === orderId &&
          p.isSimulated === true &&
          p.paymentStatus === PaymentStatus.DEMO_PAID,
      ),
    ).toBe(true);

    const adminActivity = await request(app.getHttpServer())
      .get('/api/admin/activity')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminActivity.body.items.length).toBeGreaterThan(0);

    const resolveTicketRes = await request(app.getHttpServer())
      .patch(`/api/admin/support-tickets/${ticketRes.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: SupportTicketStatus.RESOLVED, adminNotes: 'Verified receipt ok.' })
      .expect(200);
    expect(resolveTicketRes.body.status).toBe(SupportTicketStatus.RESOLVED);
  });

  it('enforces Vizianagaram default catalog, full merchant onboarding approval, and notification isolation', async () => {
    const vzmShopsRes = await request(app.getHttpServer())
      .get('/api/shops?cityId=vizianagaram')
      .expect(200);
    expect(vzmShopsRes.body.length).toBeGreaterThanOrEqual(10);

    const unique = Date.now();
    const merchEmail = `vzm.onboard.${unique}@vizianagaram.quickpick.local`;
    const merchPhone = `+9194409${String(unique).slice(-5)}`;

    // Reject arbitrary role escalation attempt
    await request(app.getHttpServer())
      .post('/api/auth/register/merchant')
      .send({
        email: merchEmail,
        phone: merchPhone,
        password: 'StrongDevPassword!9',
        fullName: 'Test VZM Owner',
        shopName: 'Test Onboarding Store',
        shopCategory: 'Grocery',
        shopAddress: '10 Main Road, Vizianagaram',
        cityId: 'vizianagaram',
        role: 'ADMIN',
      })
      .expect(400);

    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register/merchant')
      .send({
        email: merchEmail,
        phone: merchPhone,
        password: 'StrongDevPassword!9',
        fullName: 'Test VZM Owner',
        shopName: `Test Onboarding Store ${unique}`,
        shopCategory: 'Grocery',
        shopAddress: '10 Main Road, Vizianagaram',
        cityId: 'vizianagaram',
      })
      .expect(201);
    createdTestMerchantId = regRes.body.user.id;
    const merchToken = regRes.body.accessToken as string;
    expect(regRes.body.user.role).toBe('MERCHANT');

    // Duplicate email & phone blocked cleanly
    await request(app.getHttpServer())
      .post('/api/auth/register/merchant')
      .send({
        email: merchEmail,
        phone: '+919440900001',
        password: 'StrongDevPassword!9',
        fullName: 'Dup Owner',
        shopName: 'Dup Store',
        shopCategory: 'Grocery',
        shopAddress: '11 Main Road, Vizianagaram',
        cityId: 'vizianagaram',
      })
      .expect(409);

    const merchShops = await request(app.getHttpServer())
      .get('/api/shops/merchant/my')
      .set('Authorization', `Bearer ${merchToken}`)
      .expect(200);
    expect(merchShops.body).toHaveLength(1);
    const pendingShopId = merchShops.body[0].id as string;
    expect(merchShops.body[0].status).toBe('PENDING_APPROVAL');

    // Pending shop cannot toggle open, manage products, create extra shops, or read orders before Admin approval
    await request(app.getHttpServer())
      .patch(`/api/shops/${pendingShopId}/open`)
      .set('Authorization', `Bearer ${merchToken}`)
      .send({ isOpen: true })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/orders/merchant/summary')
      .set('Authorization', `Bearer ${merchToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${merchToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/shops/${pendingShopId}/products`)
      .set('Authorization', `Bearer ${merchToken}`)
      .send({
        name: 'Pending Block Test Item',
        category: 'Grocery',
        priceMinor: 5000,
        stockCount: 5,
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/shops')
      .set('Authorization', `Bearer ${merchToken}`)
      .send({
        cityId: 'vizianagaram',
        name: `Second Store ${unique}`,
        neighborhood: 'Fort Junction',
        category: 'Grocery',
        address: '12 Main Road, Vizianagaram',
        latitude: 18.1067,
        longitude: 83.3956,
      })
      .expect(403);

    // Admin approves -> Merchant receives notification & operational APIs unlock cleanly
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const adminToken = adminLogin.body.accessToken as string;

    await request(app.getHttpServer())
      .patch(`/api/admin/shops/${pendingShopId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/orders/merchant/summary')
      .set('Authorization', `Bearer ${merchToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/shops/${pendingShopId}/open`)
      .set('Authorization', `Bearer ${merchToken}`)
      .send({ isOpen: true })
      .expect(200);

    const merchNotifs = await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${merchToken}`)
      .expect(200);
    expect(merchNotifs.body.items.length).toBeGreaterThan(0);

    const custLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'customer@quickpick.local', password: 'QuickPick@2026' })
      .expect(200);
    const custToken = custLogin.body.accessToken as string;

    // Customer can update full profile (including addressLine, city, state, pincode) via PATCH /api/auth/me
    const patchMeRes = await request(app.getHttpServer())
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        fullName: 'Aarav Demo Customer',
        phone: '+919876543210',
        addressLine: '14-22 MG Road',
        city: 'Vizianagaram',
        state: 'Andhra Pradesh',
        pincode: '535002',
      })
      .expect(200);
    expect(patchMeRes.body.phone).toBe('+919876543210');
    expect(patchMeRes.body.city).toBe('Vizianagaram');
    expect(patchMeRes.body.pincode).toBe('535002');

    // Customer cannot read/mark Merchant's notification
    await request(app.getHttpServer())
      .patch(`/api/notifications/${merchNotifs.body.items[0].id}/read`)
      .set('Authorization', `Bearer ${custToken}`)
      .expect(403);
  });
});
