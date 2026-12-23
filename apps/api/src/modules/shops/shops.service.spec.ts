import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ShopStatus } from '@quickpick/shared-types';
import { calculateHaversineDistanceKm } from '../../common/utils/geo.util';
import { ShopsService } from './shops.service';

describe('ShopsService', () => {
  const mockPrisma = {
    city: { findUnique: jest.fn() },
    shop: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
  };

  let shopsService: ShopsService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.shop.count.mockResolvedValue(1);
    mockPrisma.shop.findFirst.mockResolvedValue(null);
    shopsService = new ShopsService(mockPrisma as never);
  });

  it('calculates reasonable Haversine distance in km', () => {
    const distance = calculateHaversineDistanceKm(12.9716, 77.5946, 12.9784, 77.6408);
    expect(distance).toBeGreaterThan(4);
    expect(distance).toBeLessThan(6);
  });

  it('filters shops by radiusKm when coordinates are supplied', async () => {
    mockPrisma.shop.findMany.mockResolvedValue([
      {
        id: 'near-shop',
        ownerId: 'm1',
        cityId: 'bengaluru',
        name: 'Near Shop',
        neighborhood: 'MG Road',
        category: 'Coffee',
        tagline: '',
        description: null,
        address: '1 MG Rd',
        latitude: 12.975,
        longitude: 77.6,
        status: ShopStatus.APPROVED,
        isOpen: true,
        rating: 4.9,
        reviewCount: 10,
        prepMinutesMin: 10,
        prepMinutesMax: 15,
        openHours: '8-8',
        pickupInstructions: 'Counter',
        accentGradient: '',
        createdAt: new Date('2026-12-08T10:00:00Z'),
        city: { latitude: 12.9716, longitude: 77.5946 },
        products: [],
      },
      {
        id: 'far-shop',
        ownerId: 'm1',
        cityId: 'mumbai',
        name: 'Far Shop',
        neighborhood: 'Bandra',
        category: 'Coffee',
        tagline: '',
        description: null,
        address: 'Bandra',
        latitude: 19.076,
        longitude: 72.8777,
        status: ShopStatus.APPROVED,
        isOpen: true,
        rating: 4.5,
        reviewCount: 5,
        prepMinutesMin: 10,
        prepMinutesMax: 15,
        openHours: '8-8',
        pickupInstructions: 'Counter',
        accentGradient: '',
        createdAt: new Date('2026-12-08T10:00:00Z'),
        city: { latitude: 19.076, longitude: 72.8777 },
        products: [],
      },
    ]);

    const result = await shopsService.listShops({
      lat: 12.9716,
      lng: 77.5946,
      radiusKm: 10,
    });

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('near-shop');
  });

  it('blocks non-owner merchant from toggling shop open status', async () => {
    mockPrisma.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      ownerId: 'owner-1',
    });

    await expect(
      shopsService.updateShopOpenStatus('shop-1', 'other-merchant', false),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces ownership and prep window bounds on updateShopProfile', async () => {
    mockPrisma.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      ownerId: 'owner-1',
      prepMinutesMin: 10,
      prepMinutesMax: 20,
    });

    await expect(
      shopsService.updateShopProfile('shop-1', 'other-merchant', { name: 'Hack' }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      shopsService.updateShopProfile('shop-1', 'owner-1', {
        prepMinutesMin: 30,
        prepMinutesMax: 15,
      }),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.shop.update.mockResolvedValue({
      id: 'shop-1',
      ownerId: 'owner-1',
      cityId: 'bengaluru',
      name: 'Updated Name',
      neighborhood: 'MG Road',
      category: 'Bakery',
      tagline: 'Fresh daily',
      description: null,
      address: '2 MG Road',
      latitude: 12.975,
      longitude: 77.6,
      status: ShopStatus.APPROVED,
      isOpen: true,
      rating: 4.9,
      reviewCount: 10,
      prepMinutesMin: 10,
      prepMinutesMax: 20,
      openHours: '8-9',
      pickupInstructions: 'Counter 1',
      accentGradient: '',
      createdAt: new Date('2026-12-08T10:00:00Z'),
      products: [],
    });

    const updated = await shopsService.updateShopProfile('shop-1', 'owner-1', {
      name: 'Updated Name',
    });
    expect(updated.name).toBe('Updated Name');
  });

  it('blocks pending merchants from creating or updating shops', async () => {
    mockPrisma.shop.count.mockResolvedValue(0);

    await expect(
      shopsService.createShop('pending-merch', {
        cityId: 'bengaluru',
        name: 'Extra Store',
        neighborhood: 'Indiranagar',
        category: 'Bakery',
        address: '100 Feet Rd',
        latitude: 12.97,
        longitude: 77.64,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      shopsService.updateShopProfile('shop-1', 'pending-merch', { name: 'Edit' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
