import { ShopStatus } from '@quickpick/shared-types';

export interface CityOption {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  neighborhoods: string[];
}

export interface DemoProduct {
  id: string;
  shopId: string;
  name: string;
  category: string;
  description: string;
  priceMinor: number;
  currency: 'INR';
  stockCount: number;
  isAvailable: boolean;
  unitLabel: string;
  badge?: string;
}

export interface DemoShop {
  id: string;
  name: string;
  cityId: string;
  neighborhood: string;
  category: ShopCategory;
  tagline: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ShopStatus;
  isOpen: boolean;
  rating: number;
  reviewCount: number;
  prepMinutesMin: number;
  prepMinutesMax: number;
  openHours: string;
  pickupInstructions: string;
  accentGradient: string;
  products: DemoProduct[];
}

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
  badge?: string;
}

export interface CartItem {
  product: DemoProduct;
  shopId: string;
  shopName: string;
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

export interface DemoOrderConfirmation {
  demoOrderNumber: string;
  demoPickupCode: string;
  shopId: string;
  shopName: string;
  shopAddress: string;
  pickupInstructions: string;
  pickupSlot: PickupSlot;
  notes: string;
  items: CartItem[];
  totalMinor: number;
  createdAtIso: string;
}
