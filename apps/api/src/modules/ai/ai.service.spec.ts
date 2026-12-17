import { ProductModerationStatus, ShopStatus } from '@quickpick/shared-types';
import { AiService } from './ai.service';
import {
  GeminiIntentService,
  GeminiUnavailableError,
} from './gemini-intent.service';

describe('AiService', () => {
  let mockPrisma: {
    city: { findMany: jest.Mock };
    shop: { findMany: jest.Mock };
  };
  let mockGemini: {
    extractIntent: jest.Mock;
  };
  let aiService: AiService;

  const seededCities = [
    {
      id: 'bengaluru',
      name: 'Bengaluru',
      state: 'Karnataka',
      latitude: 12.9716,
      longitude: 77.5946,
      neighborhoods: ['Indiranagar', 'Koramangala', 'Jayanagar'],
    },
    {
      id: 'mumbai',
      name: 'Mumbai',
      state: 'Maharashtra',
      latitude: 19.076,
      longitude: 72.8777,
      neighborhoods: ['Bandra West', 'Lower Parel'],
    },
  ];

  const seededShops = [
    {
      id: 'shop-hearth-crumb',
      ownerId: 'merch-1',
      cityId: 'bengaluru',
      name: 'Hearth & Crumb Bakehouse',
      neighborhood: 'Indiranagar 100ft Rd',
      category: 'Bakery',
      tagline: 'Naturally leavened loaves',
      description: null,
      address: '412 100ft Rd',
      latitude: 12.9784,
      longitude: 77.6408,
      status: ShopStatus.APPROVED,
      isOpen: true,
      rating: 4.9,
      reviewCount: 284,
      prepMinutesMin: 10,
      prepMinutesMax: 15,
      openHours: '7:30 AM - 8:30 PM',
      pickupInstructions: 'Express window',
      accentGradient: 'from-amber-500/20',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      city: seededCities[0],
      products: [
        {
          id: 'prod-hc-1',
          shopId: 'shop-hearth-crumb',
          name: 'Country Sourdough Boule',
          category: 'Loaves',
          description: '36-hour fermented organic wheat loaf.',
          priceMinor: 22000,
          currency: 'INR',
          stockCount: 7,
          isAvailable: true,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: '650g loaf',
          badge: 'Bestseller',
          imageUrl: null,
        },
        {
          id: 'prod-hc-disabled',
          shopId: 'shop-hearth-crumb',
          name: 'Disabled Sourdough Rye',
          category: 'Loaves',
          description: 'Disabled product',
          priceMinor: 24000,
          currency: 'INR',
          stockCount: 0,
          isAvailable: false,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: '600g',
          badge: null,
          imageUrl: null,
        },
      ],
    },
  ];

  beforeEach(() => {
    mockPrisma = {
      city: { findMany: jest.fn().mockResolvedValue(seededCities) },
      shop: { findMany: jest.fn().mockResolvedValue(seededShops) },
    };
    mockGemini = {
      extractIntent: jest.fn(),
    };
    aiService = new AiService(
      mockPrisma as never,
      mockGemini as unknown as GeminiIntentService,
    );
  });

  it('uses Gemini structured intent and returns real PostgreSQL catalog items', async () => {
    mockGemini.extractIntent.mockResolvedValue({
      model: 'gemini-2.5-flash',
      intent: {
        rawQuery: 'I want 2 sourdough loaves',
        productQuery: 'sourdough',
        keywords: ['sourdough', 'loaf'],
        quantity: 2,
        unit: 'loaves',
        category: 'Bakery',
        cityId: 'bengaluru',
        cityName: 'Bengaluru',
        locationPreference: null,
        pickupPreference: null,
        pickupSlotId: null,
        openOnly: false,
        confidence: 0.96,
        needsClarification: false,
        clarificationPrompt: null,
      },
    });

    const result = await aiService.smartSearch({
      query: 'I want 2 sourdough loaves',
      cityId: 'bengaluru',
    });

    expect(result.source).toBe('gemini');
    expect(result.aiAvailable).toBe(true);
    expect(result.model).toBe('gemini-2.5-flash');
    expect(result.notice).toBeNull();
    expect(result.intent.quantity).toBe(2);
    expect(result.intent.unit).toBe('loaves');
    expect(result.products).toHaveLength(1);
    expect(result.products[0].product.id).toBe('prod-hc-1');
    expect(result.products[0].product.priceMinor).toBe(22000);

    // Ensures query strictly filters APPROVED shops and APPROVED moderation products
    expect(mockPrisma.shop.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: ShopStatus.APPROVED }),
        include: expect.objectContaining({
          products: expect.objectContaining({
            where: { moderationStatus: ProductModerationStatus.APPROVED },
          }),
        }),
      }),
    );
  });

  it('falls back deterministically on Gemini errors and extracts quantity, unit, pickup, and category', async () => {
    mockGemini.extractIntent.mockRejectedValue(
      new GeminiUnavailableError('rate_limit', '429'),
    );

    const sweetsRes = await aiService.smartSearch({
      query: 'I want 2 kg sweets for tomorrow',
    });

    expect(sweetsRes.source).toBe('fallback');
    expect(sweetsRes.aiAvailable).toBe(false);
    expect(sweetsRes.model).toBeNull();
    expect(sweetsRes.notice).toContain('rate limit');
    expect(sweetsRes.intent.quantity).toBe(2);
    expect(sweetsRes.intent.unit).toBe('kg');
    expect(sweetsRes.intent.pickupPreference).toBe('Tomorrow');

    const bajjiRes = await aiService.smartSearch({
      query: 'I need 4 mirapakaya bajjis',
    });
    expect(bajjiRes.intent.quantity).toBe(4);
    expect(bajjiRes.intent.productQuery).toBe('mirapakaya bajjis');
    expect(bajjiRes.shops).toEqual([]);
  });

  it('handles unlisted cities and ambiguous queries without inventing stores or locations', async () => {
    mockGemini.extractIntent.mockRejectedValue(
      new GeminiUnavailableError('missing_api_key', 'Missing key'),
    );

    const vizagRes = await aiService.smartSearch({
      query: 'Find a bakery in Vizianagaram',
      cityId: 'bengaluru',
    });
    expect(vizagRes.intent.locationPreference).toBe('Vizianagaram');
    expect(vizagRes.shops).toEqual([]);
    expect(vizagRes.intent.needsClarification).toBe(true);
    expect(vizagRes.intent.clarificationPrompt).toContain('Vizianagaram');

    const vagueRes = await aiService.smartSearch({
      query: 'something good',
    });
    expect(vagueRes.intent.needsClarification).toBe(true);
    expect(vagueRes.intent.locationPreference).toBeNull();
    expect(vagueRes.intent.pickupPreference).toBeNull();
    expect(vagueRes.shops).toEqual([]);
  });

  it('blocks matches when Gemini identifies an unlisted locationPreference even if cityName is null', async () => {
    mockGemini.extractIntent.mockResolvedValue({
      model: 'gemini-3.5-flash-lite',
      intent: {
        rawQuery: 'Find a bakery in Vizianagaram',
        productQuery: '',
        keywords: ['bakery'],
        quantity: null,
        unit: null,
        category: 'Bakery',
        cityId: null,
        cityName: null,
        locationPreference: 'Vizianagaram',
        pickupPreference: null,
        pickupSlotId: null,
        openOnly: false,
        confidence: 0.8,
        needsClarification: true,
        clarificationPrompt: 'Vizianagaram is not supported yet.',
      },
    });

    const res = await aiService.smartSearch({ query: 'Find a bakery in Vizianagaram' });
    expect(res.source).toBe('gemini');
    expect(res.shops).toEqual([]);
    expect(res.products).toEqual([]);
    expect(res.intent.needsClarification).toBe(true);
    expect(res.intent.clarificationPrompt).toContain('Vizianagaram');
  });

  it('filters out shops outside requested radiusKm and enforces 5 km default on near-me queries', async () => {
    mockGemini.extractIntent.mockRejectedValue(
      new GeminiUnavailableError('missing_api_key', 'Missing key'),
    );

    const within3Res = await aiService.smartSearch({
      query: 'Find sourdough within 3 km',
      cityId: 'bengaluru',
      lat: 12.9716,
      lng: 77.5946,
    });
    expect(within3Res.intent.radiusKm).toBe(3);
    expect(within3Res.intent.keywords).not.toContain('km');
    expect(within3Res.intent.keywords).not.toContain('within');
    // shop-hearth-crumb at 12.9784, 77.6408 is ~5.07 km from 12.9716, 77.5946
    expect(within3Res.shops).toEqual([]);
    expect(within3Res.products).toEqual([]);

    const within6Res = await aiService.smartSearch({
      query: 'Find sourdough within 6 km',
      cityId: 'bengaluru',
      lat: 12.9716,
      lng: 77.5946,
    });
    expect(within6Res.intent.radiusKm).toBe(6);
    expect(within6Res.shops).toHaveLength(1);
    expect(within6Res.shops[0].shop.id).toBe('shop-hearth-crumb');

    const nearMeRes = await aiService.smartSearch({
      query: 'Find sourdough near me',
      cityId: 'bengaluru',
      lat: 12.9784,
      lng: 77.6408,
    });
    expect(nearMeRes.intent.radiusKm).toBe(5);
    expect(nearMeRes.shops).toHaveLength(1);
  });

  it('supports same-shop multi-product search and excludes partial shops missing an item', async () => {
    mockGemini.extractIntent.mockRejectedValue(
      new GeminiUnavailableError('missing_api_key', 'Missing key'),
    );

    const partialShop = {
      ...seededShops[0],
      id: 'shop-partial',
      name: 'Partial Bakery',
      products: [seededShops[0].products[0]],
    };
    const completeShop = {
      ...seededShops[0],
      id: 'shop-complete',
      name: 'Complete Bakery',
      products: [
        seededShops[0].products[0],
        {
          id: 'prod-comp-eggs',
          shopId: 'shop-complete',
          name: 'Farm Free-Range Eggs (Pack of 6)',
          category: 'Dairy',
          description: 'Fresh local farm eggs',
          priceMinor: 9500,
          currency: 'INR',
          stockCount: 8,
          isAvailable: true,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: '6 pcs',
          badge: null,
          imageUrl: null,
        },
      ],
    };
    mockPrisma.shop.findMany.mockResolvedValueOnce([partialShop, completeShop]);

    const res = await aiService.smartSearch({
      query: 'I need sourdough and eggs from the same shop',
      cityId: 'bengaluru',
    });

    expect(res.intent.requestedItems).toEqual(['sourdough', 'eggs']);
    expect(res.shops).toHaveLength(1);
    expect(res.shops[0].shop.id).toBe('shop-complete');
    expect(res.shops[0].matchedItemTerms).toEqual(['sourdough', 'eggs']);
    expect(res.shops[0].missingItemTerms).toEqual([]);

    // When zero shops carry both items, no partial shop is falsely returned as complete match
    mockPrisma.shop.findMany.mockResolvedValueOnce([partialShop]);
    const missRes = await aiService.smartSearch({
      query: 'I need sourdough and eggs from the same shop',
      cityId: 'bengaluru',
    });
    expect(missRes.shops).toEqual([]);
    expect(missRes.products).toEqual([]);
    expect(missRes.intent.needsClarification).toBe(true);
    expect(missRes.intent.clarificationPrompt).toContain('all requested items');
  });

  it('returns only shops whose real catalog sells requested items like "2 water bottles" and never matches unrelated Tiffin or waterproof items', async () => {
    mockGemini.extractIntent.mockRejectedValue(
      new GeminiUnavailableError('missing_api_key', 'Missing key'),
    );

    const tiffinShop = {
      ...seededShops[0],
      id: 'shop-tiffin',
      name: 'Sri Kanaka Mahalakshmi Tiffins',
      category: 'Food & Tiffins',
      tagline: 'Hot morning tiffins and bottle chutney',
      products: [
        {
          id: 'prod-idli',
          shopId: 'shop-tiffin',
          name: 'Soft Steamed Idli (4 pcs)',
          category: 'Tiffins',
          description: 'Served hot',
          priceMinor: 4000,
          currency: 'INR',
          stockCount: 30,
          isAvailable: true,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: '4 pcs',
          badge: null,
          imageUrl: null,
        },
      ],
    };
    const pharmacyWithBandages = {
      ...seededShops[0],
      id: 'shop-bandages',
      name: 'Care Pharmacy',
      category: 'Pharmacy',
      tagline: 'First aid supplies',
      products: [
        {
          id: 'prod-bandage',
          shopId: 'shop-bandages',
          name: 'Waterproof Adhesive Bandage Strips',
          category: 'First Aid',
          description: 'Flexible bandage strips',
          priceMinor: 4500,
          currency: 'INR',
          stockCount: 20,
          isAvailable: true,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: 'Box of 20',
          badge: null,
          imageUrl: null,
        },
      ],
    };
    const groceryWithWater = {
      ...seededShops[0],
      id: 'shop-grocery-water',
      name: 'Vijaya Super Market',
      category: 'Grocery',
      tagline: 'Daily essentials',
      products: [
        {
          id: 'prod-water-1l',
          shopId: 'shop-grocery-water',
          name: 'Packaged Drinking Water Bottle (1 L)',
          category: 'Beverages',
          description: 'Sealed drinking water bottle',
          priceMinor: 2000,
          currency: 'INR',
          stockCount: 50,
          isAvailable: true,
          moderationStatus: ProductModerationStatus.APPROVED,
          unitLabel: '1 L bottle',
          badge: null,
          imageUrl: null,
        },
      ],
    };
    mockPrisma.shop.findMany.mockResolvedValueOnce([
      tiffinShop,
      pharmacyWithBandages,
      groceryWithWater,
    ]);

    const res = await aiService.smartSearch({
      query: '2 water bottles',
      cityId: 'bengaluru',
    });

    expect(res.shops.map((s) => s.shop.id)).toEqual(['shop-grocery-water']);
    expect(res.products.map((p) => p.product.id)).toEqual(['prod-water-1l']);
  });
});
