'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { DEMO_CITIES, DEMO_SHOPS, PICKUP_SLOTS } from '@/data/demo-customer-data';
import {
  CartItem,
  CityOption,
  DemoOrderConfirmation,
  DemoProduct,
  DemoShop,
  PickupSlot,
} from '@/types/customer';

export type GeolocationState = 'idle' | 'locating' | 'granted' | 'denied' | 'unsupported';

interface ShopConflictPrompt {
  existingShopName: string;
  incomingShop: DemoShop;
  incomingProduct: DemoProduct;
}

interface CustomerStoreContextValue {
  selectedCity: CityOption;
  setSelectedCityById: (cityId: string) => void;
  activeCoordinates: { latitude: number; longitude: number; source: 'city' | 'device' };
  geoState: GeolocationState;
  geoMessage: string | null;
  requestDeviceLocation: () => void;
  cartItems: CartItem[];
  cartShop: DemoShop | null;
  cartCount: number;
  cartSubtotalMinor: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: DemoProduct, shop: DemoShop) => void;
  updateItemQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  shopConflict: ShopConflictPrompt | null;
  confirmSwitchShop: () => void;
  dismissShopConflict: () => void;
  selectedPickupSlot: PickupSlot;
  setSelectedPickupSlot: (slot: PickupSlot) => void;
  pickupNotes: string;
  setPickupNotes: (notes: string) => void;
  lastDemoOrder: DemoOrderConfirmation | null;
  createDemoOrderPreview: () => DemoOrderConfirmation | null;
}

const CustomerStoreContext = createContext<CustomerStoreContextValue | null>(null);

export function CustomerStoreProvider({ children }: { children: React.ReactNode }) {
  const [selectedCity, setSelectedCity] = useState<CityOption>(DEMO_CITIES[0]);
  const [deviceCoords, setDeviceCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [geoState, setGeoState] = useState<GeolocationState>('idle');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [shopConflict, setShopConflict] = useState<ShopConflictPrompt | null>(null);
  const [selectedPickupSlot, setSelectedPickupSlot] = useState<PickupSlot>(PICKUP_SLOTS[0]);
  const [pickupNotes, setPickupNotes] = useState('');
  const [lastDemoOrder, setLastDemoOrder] = useState<DemoOrderConfirmation | null>(null);

  const setSelectedCityById = useCallback((cityId: string) => {
    const found = DEMO_CITIES.find((c) => c.id === cityId);
    if (found) {
      setSelectedCity(found);
      setDeviceCoords(null);
      setGeoState('idle');
      setGeoMessage(`Showing demo shops centered in ${found.name}.`);
    }
  }, []);

  const requestDeviceLocation = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setGeoState('unsupported');
      setGeoMessage('Device geolocation is unavailable in this browser. Using selected city center.');
      return;
    }

    setGeoState('locating');
    setGeoMessage('Requesting device location permission...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDeviceCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setGeoState('granted');
        setGeoMessage(
          `Using live device coordinates (${position.coords.latitude.toFixed(3)}, ${position.coords.longitude.toFixed(3)}).`,
        );
      },
      () => {
        setGeoState('denied');
        setGeoMessage(
          `Location permission was declined. Showing distances from ${selectedCity.name} city center.`,
        );
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 },
    );
  }, [selectedCity.name]);

  const activeCoordinates = useMemo(() => {
    if (deviceCoords) {
      return { ...deviceCoords, source: 'device' as const };
    }
    return {
      latitude: selectedCity.latitude,
      longitude: selectedCity.longitude,
      source: 'city' as const,
    };
  }, [deviceCoords, selectedCity]);

  const cartShop = useMemo(() => {
    const shopId = cartItems[0]?.shopId;
    return shopId ? (DEMO_SHOPS.find((s) => s.id === shopId) ?? null) : null;
  }, [cartItems]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const cartSubtotalMinor = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0),
    [cartItems],
  );

  const addToCart = useCallback(
    (product: DemoProduct, shop: DemoShop) => {
      if (!product.isAvailable || product.stockCount <= 0) return;

      const activeShopId = cartItems[0]?.shopId;
      if (activeShopId && activeShopId !== shop.id) {
        setShopConflict({
          existingShopName: cartItems[0].shopName,
          incomingShop: shop,
          incomingProduct: product,
        });
        return;
      }

      setCartItems((prev) => {
        const existing = prev.find((i) => i.product.id === product.id);
        if (existing) {
          const nextQty = Math.min(existing.quantity + 1, product.stockCount);
          return prev.map((i) =>
            i.product.id === product.id ? { ...i, quantity: nextQty } : i,
          );
        }
        return [...prev, { product, shopId: shop.id, shopName: shop.name, quantity: 1 }];
      });
    },
    [cartItems],
  );

  const confirmSwitchShop = useCallback(() => {
    if (!shopConflict) return;
    setCartItems([
      {
        product: shopConflict.incomingProduct,
        shopId: shopConflict.incomingShop.id,
        shopName: shopConflict.incomingShop.name,
        quantity: 1,
      },
    ]);
    setShopConflict(null);
    setIsCartOpen(true);
  }, [shopConflict]);

  const dismissShopConflict = useCallback(() => {
    setShopConflict(null);
  }, []);

  const updateItemQuantity = useCallback((productId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Math.min(item.quantity + delta, item.product.stockCount);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const createDemoOrderPreview = useCallback((): DemoOrderConfirmation | null => {
    if (cartItems.length === 0 || !cartShop) return null;

    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const confirmation: DemoOrderConfirmation = {
      demoOrderNumber: `QP-DEMO-${randomDigits}`,
      demoPickupCode: `${randomDigits}`,
      shopId: cartShop.id,
      shopName: cartShop.name,
      shopAddress: cartShop.address,
      pickupInstructions: cartShop.pickupInstructions,
      pickupSlot: selectedPickupSlot,
      notes: pickupNotes.trim(),
      items: cartItems,
      totalMinor: cartSubtotalMinor,
      createdAtIso: new Date().toISOString(),
    };

    setLastDemoOrder(confirmation);
    setCartItems([]);
    setPickupNotes('');
    setIsCartOpen(false);
    return confirmation;
  }, [cartItems, cartShop, cartSubtotalMinor, pickupNotes, selectedPickupSlot]);

  const value: CustomerStoreContextValue = {
    selectedCity,
    setSelectedCityById,
    activeCoordinates,
    geoState,
    geoMessage,
    requestDeviceLocation,
    cartItems,
    cartShop,
    cartCount,
    cartSubtotalMinor,
    isCartOpen,
    openCart: () => setIsCartOpen(true),
    closeCart: () => setIsCartOpen(false),
    addToCart,
    updateItemQuantity,
    clearCart,
    shopConflict,
    confirmSwitchShop,
    dismissShopConflict,
    selectedPickupSlot,
    setSelectedPickupSlot,
    pickupNotes,
    setPickupNotes,
    lastDemoOrder,
    createDemoOrderPreview,
  };

  return <CustomerStoreContext.Provider value={value}>{children}</CustomerStoreContext.Provider>;
}

export function useCustomerStore() {
  const ctx = useContext(CustomerStoreContext);
  if (!ctx) {
    throw new Error('useCustomerStore must be used inside CustomerStoreProvider');
  }
  return ctx;
}
