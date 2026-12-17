import { ProductSummary } from '@quickpick/shared-types';

export type ShopCategory =
  | 'All'
  | 'Food & Tiffins'
  | 'Sweets & Snacks'
  | 'Bakery'
  | 'Grocery'
  | 'Pharmacy'
  | 'Stationery & Daily Needs'
  | 'Coffee'
  | 'Produce'
  | 'Specialty';

export interface PickupSlot {
  id: string;
  label: string;
  windowText: string;
  offsetMinutes: number;
  badge?: string;
}

export interface CartItem {
  product: ProductSummary;
  shopId: string;
  shopName: string;
  shopNeighborhood: string;
  quantity: number;
  requestedLabel?: string;
  sourceDraftIds?: string[];
}

export interface CustomCartItem {
  id: string;
  shopId: string;
  shopName: string;
  shopNeighborhood: string;
  customText: string;
  quantity: number;
  requestedQuantityText?: string;
  varietyOptions?: ProductSummary[];
  sourceDraftId?: string;
}

export interface ShoppingListDraftItem {
  id: string;
  rawText: string;
  normalizedName: string;
  shopHint?: string | null;
  quantity: number;
  unit: string | null;
  attributes: string | null;
  orderQuantity: number;
  matchedProduct?: ProductSummary;
  matchedShopId?: string;
  matchedShopName?: string;
  matchedShopNeighborhood?: string;
}

export interface AiParsedIntent {
  rawQuery: string;
  keywords: string[];
  detectedCategory: ShopCategory | null;
  maxPriceMinor: number | null;
  openOnly: boolean;
  fastPrepOnly: boolean;
}
