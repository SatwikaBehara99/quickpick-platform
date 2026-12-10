import { Injectable } from '@nestjs/common';
import {
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
  ShopSummary,
  SmartSearchIntent,
  SmartSearchProductMatch,
  SmartSearchResponse,
  SmartSearchShopMatch,
} from '@quickpick/shared-types';
import { calculateHaversineDistanceKm } from '../../common/utils/geo.util';
import { PrismaService } from '../../database/prisma.service';
import {
  CityContextItem,
  parseDeterministicIntent,
} from './deterministic-intent.util';
import { SmartSearchDto } from './dto/smart-search.dto';
import {
  GeminiIntentService,
  GeminiUnavailableError,
} from './gemini-intent.service';

@Injectable()
export class AiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geminiIntentService: GeminiIntentService,
  ) {}

  /** Extracts natural-language intent via Gemini (or safe deterministic fallback) and queries real PostgreSQL inventory. */
  async smartSearch(dto: SmartSearchDto): Promise<SmartSearchResponse> {
    const rawQuery = dto.query.trim();
    const cities = await this.prisma.city.findMany({
      orderBy: { name: 'asc' },
    });
    const cityContext: CityContextItem[] = cities.map((c) => ({
      id: c.id,
      name: c.name,
      neighborhoods: c.neighborhoods,
    }));

    let intent: SmartSearchIntent;
    let source: 'gemini' | 'fallback' = 'gemini';
    let aiAvailable = true;
    let notice: string | null = null;
    let model: string | null = null;

    try {
      const geminiResult = await this.geminiIntentService.extractIntent(
        rawQuery,
        cityContext,
      );
      intent = geminiResult.intent;
      model = geminiResult.model;
    } catch (err) {
      source = 'fallback';
      aiAvailable = false;
      model = null;
      intent = parseDeterministicIntent(rawQuery, cityContext);
      notice = this.buildFallbackNotice(err);
    }

    // Apply explicit UI filter overrides cleanly without inventing fields
    const effectiveCategory =
      dto.category && dto.category !== 'All' ? dto.category : intent.category;
    const effectiveOpenOnly = Boolean(dto.openOnly || intent.openOnly);
    const effectiveRadiusKm = dto.allCities
      ? null
      : (dto.radiusKm ?? intent.radiusKm ?? null);
    const requestedItems = (intent.requestedItems ?? []).filter(
      (item) => item.trim().length > 0,
    );
    const isMultiProductQuery = requestedItems.length >= 2;

    const isGenericNearMe =
      !intent.locationPreference ||
      /^(near me|nearby|around me|near my location)$/i.test(
        intent.locationPreference.trim(),
      );
    const hasExplicitUnlistedCity =
      intent.cityId === null &&
      (intent.cityName !== null || !isGenericNearMe);
    const unlistedPlaceName = intent.cityName ?? intent.locationPreference;
    const effectiveCityId = hasExplicitUnlistedCity
      ? null
      : intent.cityId ?? (dto.cityId && dto.cityId !== 'all' ? dto.cityId : null);

    // Unlisted city (e.g., "Vizianagaram") -> honest zero matches without inventing city data
    if (hasExplicitUnlistedCity && unlistedPlaceName) {
      const availableCityNames = cities.map((c) => c.name).join(', ');
      return {
        query: rawQuery,
        source,
        aiAvailable,
        notice,
        model,
        intent: {
          ...intent,
          cityName: unlistedPlaceName,
          needsClarification: true,
          clarificationPrompt: `We don't have active Quick Pick stores in ${unlistedPlaceName} yet. Available cities: ${availableCityNames}.`,
        },
        shops: [],
        products: [],
        totalMatchedShops: 0,
        totalMatchedProducts: 0,
      };
    }

    // Too ambiguous to query meaningfully -> ask for clarification without misleading matches
    if (intent.needsClarification && !intent.productQuery && !effectiveCategory) {
      return {
        query: rawQuery,
        source,
        aiAvailable,
        notice,
        model,
        intent,
        shops: [],
        products: [],
        totalMatchedShops: 0,
        totalMatchedProducts: 0,
      };
    }

    const shopWhere: Record<string, unknown> = {
      status: ShopStatus.APPROVED,
      owner: { isActive: true },
    };
    if (effectiveCityId) {
      shopWhere.cityId = effectiveCityId;
    }
    if (effectiveOpenOnly) {
      shopWhere.isOpen = true;
    }

    const candidateShops = await this.prisma.shop.findMany({
      where: shopWhere,
      include: {
        city: true,
        products: {
          where: {
            moderationStatus: ProductModerationStatus.APPROVED,
          },
          orderBy: [{ isAvailable: 'desc' }, { name: 'asc' }],
        },
      },
    });

    const refLat =
      dto.lat ??
      cities.find((c) => c.id === effectiveCityId)?.latitude ??
      cities[0]?.latitude ??
      12.9716;
    const refLng =
      dto.lng ??
      cities.find((c) => c.id === effectiveCityId)?.longitude ??
      cities[0]?.longitude ??
      77.5946;

    const queryPhrase = intent.productQuery.toLowerCase();
    const tokens = Array.from(
      new Set([
        ...intent.keywords.map((k) => k.toLowerCase()),
        ...(queryPhrase ? queryPhrase.split(/\s+/).filter((t) => t.length >= 2) : []),
      ]),
    );

    const shopMatches: SmartSearchShopMatch[] = [];
    const productMatches: SmartSearchProductMatch[] = [];

    for (const shop of candidateShops) {
      const distanceKm = calculateHaversineDistanceKm(
        refLat,
        refLng,
        shop.latitude,
        shop.longitude,
      );

      if (effectiveRadiusKm !== null && distanceKm > effectiveRadiusKm) {
        continue;
      }

      const shopProducts = shop.products.map((p) => this.toProductSummary(p));
      const categoryMatchesShop =
        !effectiveCategory ||
        shop.category.toLowerCase() === effectiveCategory.toLowerCase();

      const matchedProducts: ProductSummary[] = [];
      const matchedItemTerms: string[] = [];
      const missingItemTerms: string[] = [];
      let bestProductScore = 0;

      if (isMultiProductQuery) {
        for (const itemTerm of requestedItems) {
          const itemTokens = itemTerm
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length >= 2);
          let foundForTerm = false;

          for (const product of shopProducts) {
            if (!product.isAvailable) continue;
            const scoreInfo = this.scoreProduct(
              product,
              itemTerm.toLowerCase(),
              itemTokens,
              effectiveCategory,
              shop.category,
            );
            if (scoreInfo.score > 0 && product.stockCount > 0) {
              foundForTerm = true;
              const finalScore = scoreInfo.score + 15 + (shop.isOpen ? 10 : 0);
              if (finalScore > bestProductScore) bestProductScore = finalScore;
              if (!matchedProducts.some((p) => p.id === product.id)) {
                matchedProducts.push(product);
              }
            }
          }

          if (foundForTerm) {
            matchedItemTerms.push(itemTerm);
          } else {
            missingItemTerms.push(itemTerm);
          }
        }

        // Strict same-shop rule: do not return partial shops missing any requested item
        if (missingItemTerms.length > 0) {
          continue;
        }

        for (const product of matchedProducts) {
          productMatches.push({
            product,
            shopId: shop.id,
            shopName: shop.name,
            shopNeighborhood: shop.neighborhood,
            shopCityId: shop.cityId,
            shopIsOpen: shop.isOpen,
            distanceKm,
            relevanceScore: Math.max(1, Math.round(bestProductScore)),
            matchReason: `Same-shop bundle match (${matchedItemTerms.join(' + ')})`,
          });
        }
      } else {
        for (const product of shopProducts) {
          if (!product.isAvailable) continue;

          const scoreInfo = this.scoreProduct(
            product,
            queryPhrase,
            tokens,
            effectiveCategory,
            shop.category,
          );

          if (scoreInfo.score > 0 || (!queryPhrase && categoryMatchesShop && product.stockCount > 0)) {
            const finalProductScore =
              scoreInfo.score > 0
                ? scoreInfo.score + (product.stockCount > 0 ? 15 : -15) + (shop.isOpen ? 10 : 0)
                : (categoryMatchesShop ? 25 : 0) + (product.stockCount > 0 ? 15 : 0) + (shop.isOpen ? 10 : 0);

            if (queryPhrase && scoreInfo.score === 0) continue;

            matchedProducts.push(product);
            if (finalProductScore > bestProductScore) {
              bestProductScore = finalProductScore;
            }

            productMatches.push({
              product,
              shopId: shop.id,
              shopName: shop.name,
              shopNeighborhood: shop.neighborhood,
              shopCityId: shop.cityId,
              shopIsOpen: shop.isOpen,
              distanceKm,
              relevanceScore: Math.max(1, Math.round(finalProductScore)),
              matchReason: scoreInfo.reason,
            });
          }
        }
      }

      const shopText = `${shop.name} ${shop.tagline} ${shop.category} ${shop.neighborhood}`.toLowerCase();
      const shopPhraseHit = queryPhrase ? shopText.includes(queryPhrase) : false;
      const shopTokenHits = tokens.filter((t) => shopText.includes(t));

      const hasMatch = isMultiProductQuery
        ? missingItemTerms.length === 0 && matchedProducts.length > 0
        : queryPhrase
          ? matchedProducts.length > 0 || shopPhraseHit || shopTokenHits.length > 0
          : categoryMatchesShop;

      if (!hasMatch) continue;

      let shopScore = bestProductScore;
      const matchReasons: string[] = [];

      if (isMultiProductQuery) {
        shopScore += matchedItemTerms.length * 25;
        matchReasons.push(
          `All ${matchedItemTerms.length} requested items at same shop (${matchedItemTerms.join(' + ')})`,
        );
      } else if (matchedProducts.length > 0) {
        matchReasons.push(
          `${matchedProducts.length} matching in-catalog item${matchedProducts.length === 1 ? '' : 's'}`,
        );
      }
      if (effectiveRadiusKm !== null) {
        matchReasons.push(`Within ${effectiveRadiusKm} km (${distanceKm.toFixed(1)} km away)`);
      }
      if (!isMultiProductQuery && (shopPhraseHit || shopTokenHits.length > 0)) {
        shopScore += shopPhraseHit ? 35 : shopTokenHits.length * 14;
        matchReasons.push('Matches shop profile');
      }
      if (effectiveCategory && categoryMatchesShop) {
        shopScore += 20;
        matchReasons.push(`Category: ${shop.category}`);
      }
      if (shop.isOpen) {
        shopScore += 10;
        matchReasons.push('Open for pickup');
      }
      shopScore += Math.max(0, 12 - Math.min(12, distanceKm));
      shopScore += shop.rating * 2;

      if (
        intent.locationPreference &&
        intent.locationPreference !== 'Near my location' &&
        shop.neighborhood.toLowerCase().includes(intent.locationPreference.toLowerCase())
      ) {
        shopScore += 25;
        matchReasons.push(`In ${shop.neighborhood}`);
      }

      shopMatches.push({
        shop: this.toShopSummary(shop, shopProducts, distanceKm),
        relevanceScore: Math.round(shopScore),
        matchedProducts,
        matchReasons: matchReasons.length > 0 ? matchReasons : ['Matches search criteria'],
        ...(isMultiProductQuery ? { matchedItemTerms, missingItemTerms } : {}),
      });
    }

    shopMatches.sort(
      (a, b) =>
        b.relevanceScore - a.relevanceScore ||
        (a.shop.distanceKm ?? 0) - (b.shop.distanceKm ?? 0),
    );

    productMatches.sort(
      (a, b) =>
        b.relevanceScore - a.relevanceScore ||
        (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
    );

    const noMultiMatchClarification =
      isMultiProductQuery && shopMatches.length === 0
        ? `No single shop${effectiveRadiusKm !== null ? ` within ${effectiveRadiusKm} km` : ''} currently stocks all requested items (${requestedItems.join(', ')}) together in stock. Try widening your radius or searching one item at a time.`
        : null;

    return {
      query: rawQuery,
      source,
      aiAvailable,
      notice,
      model,
      intent: {
        ...intent,
        category: effectiveCategory,
        cityId: effectiveCityId,
        radiusKm: effectiveRadiusKm,
        requestedItems,
        openOnly: effectiveOpenOnly,
        needsClarification: Boolean(intent.needsClarification || noMultiMatchClarification),
        clarificationPrompt: noMultiMatchClarification ?? intent.clarificationPrompt,
      },
      shops: shopMatches,
      products: productMatches.slice(0, 12),
      totalMatchedShops: shopMatches.length,
      totalMatchedProducts: productMatches.length,
    };
  }

  private scoreProduct(
    product: ProductSummary,
    queryPhrase: string,
    tokens: string[],
    effectiveCategory: string | null,
    shopCategory: string,
  ): { score: number; reason: string } {
    const nameLower = product.name.toLowerCase();
    const descLower = (product.description ?? '').toLowerCase();
    const prodCatLower = product.category.toLowerCase();

    let score = 0;
    const reasons: string[] = [];

    if (queryPhrase && nameLower.includes(queryPhrase)) {
      score += 60;
      reasons.push(`Exact match "${product.name}"`);
    } else if (queryPhrase && (descLower.includes(queryPhrase) || prodCatLower.includes(queryPhrase))) {
      score += 32;
      reasons.push(`Matches "${queryPhrase}"`);
    }

    let tokenHits = 0;
    for (const token of tokens) {
      if (nameLower.includes(token)) {
        score += 24;
        tokenHits++;
      } else if (prodCatLower.includes(token) || descLower.includes(token)) {
        score += 12;
        tokenHits++;
      }
    }
    if (tokenHits > 0 && reasons.length === 0) {
      reasons.push(`Matched ${tokenHits} keyword${tokenHits === 1 ? '' : 's'}`);
    }

    if (score > 0 && effectiveCategory && shopCategory.toLowerCase() === effectiveCategory.toLowerCase()) {
      score += 12;
    }

    return {
      score,
      reason: reasons[0] ?? `In ${product.category}`,
    };
  }

  private buildFallbackNotice(err: unknown): string {
    if (err instanceof GeminiUnavailableError) {
      switch (err.reason) {
        case 'missing_api_key':
          return 'Gemini AI is not enabled on this server — showing deterministic Quick Pick smart search results.';
        case 'rate_limit':
          return 'Gemini AI is temporarily busy (rate limit) — showing deterministic smart search results.';
        case 'timeout':
          return 'Gemini AI took too long to respond — showing deterministic smart search results.';
        default:
          return 'Gemini AI is temporarily unavailable — showing deterministic smart search results.';
      }
    }
    return 'Gemini AI is temporarily unavailable — showing deterministic smart search results.';
  }

  private toProductSummary(p: {
    id: string;
    shopId: string;
    name: string;
    category: string;
    description: string | null;
    priceMinor: number;
    currency: string;
    stockCount: number;
    isAvailable: boolean;
    moderationStatus: string;
    unitLabel: string;
    badge: string | null;
    imageUrl: string | null;
  }): ProductSummary {
    return {
      id: p.id,
      shopId: p.shopId,
      name: p.name,
      category: p.category,
      description: p.description,
      priceMinor: p.priceMinor,
      currency: p.currency,
      stockCount: p.stockCount,
      isAvailable: p.isAvailable,
      moderationStatus: p.moderationStatus as ProductModerationStatus,
      unitLabel: p.unitLabel,
      badge: p.badge,
      imageUrl: p.imageUrl,
    };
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
    },
    products: ProductSummary[],
    distanceKm: number,
  ): ShopSummary {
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
