import { ProductSummary } from '@quickpick/shared-types';

export type ShopCategory =
  | 'All'
  | 'Bakery'
  | 'Coffee'
  | 'Grocery'
  | 'Pharmacy'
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
}

export interface AiParsedIntent {
  rawQuery: string;
  keywords: string[];
  detectedCategory: ShopCategory | null;
  maxPriceMinor: number | null;
  openOnly: boolean;
  fastPrepOnly: boolean;
}
