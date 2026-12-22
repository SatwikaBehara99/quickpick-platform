import { OrderStatus, ProductModerationStatus, ShopStatus } from '@quickpick/shared-types';

export function formatPriceMinor(amountMinor: number, currency = 'INR'): string {
  const major = amountMinor / 100;
  if (currency === 'INR') {
    return Number.isInteger(major) ? `₹${major}` : `₹${major.toFixed(2)}`;
  }
  return `${currency} ${major.toFixed(2)}`;
}

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'warning' | 'brand' | 'success' | 'danger' | 'neutral' }
> = {
  [OrderStatus.PENDING]: { label: 'Waiting for Acceptance', tone: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Accepted', tone: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', tone: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', tone: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', tone: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', tone: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', tone: 'danger' },
};

export const SHOP_STATUS_META: Record<
  ShopStatus,
  { label: string; tone: 'warning' | 'brand' | 'success' | 'danger' }
> = {
  [ShopStatus.APPROVED]: { label: 'Approved Shop', tone: 'success' },
  [ShopStatus.PENDING_APPROVAL]: { label: 'Pending Admin Approval', tone: 'warning' },
  [ShopStatus.SUSPENDED]: { label: 'Suspended by Admin', tone: 'danger' },
  [ShopStatus.REJECTED]: { label: 'Application Rejected', tone: 'danger' },
};

export const PRODUCT_MODERATION_META: Record<
  ProductModerationStatus,
  { label: string; tone: 'warning' | 'success' | 'danger' }
> = {
  [ProductModerationStatus.APPROVED]: { label: 'Approved', tone: 'success' },
  [ProductModerationStatus.PENDING]: { label: 'Pending Review', tone: 'warning' },
  [ProductModerationStatus.REJECTED]: { label: 'Rejected by Admin', tone: 'danger' },
};

export const MERCHANT_ORDER_FILTERS: Array<{ label: string; value: 'ALL' | OrderStatus }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Pending', value: OrderStatus.PENDING },
  { label: 'Confirmed', value: OrderStatus.CONFIRMED },
  { label: 'Preparing', value: OrderStatus.PREPARING },
  { label: 'Ready', value: OrderStatus.READY_FOR_PICKUP },
  { label: 'Completed', value: OrderStatus.PICKED_UP },
  { label: 'Rejected', value: OrderStatus.REJECTED },
];

export interface ProductEditorInput {
  name: string;
  category: string;
  description: string;
  priceRupees: string;
  stockCount: string;
  unitLabel: string;
  badge: string;
  imageUrl: string;
  isAvailable: boolean;
}

export interface ValidatedProductPayload {
  name: string;
  category: string;
  description?: string;
  priceMinor: number;
  stockCount: number;
  unitLabel?: string;
  badge?: string;
  imageUrl?: string;
  isAvailable: boolean;
}

/**
 * Validates merchant product editor form fields against backend CreateProductDto / UpdateProductDto rules.
 */
export function validateProductEditorInput(
  input: ProductEditorInput,
): { valid: true; payload: ValidatedProductPayload } | { valid: false; error: string } {
  const name = input.name.trim();
  const category = input.category.trim();
  if (name.length < 2) {
    return { valid: false, error: 'Product name must be at least 2 characters.' };
  }
  if (!category) {
    return { valid: false, error: 'Category is required.' };
  }

  const parsedRupees = Number(input.priceRupees.trim());
  if (!Number.isFinite(parsedRupees) || parsedRupees < 1) {
    return { valid: false, error: 'Price must be at least ₹1.' };
  }
  const priceMinor = Math.round(parsedRupees * 100);
  if (priceMinor < 100) {
    return { valid: false, error: 'Price must be at least ₹1 (100 paise).' };
  }

  const stockRaw = Number(input.stockCount.trim());
  if (!Number.isInteger(stockRaw) || stockRaw < 0) {
    return { valid: false, error: 'Stock quantity must be a whole number (0 or higher).' };
  }

  const description = input.description.trim();
  const unitLabel = input.unitLabel.trim();
  const badge = input.badge.trim();
  const imageUrl = input.imageUrl.trim();
  if (imageUrl.length > 500) {
    return { valid: false, error: 'Image URL must be 500 characters or fewer.' };
  }
  if (imageUrl && !/^https?:\/\/.+/i.test(imageUrl)) {
    return { valid: false, error: 'Image URL must start with http:// or https://.' };
  }

  return {
    valid: true,
    payload: {
      name,
      category,
      description: description || undefined,
      priceMinor,
      stockCount: stockRaw,
      unitLabel: unitLabel || undefined,
      badge: badge || undefined,
      imageUrl: imageUrl || undefined,
      isAvailable: input.isAvailable,
    },
  };
}
