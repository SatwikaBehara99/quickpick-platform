import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CatalogSuggestionItem,
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
} from '@quickpick/shared-types';
import {
  DEFAULT_CURRENCY,
  expandSearchAliases,
  parseSingleShoppingListLine,
} from '@quickpick/validation';
import { calculateHaversineDistanceKm } from '../../common/utils/geo.util';
import {
  isSandboxMerchantEmail,
  isSandboxShopId,
  SANDBOX_CORE_PRODUCT_IDS,
  SANDBOX_MAX_PRODUCTS,
} from '../../config/demo-sandbox.config';
import { PrismaService } from '../../database/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products.query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const SUGGESTION_CONTAINER_TOKENS = new Set([
  'pack',
  'packs',
  'packet',
  'packets',
  'pkt',
  'pkts',
  'box',
  'boxes',
  'bottle',
  'bottles',
  'pouch',
  'pouches',
  'tray',
  'trays',
  'jar',
  'jars',
  'bag',
  'bags',
]);

function escapeRegexToken(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function singularizeSuggestionToken(token: string): string {
  if (token.length <= 3) return token;
  if (token === 'loaves') return 'loaf';
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es') && /(ches|shes|sses|xes|zes)$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function hasSuggestionWordMatch(haystack: string, rawToken: string): boolean {
  const variants = new Set<string>([rawToken, singularizeSuggestionToken(rawToken)]);
  for (const alias of expandSearchAliases(rawToken)) {
    variants.add(alias);
    variants.add(singularizeSuggestionToken(alias));
  }
  return Array.from(variants).some((variant) => {
    const escaped = escapeRegexToken(variant);
    const regex = new RegExp(`\\b${escaped}s?\\b`, 'i');
    return regex.test(haystack);
  });
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
  ) { }

  async listShopProducts(
    shopId: string,
    query: ListProductsQueryDto,
  ): Promise<ProductSummary[]> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: { owner: { select: { isActive: true } } },
    });
    if (
      !shop ||
      shop.status !== ShopStatus.APPROVED ||
      (shop as { owner?: { isActive?: boolean } }).owner?.isActive === false
    ) {
      throw new NotFoundException('Shop not found.');
    }

    const where: Record<string, unknown> = {
      shopId,
      moderationStatus: ProductModerationStatus.APPROVED,
    };

    if (query.category && query.category !== 'All') {
      where.category = query.category;
    }

    if (query.inStockOnly) {
      where.isAvailable = true;
      where.stockCount = { gt: 0 };
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
      ];
    }

    const products = await this.prisma.product.findMany({
      where,
      orderBy: [{ isAvailable: 'desc' }, { name: 'asc' }],
    });

    return products.map((p) => this.toProductSummary(p));
  }

  async getProductById(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        shop: {
          select: {
            id: true,
            name: true,
            cityId: true,
            neighborhood: true,
            status: true,
            isOpen: true,
            owner: { select: { isActive: true } },
          },
        },
      },
    });

    if (
      !product ||
      product.shop.status !== ShopStatus.APPROVED ||
      product.shop.owner?.isActive === false ||
      product.moderationStatus !== ProductModerationStatus.APPROVED
    ) {
      throw new NotFoundException('Product not found.');
    }

    const { owner: _owner, ...safeShop } = product.shop;
    return {
      ...this.toProductSummary(product),
      shop: safeShop,
    };
  }

  async listCategories(): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: {
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: { status: ShopStatus.APPROVED, owner: { isActive: true } },
      },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });

    return rows.map((r) => r.category);
  }

  /**
   * Live typeahead catalog suggestions supporting local Indian spelling variations
   * (e.g. mirchi <-> mirapakaya, mixture <-> namkeen) without inventing fake inventory.
   */
  async suggestProducts(params: {
    q: string;
    cityId?: string;
    shopId?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }): Promise<CatalogSuggestionItem[]> {
    const raw = params.q?.trim();
    if (!raw || raw.length < 2) {
      return [];
    }

    const parsedLine = parseSingleShoppingListLine(raw);
    const effectiveProductQuery = parsedLine?.normalizedName?.trim() || raw;
    const shopHintLower = parsedLine?.shopHint?.trim().toLowerCase() || null;

    const queryTokens = effectiveProductQuery
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const specificTokens = queryTokens.filter((t) => !SUGGESTION_CONTAINER_TOKENS.has(t));
    const coreTokens = specificTokens.length > 0 ? specificTokens : queryTokens;

    const tokens = expandSearchAliases(effectiveProductQuery);
    if (tokens.length === 0 || coreTokens.length === 0) {
      return [];
    }

    const shopWhere: Record<string, unknown> = {
      status: ShopStatus.APPROVED,
      owner: { isActive: true },
    };
    if (params.shopId) {
      shopWhere.id = params.shopId;
    } else if (params.cityId && params.cityId !== 'all') {
      shopWhere.cityId = params.cityId;
    }
    if (shopHintLower && !params.shopId) {
      shopWhere.name = { contains: shopHintLower, mode: 'insensitive' as const };
    }

    const candidates = await this.prisma.product.findMany({
      where: {
        moderationStatus: ProductModerationStatus.APPROVED,
        isAvailable: true,
        stockCount: { gt: 0 },
        shop: shopWhere,
        OR: tokens.flatMap((token) => [
          { name: { contains: token, mode: 'insensitive' as const } },
          { description: { contains: token, mode: 'insensitive' as const } },
          { category: { contains: token, mode: 'insensitive' as const } },
        ]),
      },
      include: {
        shop: {
          select: {
            id: true,
            name: true,
            neighborhood: true,
            cityId: true,
            isOpen: true,
            latitude: true,
            longitude: true,
          },
        },
      },
      take: 40,
    });

    const scored: Array<CatalogSuggestionItem & { _score: number }> = [];
    for (const row of candidates) {
      if (!row.isAvailable || row.stockCount <= 0) {
        continue;
      }

      const productHaystack = `${row.name} ${row.description ?? ''} ${row.category} ${row.unitLabel}`;
      const matchedCoreCount = coreTokens.filter((token) =>
        hasSuggestionWordMatch(productHaystack, token),
      ).length;
      if (matchedCoreCount === 0) {
        continue;
      }
      if (coreTokens.length >= 2 && matchedCoreCount < coreTokens.length) {
        // Require all core words when multi-word specific phrases like "water" + "sourdough" appear
        const allMatchedInProductOrShop = coreTokens.every(
          (token) =>
            hasSuggestionWordMatch(productHaystack, token) ||
            (shopHintLower ? row.shop.name.toLowerCase().includes(token) : false),
        );
        if (!allMatchedInProductOrShop) {
          continue;
        }
      }

      const hasCoords =
        typeof params.lat === 'number' &&
        Number.isFinite(params.lat) &&
        typeof params.lng === 'number' &&
        Number.isFinite(params.lng);
      const distanceKm = hasCoords
        ? calculateHaversineDistanceKm(
          params.lat as number,
          params.lng as number,
          row.shop.latitude,
          row.shop.longitude,
        )
        : undefined;

      if (
        typeof params.radiusKm === 'number' &&
        Number.isFinite(params.radiusKm) &&
        distanceKm !== undefined &&
        distanceKm > params.radiusKm
      ) {
        continue;
      }

      const lowerName = row.name.toLowerCase();
      let score = 0;
      if (lowerName.includes(effectiveProductQuery.toLowerCase())) score += 60;
      if (shopHintLower && row.shop.name.toLowerCase().includes(shopHintLower)) score += 45;
      for (const token of coreTokens) {
        if (hasSuggestionWordMatch(row.name, token)) score += 30;
        else if (hasSuggestionWordMatch(`${row.description ?? ''} ${row.category}`, token)) score += 10;
      }
      if (row.isAvailable && row.stockCount > 0) score += 15;
      if (row.shop.isOpen) score += 10;

      scored.push({
        product: this.toProductSummary(row),
        shopId: row.shop.id,
        shopName: row.shop.name,
        shopNeighborhood: row.shop.neighborhood,
        shopCityId: row.shop.cityId,
        shopIsOpen: row.shop.isOpen,
        distanceKm,
        _score: score,
      });
    }

    scored.sort(
      (a, b) =>
        b._score - a._score ||
        (a.distanceKm ?? 999) - (b.distanceKm ?? 999),
    );

    return scored.slice(0, 10).map(({ _score: _ignored, ...item }) => item);
  }

  async createProduct(
    shopId: string,
    ownerId: string,
    dto: CreateProductDto,
  ): Promise<ProductSummary> {
    await this.assertMerchantHasApprovedShop(ownerId);
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: { owner: { select: { email: true } } },
    });
    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }
    if (shop.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this shop.');
    }
    if (
      shop.status === ShopStatus.REJECTED ||
      shop.status === ShopStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Cannot add products to a rejected or suspended shop.',
      );
    }
    if (
      isSandboxShopId(shop.id, this.configService) ||
      isSandboxMerchantEmail(
        (shop as { owner?: { email?: string } }).owner?.email,
        this.configService,
      )
    ) {
      const currentCount =
        (await this.prisma.product?.count?.({ where: { shopId } })) ?? 0;
      if (currentCount >= SANDBOX_MAX_PRODUCTS) {
        throw new ForbiddenException(
          `Sandbox storefront allows at most ${SANDBOX_MAX_PRODUCTS} products.`,
        );
      }
    }

    const created = await this.prisma.product.create({
      data: {
        shopId,
        name: dto.name.trim(),
        category: dto.category.trim(),
        description: dto.description?.trim() ?? null,
        priceMinor: dto.priceMinor,
        currency: DEFAULT_CURRENCY,
        stockCount: dto.stockCount,
        isAvailable: dto.isAvailable ?? dto.stockCount > 0,
        unitLabel: dto.unitLabel?.trim() ?? '1 unit',
        badge: dto.badge?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
      },
    });

    return this.toProductSummary(created);
  }

  async updateProduct(
    productId: string,
    ownerId: string,
    dto: UpdateProductDto,
  ): Promise<ProductSummary> {
    await this.assertMerchantHasApprovedShop(ownerId);
    const existing = await this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        shop: {
          select: {
            id: true,
            ownerId: true,
            status: true,
            owner: { select: { email: true } },
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('Product not found.');
    }
    if (existing.shop.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this product.');
    }
    if (
      existing.shop.status === ShopStatus.REJECTED ||
      existing.shop.status === ShopStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Cannot modify products for a rejected or suspended shop.',
      );
    }
    if (
      (isSandboxShopId(existing.shopId, this.configService) ||
        isSandboxMerchantEmail(
          (existing.shop as { owner?: { email?: string } }).owner?.email,
          this.configService,
        )) &&
      SANDBOX_CORE_PRODUCT_IDS.has(existing.id)
    ) {
      const lowersStockTooMuch =
        dto.stockCount !== undefined && dto.stockCount < 10;
      const mutatesProtectedMeta =
        dto.name !== undefined ||
        dto.category !== undefined ||
        dto.description !== undefined ||
        dto.priceMinor !== undefined ||
        dto.unitLabel !== undefined ||
        dto.badge !== undefined ||
        dto.imageUrl !== undefined ||
        dto.isAvailable === false;
      if (mutatesProtectedMeta || lowersStockTooMuch) {
        throw new ForbiddenException(
          'Core sandbox storefront products cannot be disabled, modified, repriced, or depleted below 10 units. Add a new demo product to test catalog editing.',
        );
      }
    }
    if (
      (existing as { moderationStatus?: ProductModerationStatus }).moderationStatus ===
      ProductModerationStatus.REJECTED &&
      dto.isAvailable === true
    ) {
      throw new ForbiddenException(
        'Rejected products cannot be re-enabled by the merchant.',
      );
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: {
        name: dto.name?.trim(),
        category: dto.category?.trim(),
        description: dto.description?.trim(),
        priceMinor: dto.priceMinor,
        stockCount: dto.stockCount,
        isAvailable: dto.isAvailable,
        unitLabel: dto.unitLabel?.trim(),
        badge: dto.badge === undefined ? undefined : dto.badge?.trim() || null,
        imageUrl: dto.imageUrl === undefined ? undefined : dto.imageUrl?.trim() || null,
      },
    });

    return this.toProductSummary(updated);
  }

  private async assertMerchantHasApprovedShop(ownerId: string): Promise<void> {
    const approvedCount = await this.prisma.shop.count({
      where: {
        ownerId,
        status: ShopStatus.APPROVED,
      },
    });
    if (approvedCount === 0) {
      throw new ForbiddenException(
        'Your merchant shop application must be approved by an administrator before managing products.',
      );
    }
  }

  private toProductSummary(product: {
    id: string;
    shopId: string;
    name: string;
    category: string;
    description: string | null;
    priceMinor: number;
    currency: string;
    stockCount: number;
    isAvailable: boolean;
    moderationStatus?: string;
    unitLabel: string;
    badge: string | null;
    imageUrl: string | null;
  }): ProductSummary {
    return {
      id: product.id,
      shopId: product.shopId,
      name: product.name,
      category: product.category,
      description: product.description,
      priceMinor: product.priceMinor,
      currency: product.currency,
      stockCount: product.stockCount,
      isAvailable: product.isAvailable,
      moderationStatus:
        (product.moderationStatus as ProductModerationStatus | undefined) ??
        ProductModerationStatus.APPROVED,
      unitLabel: product.unitLabel,
      badge: product.badge,
      imageUrl: product.imageUrl,
    };
  }
}
