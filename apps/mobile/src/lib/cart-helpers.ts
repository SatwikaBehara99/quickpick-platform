import { ProductSummary, ShopSummary } from '@quickpick/shared-types';

export interface MobileCartItem {
  product: ProductSummary;
  shop: ShopSummary;
  quantity: number;
}

export type AddCartOutcome =
  | { kind: 'added'; items: MobileCartItem[] }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'shop_conflict'; existingShopName: string };

/**
 * Pure helper validating availability, positive stock, and single-shop cart rules.
 */
export function applyAddToCart(
  currentItems: MobileCartItem[],
  product: ProductSummary,
  shop: ShopSummary,
): AddCartOutcome {
  if (!shop.isOpen) {
    return {
      kind: 'unavailable',
      reason: `${shop.name} is currently closed for pre-orders.`,
    };
  }
  if (!product.isAvailable || product.stockCount <= 0) {
    return {
      kind: 'unavailable',
      reason: `${product.name} is currently out of stock.`,
    };
  }

  if (currentItems.length > 0 && currentItems[0].shop.id !== shop.id) {
    return {
      kind: 'shop_conflict',
      existingShopName: currentItems[0].shop.name,
    };
  }

  const existing = currentItems.find((item) => item.product.id === product.id);
  if (existing) {
    const nextQty = Math.min(product.stockCount, existing.quantity + 1);
    return {
      kind: 'added',
      items: currentItems.map((item) =>
        item.product.id === product.id ? { ...item, product, quantity: nextQty } : item,
      ),
    };
  }

  return {
    kind: 'added',
    items: [...currentItems, { product, shop, quantity: 1 }],
  };
}

/** Updates cart item quantity clamped strictly to [0, product.stockCount]. */
export function applyUpdateCartQuantity(
  currentItems: MobileCartItem[],
  productId: string,
  delta: number,
): MobileCartItem[] {
  return currentItems
    .map((item) => {
      if (item.product.id !== productId) return item;
      const clamped = Math.min(item.product.stockCount, Math.max(0, item.quantity + delta));
      return { ...item, quantity: clamped };
    })
    .filter((item) => item.quantity > 0);
}

export function computeCartTotals(items: MobileCartItem[]): {
  itemCount: number;
  subtotalMinor: number;
} {
  let itemCount = 0;
  let subtotalMinor = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotalMinor += item.product.priceMinor * item.quantity;
  }
  return { itemCount, subtotalMinor };
}
