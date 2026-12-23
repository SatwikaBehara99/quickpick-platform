import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProductModerationStatus } from '@quickpick/shared-types';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  const mockPrisma = {
    shop: { findUnique: jest.fn(), count: jest.fn() },
    product: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  let catalogService: CatalogService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.shop.count.mockResolvedValue(1);
    catalogService = new CatalogService(mockPrisma as never);
  });

  it('prevents non-owner merchant from creating a product in another merchant shop', async () => {
    mockPrisma.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      ownerId: 'owner-1',
    });

    await expect(
      catalogService.createProduct('shop-1', 'other-merchant', {
        name: 'Croissant',
        category: 'Pastries',
        priceMinor: 16500,
        stockCount: 5,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws NotFoundException when updating a non-existent product', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(null);

    await expect(
      catalogService.updateProduct('missing-id', 'owner-1', { stockCount: 10 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updates product price, stock, imageUrl, and availability for shop owner', async () => {
    mockPrisma.product.findUnique.mockResolvedValue({
      id: 'prod-1',
      shop: { ownerId: 'owner-1' },
    });
    mockPrisma.product.update.mockImplementation(async ({ data }) => ({
      id: 'prod-1',
      shopId: 'shop-1',
      name: 'Sourdough',
      category: 'Loaves',
      description: 'Fresh',
      priceMinor: data.priceMinor,
      currency: 'INR',
      stockCount: data.stockCount,
      isAvailable: data.isAvailable,
      unitLabel: '1 loaf',
      badge: null,
      imageUrl: data.imageUrl,
    }));

    const updated = await catalogService.updateProduct('prod-1', 'owner-1', {
      priceMinor: 25000,
      stockCount: 12,
      isAvailable: true,
      imageUrl: 'https://example.com/bread.jpg',
    });

    expect(updated.priceMinor).toBe(25000);
    expect(updated.stockCount).toBe(12);
    expect(updated.imageUrl).toBe('https://example.com/bread.jpg');
  });

  it('prevents merchant from re-enabling an admin-rejected product', async () => {
    mockPrisma.product.findUnique.mockResolvedValue({
      id: 'prod-rej',
      moderationStatus: ProductModerationStatus.REJECTED,
      shop: { ownerId: 'owner-1' },
    });

    await expect(
      catalogService.updateProduct('prod-rej', 'owner-1', { isAvailable: true }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('excludes unavailable items and non-word substring matches (e.g. waterproof) in suggestions', async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: 'prod-bandage',
        shopId: 'shop-1',
        name: 'Waterproof Adhesive Bandage Strips',
        category: 'First Aid',
        description: 'Sterile adhesive bandages',
        priceMinor: 8500,
        currency: 'INR',
        stockCount: 15,
        isAvailable: true,
        unitLabel: '20 strips',
        badge: null,
        imageUrl: null,
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: {
          id: 'shop-1',
          name: 'VitalCare Corner Pharmacy',
          neighborhood: 'Bandra West',
          cityId: 'mumbai',
          isOpen: true,
          latitude: 19.06,
          longitude: 72.83,
        },
      },
      {
        id: 'prod-oil',
        shopId: 'shop-2',
        name: 'Sunlit Cooking Oil',
        category: 'Grocery',
        description: 'Refined sunflower oil',
        priceMinor: 16500,
        currency: 'INR',
        stockCount: 10,
        isAvailable: true,
        unitLabel: '1 L bottle',
        badge: null,
        imageUrl: null,
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: {
          id: 'shop-2',
          name: 'Balaji Kirana',
          neighborhood: 'Balaji Nagar',
          cityId: 'vizianagaram',
          isOpen: true,
          latitude: 18.1,
          longitude: 83.39,
        },
      },
      {
        id: 'prod-water-off',
        shopId: 'shop-2',
        name: 'Drinking Water Bottle (1 L)',
        category: 'Beverages',
        description: 'Mineral water',
        priceMinor: 2000,
        currency: 'INR',
        stockCount: 0,
        isAvailable: false,
        unitLabel: '1 bottle',
        badge: null,
        imageUrl: null,
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: {
          id: 'shop-2',
          name: 'Balaji Kirana',
          neighborhood: 'Balaji Nagar',
          cityId: 'vizianagaram',
          isOpen: true,
          latitude: 18.1,
          longitude: 83.39,
        },
      },
      {
        id: 'prod-water-ok',
        shopId: 'shop-2',
        name: 'Packaged Drinking Water Bottle (1 L)',
        category: 'Beverages',
        description: 'Chilled drinking water bottle',
        priceMinor: 2000,
        currency: 'INR',
        stockCount: 25,
        isAvailable: true,
        unitLabel: '1 bottle',
        badge: null,
        imageUrl: null,
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: {
          id: 'shop-2',
          name: 'Balaji Kirana',
          neighborhood: 'Balaji Nagar',
          cityId: 'vizianagaram',
          isOpen: true,
          latitude: 18.1,
          longitude: 83.39,
        },
      },
    ]);

    const res = await catalogService.suggestProducts({
      q: '2 water bottles',
      cityId: 'vizianagaram',
    });

    expect(res.map((r) => r.product.id)).toEqual(['prod-water-ok']);
    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isAvailable: true,
          stockCount: { gt: 0 },
        }),
      }),
    );
  });

  it('blocks pending merchants from creating or updating products', async () => {
    mockPrisma.shop.count.mockResolvedValue(0);

    await expect(
      catalogService.createProduct('shop-1', 'pending-merch', {
        name: 'Croissant',
        category: 'Bakery',
        priceMinor: 12000,
        stockCount: 5,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      catalogService.updateProduct('prod-1', 'pending-merch', { stockCount: 10 }),
    ).rejects.toThrow(ForbiddenException);
  });
});
