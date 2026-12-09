import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
} from '@quickpick/shared-types';
import { DEFAULT_CURRENCY } from '@quickpick/validation';
import { PrismaService } from '../../database/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsQueryDto } from './dto/list-products.query.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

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
          },
        },
      },
    });

    if (
      !product ||
      product.shop.status !== ShopStatus.APPROVED ||
      product.moderationStatus !== ProductModerationStatus.APPROVED
    ) {
      throw new NotFoundException('Product not found.');
    }

    return {
      ...this.toProductSummary(product),
      shop: product.shop,
    };
  }

  async listCategories(): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: {
        moderationStatus: ProductModerationStatus.APPROVED,
        shop: { status: ShopStatus.APPROVED },
      },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });

    return rows.map((r) => r.category);
  }

  async createProduct(
    shopId: string,
    ownerId: string,
    dto: CreateProductDto,
  ): Promise<ProductSummary> {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }
    if (shop.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this shop.');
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
    const existing = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { shop: { select: { ownerId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Product not found.');
    }
    if (existing.shop.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this product.');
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
