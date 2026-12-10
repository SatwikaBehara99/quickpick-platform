'use client';

import {
  CitySummary,
  OrderSummary,
  ProductSummary,
  ShopSummary,
  UserSummary,
} from '@quickpick/shared-types';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { PICKUP_SLOTS } from '@/data/demo-customer-data';
import {
  ApiError,
  createOrder as apiCreateOrder,
  fetchCities,
  fetchMe,
  loginUser,
  registerCustomer,
  registerMerchant,
} from '@/lib/api';
import { CartItem, PickupSlot } from '@/types/customer';

export type GeolocationState = 'idle' | 'locating' | 'granted' | 'denied' | 'unsupported';

interface ShopConflictPrompt {
  existingShopName: string;
  incomingShop: ShopSummary;
  incomingProduct: ProductSummary;
}

const TOKEN_STORAGE_KEY = 'quickpick_access_token';
const RECENT_SEARCHES_KEY = 'quickpick_recent_searches';
const CART_STORAGE_KEY = 'quickpick_web_cart_v1';

interface PersistedCartPayload {
  shopId: string;
  items: CartItem[];
  pickupSlotId?: string;
  pickupNotes?: string;
}

function parsePersistedCart(raw: string | null): {
  items: CartItem[];
  pickupSlotId?: string;
  pickupNotes?: string;
} {
  if (!raw) return { items: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedCartPayload>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
      return { items: [] };
    }
    const firstShopId = parsed.shopId || parsed.items[0]?.shopId;
    if (typeof firstShopId !== 'string' || !firstShopId) {
      return { items: [] };
    }
    const validItems: CartItem[] = [];
    for (const item of parsed.items) {
      if (
        !item ||
        typeof item !== 'object' ||
        !item.product ||
        typeof item.product.id !== 'string' ||
        typeof item.product.priceMinor !== 'number' ||
        typeof item.product.stockCount !== 'number' ||
        item.shopId !== firstShopId ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        continue;
      }
      const clampedQty = Math.min(item.quantity, Math.max(1, item.product.stockCount));
      validItems.push({
        ...item,
        quantity: clampedQty,
      });
    }
    return {
      items: validItems,
      pickupSlotId: typeof parsed.pickupSlotId === 'string' ? parsed.pickupSlotId : undefined,
      pickupNotes: typeof parsed.pickupNotes === 'string' ? parsed.pickupNotes : undefined,
    };
  } catch {
    return { items: [] };
  }
}

interface CustomerStoreContextValue {
  cities: CitySummary[];
  citiesLoading: boolean;
  citiesError: string | null;
  reloadCities: () => void;
  selectedCity: CitySummary | null;
  setSelectedCityById: (cityId: string) => void;
  activeCoordinates: { latitude: number; longitude: number; source: 'city' | 'device' } | null;
  geoState: GeolocationState;
  geoMessage: string | null;
  requestDeviceLocation: () => void;
  recentSearches: string[];
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  authUser: UserSummary | null;
  authToken: string | null;
  authLoading: boolean;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  registerAccount: (fullName: string, email: string, password: string) => Promise<void>;
  registerMerchantAccount: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => void;
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotalMinor: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: ProductSummary, shop: ShopSummary) => void;
  updateItemQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  shopConflict: ShopConflictPrompt | null;
  confirmSwitchShop: () => void;
  dismissShopConflict: () => void;
  selectedPickupSlot: PickupSlot;
  setSelectedPickupSlot: (slot: PickupSlot) => void;
  selectPickupSlotById: (slotId: string) => void;
  pickupNotes: string;
  setPickupNotes: (notes: string) => void;
  lastCreatedOrder: OrderSummary | null;
  submitPreOrder: () => Promise<OrderSummary>;
}

const CustomerStoreContext = createContext<CustomerStoreContextValue | null>(null);

export function CustomerStoreProvider({ children }: { children: React.ReactNode }) {
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState<string | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string>('bengaluru');

  const [deviceCoords, setDeviceCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [geoState, setGeoState] = useState<GeolocationState>('idle');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<UserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [shopConflict, setShopConflict] = useState<ShopConflictPrompt | null>(null);
  const [selectedPickupSlot, setSelectedPickupSlot] = useState<PickupSlot>(PICKUP_SLOTS[0]);
  const [pickupNotes, setPickupNotes] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const restored = parsePersistedCart(window.localStorage.getItem(CART_STORAGE_KEY));
    if (restored.items.length > 0) {
      setCartItems(restored.items);
      if (restored.pickupSlotId) {
        const matched = PICKUP_SLOTS.find((s) => s.id === restored.pickupSlotId);
        if (matched) setSelectedPickupSlot(matched);
      }
      if (restored.pickupNotes) {
        setPickupNotes(restored.pickupNotes);
      }
    } else if (window.localStorage.getItem(CART_STORAGE_KEY)) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    }
    setCartHydrated(true);
  }, []);

  useEffect(() => {
    if (!cartHydrated || typeof window === 'undefined') return;
    if (cartItems.length === 0) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      return;
    }
    const payload: PersistedCartPayload = {
      shopId: cartItems[0].shopId,
      items: cartItems,
      pickupSlotId: selectedPickupSlot.id,
      pickupNotes,
    };
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(payload));
  }, [cartHydrated, cartItems, pickupNotes, selectedPickupSlot.id]);

  const loadCities = useCallback(async () => {
    setCitiesLoading(true);
    setCitiesError(null);
    try {
      const data = await fetchCities();
      setCities(data);
      if (data.length > 0) {
        setSelectedCityId((prev) =>
          data.some((c) => c.id === prev) ? prev : data[0].id,
        );
      }
    } catch (err) {
      setCitiesError(
        err instanceof Error ? err.message : 'Unable to load supported cities from API.',
      );
    } finally {
      setCitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCities();
  }, [loadCities]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((item): item is string => typeof item === 'string'));
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  useEffect(() => {
    const storedToken =
      typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
    if (!storedToken) {
      setAuthLoading(false);
      return;
    }

    fetchMe(storedToken)
      .then((user) => {
        setAuthToken(storedToken);
        setAuthUser(user);
      })
      .catch((err) => {
        // Preserve session on temporary server/network outages; clear only on 401/403 auth failure
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
          setAuthToken(null);
          setAuthUser(null);
        } else {
          setAuthToken(storedToken);
        }
      })
      .finally(() => {
        setAuthLoading(false);
      });
  }, []);

  const addRecentSearch = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const next = [trimmed, ...prev.filter((q) => q.toLowerCase() !== trimmed.toLowerCase())].slice(
        0,
        5,
      );
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    }
  }, []);

  const selectedCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) ?? cities[0] ?? null,
    [cities, selectedCityId],
  );

  const setSelectedCityById = useCallback(
    (cityId: string) => {
      const found = cities.find((c) => c.id === cityId);
      if (found) {
        setSelectedCityId(found.id);
        setDeviceCoords(null);
        setGeoState('idle');
        setGeoMessage(`Centered on ${found.name}`);
      }
    },
    [cities],
  );

  const requestDeviceLocation = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setGeoState('unsupported');
      setGeoMessage('Device geolocation unavailable; using selected city.');
      return;
    }

    setGeoState('locating');
    setGeoMessage('Locating device...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDeviceCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setGeoState('granted');
        setGeoMessage(
          `Using live location (${position.coords.latitude.toFixed(2)}, ${position.coords.longitude.toFixed(2)})`,
        );
      },
      () => {
        setGeoState('denied');
        setGeoMessage(`Using ${selectedCity?.name ?? 'city'} center`);
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 },
    );
  }, [selectedCity?.name]);

  const activeCoordinates = useMemo(() => {
    if (deviceCoords) {
      return { ...deviceCoords, source: 'device' as const };
    }
    if (selectedCity) {
      return {
        latitude: selectedCity.latitude,
        longitude: selectedCity.longitude,
        source: 'city' as const,
      };
    }
    return null;
  }, [deviceCoords, selectedCity]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await loginUser({ email, password });
    window.localStorage.setItem(TOKEN_STORAGE_KEY, res.accessToken);
    setAuthToken(res.accessToken);
    setAuthUser(res.user);
    setIsAuthModalOpen(false);
  }, []);

  const registerAccount = useCallback(
    async (fullName: string, email: string, password: string) => {
      const res = await registerCustomer({ fullName, email, password });
      window.localStorage.setItem(TOKEN_STORAGE_KEY, res.accessToken);
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      setIsAuthModalOpen(false);
    },
    [],
  );

  const registerMerchantAccount = useCallback(
    async (fullName: string, email: string, password: string) => {
      const res = await registerMerchant({ fullName, email, password });
      window.localStorage.setItem(TOKEN_STORAGE_KEY, res.accessToken);
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      setIsAuthModalOpen(false);
    },
    [],
  );

  const signOut = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    setAuthToken(null);
    setAuthUser(null);
  }, []);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const cartSubtotalMinor = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0),
    [cartItems],
  );

  const addToCart = useCallback(
    (product: ProductSummary, shop: ShopSummary) => {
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
        return [
          ...prev,
          {
            product,
            shopId: shop.id,
            shopName: shop.name,
            shopNeighborhood: shop.neighborhood,
            quantity: 1,
          },
        ];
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
        shopNeighborhood: shopConflict.incomingShop.neighborhood,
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
    setPickupNotes('');
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    }
  }, []);

  const selectPickupSlotById = useCallback((slotId: string) => {
    const slot = PICKUP_SLOTS.find((s) => s.id === slotId);
    if (slot) setSelectedPickupSlot(slot);
  }, []);

  const submitPreOrder = useCallback(async (): Promise<OrderSummary> => {
    if (!authToken) {
      throw new Error('Please sign in with a customer account to place a pre-order.');
    }
    if (cartItems.length === 0) {
      throw new Error('Your pickup cart is empty.');
    }

    const shopId = cartItems[0].shopId;
    try {
      const order = await apiCreateOrder(authToken, {
        shopId,
        items: cartItems.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
        pickupWindowLabel: `${selectedPickupSlot.label} (${selectedPickupSlot.windowText})`,
        pickupOffsetMinutes: selectedPickupSlot.offsetMinutes,
        notes: pickupNotes.trim() || undefined,
      });

      setLastCreatedOrder(order);
      setCartItems([]);
      setPickupNotes('');
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(CART_STORAGE_KEY);
      }
      setIsCartOpen(false);
      return order;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        signOut();
        throw new Error('Your session has expired. Please sign in again to place your order.');
      }
      throw err;
    }
  }, [authToken, cartItems, pickupNotes, selectedPickupSlot, signOut]);

  const value: CustomerStoreContextValue = {
    cities,
    citiesLoading,
    citiesError,
    reloadCities: () => void loadCities(),
    selectedCity,
    setSelectedCityById,
    activeCoordinates,
    geoState,
    geoMessage,
    requestDeviceLocation,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    authUser,
    authToken,
    authLoading,
    isAuthModalOpen,
    openAuthModal: () => setIsAuthModalOpen(true),
    closeAuthModal: () => setIsAuthModalOpen(false),
    signIn,
    registerAccount,
    registerMerchantAccount,
    signOut,
    cartItems,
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
    selectPickupSlotById,
    pickupNotes,
    setPickupNotes,
    lastCreatedOrder,
    submitPreOrder,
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
