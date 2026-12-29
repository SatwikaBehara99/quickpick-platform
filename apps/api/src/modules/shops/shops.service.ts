import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CitySummary,
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
  ShopSummary,
} from '@quickpick/shared-types';
import { isValidCoordinate } from '@quickpick/validation';
import { calculateHaversineDistanceKm } from '../../common/utils/geo.util';
import {
  isSandboxMerchantEmail,
  isSandboxShopId,
} from '../../config/demo-sandbox.config';
import { PrismaService } from '../../database/prisma.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops.query.dto';
import { UpdateShopProfileDto } from './dto/update-shop-profile.dto';

@Injectable()
export class ShopsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
  ) { }

  async listCities(): Promise<CitySummary[]> {
    const cities = await this.prisma.city.findMany({
      orderBy: { name: 'asc' },
    });
    return cities.map((c) => ({
      id: c.id,
      name: c.name,
      state: c.state,
      latitude: c.latitude,
      longitude: c.longitude,
      neighborhoods: c.neighborhoods,
    }));
  }

  async listShops(query: ListShopsQueryDto): Promise<ShopSummary[]> {
    const where: Record<string, unknown> = {
      status: ShopStatus.APPROVED,
      owner: { isActive: true },
    };

    if (query.cityId) {
      where.cityId = query.cityId;
    }
    if (query.category && query.category !== 'All') {
      where.category = query.category;
    }
    if (typeof query.isOpen === 'boolean') {
      where.isOpen = query.isOpen;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { tagline: { contains: search, mode: 'insensitive' } },
        { neighborhood: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        {
          products: {
            some: {
              moderationStatus: ProductModerationStatus.APPROVED,
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { category: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    const shops = await this.prisma.shop.findMany({
      where,
      take: 250,
      include: {
        city: true,
        products: {
          where: { moderationStatus: ProductModerationStatus.APPROVED },
          orderBy: { name: 'asc' },
        },
      },
    });

    let originLat = query.lat;
    let originLng = query.lng;

    if ((originLat === undefined || originLng === undefined) && query.cityId) {
      const city = await this.prisma.city.findUnique({
        where: { id: query.cityId },
      });
      if (city) {
        originLat = city.latitude;
        originLng = city.longitude;
      }
    }

    const mapped = shops
      .map((shop) => {
        const refLat = originLat ?? shop.city.latitude;
        const refLng = originLng ?? shop.city.longitude;
        const distanceKm = calculateHaversineDistanceKm(
          refLat,
          refLng,
          shop.latitude,
          shop.longitude,
        );
        return this.toShopSummary(shop, distanceKm);
      })
      .filter((shop) => {
        if (
          query.lat !== undefined &&
          query.lng !== undefined &&
          query.radiusKm !== undefined &&
          shop.distanceKm !== undefined
        ) {
          return shop.distanceKm <= query.radiusKm;
        }
        return true;
      });

    const sort = query.sort ?? 'distance';
    mapped.sort((a, b) => {
      if (sort === 'rating') return b.rating - a.rating;
      if (sort === 'prep') return a.prepMinutesMin - b.prepMinutesMin;
      return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
    });

    return mapped;
  }

  async getShopById(
    shopId: string,
    lat?: number,
    lng?: number,
  ): Promise<ShopSummary> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        owner: { select: { isActive: true } },
        city: true,
        products: {
          where: { moderationStatus: ProductModerationStatus.APPROVED },
          orderBy: [{ isAvailable: 'desc' }, { name: 'asc' }],
        },
      },
    });

    if (
      !shop ||
      shop.status !== ShopStatus.APPROVED ||
      (shop as { owner?: { isActive?: boolean } }).owner?.isActive === false
    ) {
      throw new NotFoundException('Shop not found.');
    }

    const refLat = lat ?? shop.city.latitude;
    const refLng = lng ?? shop.city.longitude;
    const distanceKm = calculateHaversineDistanceKm(
      refLat,
      refLng,
      shop.latitude,
      shop.longitude,
    );

    return this.toShopSummary(shop, distanceKm);
  }

  async listMerchantShops(ownerId: string): Promise<ShopSummary[]> {
    const shops = await this.prisma.shop.findMany({
      where: { ownerId },
      include: {
        city: true,
        products: {
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return shops.map((shop) => this.toShopSummary(shop, 0));
  }

  async createShop(ownerId: string, dto: CreateShopDto): Promise<ShopSummary> {
    await this.assertMerchantHasApprovedShop(ownerId);
    const owner = await this.prisma.user?.findUnique?.({
      where: { id: ownerId },
      select: { email: true },
    });
    if (isSandboxMerchantEmail(owner?.email, this.configService)) {
      throw new ForbiddenException(
        'Creating additional storefronts is disabled on the shared sandbox merchant account.',
      );
    }
    if (!isValidCoordinate(dto.latitude, dto.longitude)) {
      throw new BadRequestException('Invalid latitude or longitude.');
    }

    const prepMin = dto.prepMinutesMin ?? 10;
    const prepMax = dto.prepMinutesMax ?? 20;
    if (prepMin > prepMax) {
      throw new BadRequestException(
        'Minimum preparation minutes cannot exceed maximum preparation minutes.',
      );
    }

    const city = await this.prisma.city.findUnique({
      where: { id: dto.cityId },
    });
    if (!city) {
      throw new BadRequestException('Selected city does not exist.');
    }

    const existingShop = await this.prisma.shop.findFirst({
      where: {
        cityId: city.id,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existingShop) {
      throw new ConflictException(
        `A shop named "${dto.name.trim()}" already exists in ${city.name}.`,
      );
    }

    const created = await this.prisma.shop.create({
      data: {
        ownerId,
        cityId: dto.cityId,
        name: dto.name.trim(),
        neighborhood: dto.neighborhood.trim(),
        category: dto.category.trim(),
        tagline: dto.tagline?.trim() ?? '',
        description: dto.description?.trim() ?? null,
        address: dto.address.trim(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        status: ShopStatus.PENDING_APPROVAL,
        isOpen: false,
        prepMinutesMin: prepMin,
        prepMinutesMax: prepMax,
        openHours: dto.openHours?.trim() ?? '9:00 AM – 9:00 PM',
        pickupInstructions:
          dto.pickupInstructions?.trim() ??
          'Show your pickup code at the counter.',
      },
      include: {
        city: true,
        products: true,
      },
    });

    return this.toShopSummary(created, 0);
  }

  async updateShopProfile(
    shopId: string,
    ownerId: string,
    dto: UpdateShopProfileDto,
  ): Promise<ShopSummary> {
    await this.assertMerchantHasApprovedShop(ownerId);
    const existing = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: { owner: { select: { email: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Shop not found.');
    }
    if (existing.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this shop.');
    }
    if (
      isSandboxShopId(existing.id, this.configService) ||
      isSandboxMerchantEmail(
        (existing as { owner?: { email?: string } }).owner?.email,
        this.configService,
      )
    ) {
      throw new ForbiddenException(
        'Storefront details are locked on the shared sandbox demo store.',
      );
    }
    if (
      existing.status === ShopStatus.REJECTED ||
      existing.status === ShopStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Rejected or suspended shops cannot be modified by the merchant.',
      );
    }

    const nextPrepMin = dto.prepMinutesMin ?? existing.prepMinutesMin;
    const nextPrepMax = dto.prepMinutesMax ?? existing.prepMinutesMax;
    if (nextPrepMin > nextPrepMax) {
      throw new BadRequestException(
        'Minimum preparation minutes cannot exceed maximum preparation minutes.',
      );
    }

    const updated = await this.prisma.shop.update({
      where: { id: shopId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.neighborhood !== undefined
          ? { neighborhood: dto.neighborhood.trim() }
          : {}),
        ...(dto.tagline !== undefined ? { tagline: dto.tagline.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() || null }
          : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.prepMinutesMin !== undefined
          ? { prepMinutesMin: dto.prepMinutesMin }
          : {}),
        ...(dto.prepMinutesMax !== undefined
          ? { prepMinutesMax: dto.prepMinutesMax }
          : {}),
        ...(dto.openHours !== undefined
          ? { openHours: dto.openHours.trim() }
          : {}),
        ...(dto.pickupInstructions !== undefined
          ? { pickupInstructions: dto.pickupInstructions.trim() }
          : {}),
      },
      include: {
        city: true,
        products: {
          orderBy: { name: 'asc' },
        },
      },
    });

    return this.toShopSummary(updated, 0);
  }

  async updateShopOpenStatus(
    shopId: string,
    ownerId: string,
    isOpen: boolean,
  ): Promise<ShopSummary> {
    const existing = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: { owner: { select: { email: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Shop not found.');
    }
    if (existing.ownerId !== ownerId) {
      throw new ForbiddenException('You do not own this shop.');
    }
    if (
      !isOpen &&
      (isSandboxShopId(existing.id, this.configService) ||
        isSandboxMerchantEmail(
          (existing as { owner?: { email?: string } }).owner?.email,
          this.configService,
        ))
    ) {
      throw new ForbiddenException(
        'The shared sandbox demo storefront must remain open for continuous evaluation.',
      );
    }
    if (existing.status !== ShopStatus.APPROVED) {
      throw new ForbiddenException(
        'Your shop must be approved by an administrator before opening or accepting pre-orders.',
      );
    }

    const updated = await this.prisma.shop.update({
      where: { id: shopId },
      data: { isOpen },
      include: {
        city: true,
        products: true,
      },
    });

    return this.toShopSummary(updated, 0);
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
        'Your merchant shop application must be approved by an administrator before accessing store management tools.',
      );
    }
  }

  private toShopSummary(
    shop: {
      id: string;
      ownerId: string;
      cityId: string;
      name: string;
      neighborhood: string;
      category: string;
      tagline: string;
      description: string | null;
      address: string;
      latitude: number;
      longitude: number;
      status: string;
      isOpen: boolean;
      rating: number;
      reviewCount: number;
      prepMinutesMin: number;
      prepMinutesMax: number;
      openHours: string;
      pickupInstructions: string;
      accentGradient: string;
      createdAt: Date;
      products: Array<{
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
      }>;
    },
    distanceKm: number,
  ): ShopSummary {
    const products: ProductSummary[] = shop.products.map((p) => ({
      id: p.id,
      shopId: p.shopId,
      name: p.name,
      category: p.category,
      description: p.description,
      priceMinor: p.priceMinor,
      currency: p.currency,
      stockCount: p.stockCount,
      isAvailable: p.isAvailable,
      moderationStatus:
        (p.moderationStatus as ProductModerationStatus | undefined) ??
        ProductModerationStatus.APPROVED,
      unitLabel: p.unitLabel,
      badge: p.badge,
      imageUrl: p.imageUrl,
    }));

    const availableProducts = products.filter(
      (p) => p.isAvailable && p.stockCount > 0,
    );
    const startingPriceMinor = products.reduce(
      (min, p) => (p.priceMinor < min ? p.priceMinor : min),
      products[0]?.priceMinor ?? 0,
    );

    return {
      id: shop.id,
      ownerId: shop.ownerId,
      cityId: shop.cityId,
      name: shop.name,
      neighborhood: shop.neighborhood,
      category: shop.category,
      tagline: shop.tagline,
      description: shop.description,
      address: shop.address,
      latitude: shop.latitude,
      longitude: shop.longitude,
      status: shop.status as ShopStatus,
      isOpen: shop.isOpen,
      rating: shop.rating,
      reviewCount: shop.reviewCount,
      prepMinutesMin: shop.prepMinutesMin,
      prepMinutesMax: shop.prepMinutesMax,
      openHours: shop.openHours,
      pickupInstructions: shop.pickupInstructions,
      accentGradient: shop.accentGradient,
      createdAt: shop.createdAt.toISOString(),
      distanceKm,
      products,
      availableProductCount: availableProducts.length,
      startingPriceMinor,
    };
  }
}
