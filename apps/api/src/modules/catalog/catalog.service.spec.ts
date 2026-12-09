import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProductModerationStatus } from '@quickpick/shared-types';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  const mockPrisma = {
    shop: { findUnique: jest.fn() },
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
});
