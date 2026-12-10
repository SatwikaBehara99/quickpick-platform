import {
  CitySummary,
  OrderSummary,
  ProductSummary,
  ShopSummary,
  UserRole,
  UserSummary,
} from '@quickpick/shared-types';
import * as Location from 'expo-location';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import {
  cancelCustomerOrder,
  createCustomerOrder,
  fetchCities,
  fetchMe,
  fetchMyOrders,
  loginUser,
  MobileApiError,
  registerCustomer,
} from '../lib/api';
import {
  applyAddToCart,
  applyUpdateCartQuantity,
  computeCartTotals,
  MobileCartItem,
} from '../lib/cart-helpers';
import { MOBILE_PICKUP_SLOTS, MobilePickupSlot } from '../lib/format';
import { getSecureItem, removeSecureItem, setSecureItem } from '../lib/storage';

export type GeoStatus = 'idle' | 'locating' | 'granted' | 'denied';

interface ShopConflictState {
  existingShopName: string;
  incomingProduct: ProductSummary;
  incomingShop: ShopSummary;
}

const TOKEN_KEY = 'quickpick_mobile_access_token';
const RECENT_SEARCHES_KEY = 'quickpick_mobile_recent_searches';

interface MobileAppContextValue {
  // Cities & Geolocation
  cities: CitySummary[];
  citiesLoading: boolean;
  citiesError: string | null;
  reloadCities: () => Promise<void>;
  selectedCity: CitySummary | null;
  selectCityById: (cityId: string) => void;
  activeCoordinates: { latitude: number; longitude: number; source: 'city' | 'device' } | null;
  geoStatus: GeoStatus;
  geoMessage: string | null;
  requestDeviceLocation: () => Promise<void>;

  // Auth & Persistent Secure Session
  authUser: UserSummary | null;
  authToken: string | null;
  authLoading: boolean;
  signIn: (email: string, password: string) => Promise<UserSummary>;
  registerAccount: (fullName: string, email: string, password: string) => Promise<UserSummary>;
  signOut: () => Promise<void>;

  // Search Handoff & History
  activeSearchQuery: string;
  setActiveSearchQuery: (q: string) => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;

  // Cart & Pay-at-Pickup Checkout
  cartItems: MobileCartItem[];
  cartCount: number;
  cartSubtotalMinor: number;
  cartFeedback: string | null;
  clearCartFeedback: () => void;
  shopConflict: ShopConflictState | null;
  confirmSwitchShop: () => void;
  dismissShopConflict: () => void;
  addToCart: (product: ProductSummary, shop: ShopSummary) => boolean;
  updateItemQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  selectedPickupSlot: MobilePickupSlot;
  selectPickupSlotById: (slotId: string) => void;
  pickupNotes: string;
  setPickupNotes: (notes: string) => void;
  submitPreOrder: () => Promise<OrderSummary>;
  cancelOrder: (orderId: string) => Promise<OrderSummary>;

  // Orders & Status Tracking
  orders: OrderSummary[];
  ordersLoading: boolean;
  ordersError: string | null;
  refreshOrders: () => Promise<void>;
  lastCreatedOrder: OrderSummary | null;
}

const MobileAppContext = createContext<MobileAppContextValue | null>(null);

export function MobileAppProvider({ children }: { children: React.ReactNode }) {
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState<string | null>(null);
  const [selectedCityId, setSelectedCityId] = useState('bengaluru');

  const [deviceCoords, setDeviceCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<UserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const [cartItems, setCartItems] = useState<MobileCartItem[]>([]);
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const [shopConflict, setShopConflict] = useState<ShopConflictState | null>(null);
  const [selectedPickupSlot, setSelectedPickupSlot] = useState<MobilePickupSlot>(
    MOBILE_PICKUP_SLOTS[0],
  );
  const [pickupNotes, setPickupNotes] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderSummary | null>(null);

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const reloadCities = useCallback(async () => {
    setCitiesLoading(true);
    setCitiesError(null);
    try {
      const list = await fetchCities();
      setCities(list);
      if (list.length > 0) {
        setSelectedCityId((prev) => (list.some((c) => c.id === prev) ? prev : list[0].id));
      }
    } catch (err) {
      setCitiesError(err instanceof Error ? err.message : 'Unable to reach Quick Pick API.');
    } finally {
      setCitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadCities();
  }, [reloadCities]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const storedSearches = await getSecureItem(RECENT_SEARCHES_KEY);
        if (storedSearches && active) {
          const parsed = JSON.parse(storedSearches) as unknown;
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.filter((item): item is string => typeof item === 'string'));
          }
        }
      } catch {
        // ignore invalid recent searches
      }

      const token = await getSecureItem(TOKEN_KEY);
      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }
      try {
        const me = await fetchMe(token);
        if (me.role !== UserRole.CUSTOMER) {
          await removeSecureItem(TOKEN_KEY);
          return;
        }
        if (active) {
          setAuthToken(token);
          setAuthUser(me);
        }
      } catch (err) {
        // Clear stored token only on explicit auth/role rejection; preserve session during transient offline starts
        if (
          err instanceof MobileApiError &&
          (err.statusCode === 401 || err.statusCode === 403)
        ) {
          await removeSecureItem(TOKEN_KEY);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!authToken || authUser?.role !== UserRole.CUSTOMER) {
      setOrders([]);
      return;
    }
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const data = await fetchMyOrders(authToken);
      setOrders(data);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to fetch order history.');
    } finally {
      setOrdersLoading(false);
    }
  }, [authToken, authUser?.role]);

  useEffect(() => {
    void refreshOrders();
  }, [refreshOrders]);

  const signIn = useCallback(async (email: string, password: string): Promise<UserSummary> => {
    const res = await loginUser(email.trim(), password);
    setAuthToken(res.accessToken);
    setAuthUser(res.user);
    await setSecureItem(TOKEN_KEY, res.accessToken);
    return res.user;
  }, []);

  const registerAccount = useCallback(
    async (fullName: string, email: string, password: string): Promise<UserSummary> => {
      const res = await registerCustomer(fullName.trim(), email.trim(), password);
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      await setSecureItem(TOKEN_KEY, res.accessToken);
      return res.user;
    },
    [],
  );

  const signOut = useCallback(async () => {
    setAuthToken(null);
    setAuthUser(null);
    setOrders([]);
    setLastCreatedOrder(null);
    await removeSecureItem(TOKEN_KEY);
  }, []);

  const selectedCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) ?? cities[0] ?? null,
    [cities, selectedCityId],
  );

  const selectCityById = useCallback(
    (cityId: string) => {
      const found = cities.find((c) => c.id === cityId);
      if (found) {
        setSelectedCityId(found.id);
        setDeviceCoords(null);
        setGeoStatus('idle');
        setGeoMessage(`Centered on ${found.name}`);
      }
    },
    [cities],
  );

  const requestDeviceLocation = useCallback(async () => {
    setGeoStatus('locating');
    setGeoMessage('Requesting location permission...');
    try {
      if (Platform.OS !== 'web') {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          setGeoStatus('denied');
          setGeoMessage(`Device GPS is turned off — using ${selectedCity?.name ?? 'city'} center`);
          return;
        }
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGeoStatus('denied');
        setGeoMessage(`Location denied — using ${selectedCity?.name ?? 'city'} center`);
        return;
      }

      const gpsTimeout = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), 8000),
      );
      let pos = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        gpsTimeout,
      ]);

      if (!pos && Platform.OS !== 'web') {
        pos = await Location.getLastKnownPositionAsync();
      }

      if (!pos) {
        setGeoStatus('denied');
        setGeoMessage(`GPS timed out — using ${selectedCity?.name ?? 'city'} center`);
        return;
      }

      setDeviceCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      setGeoStatus('granted');
      setGeoMessage(
        `Using GPS (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
      );
    } catch {
      setGeoStatus('denied');
      setGeoMessage(`GPS unavailable — using ${selectedCity?.name ?? 'city'} center`);
    }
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

  const addRecentSearch = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const next = [
        trimmed,
        ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 5);
      void setSecureItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    void removeSecureItem(RECENT_SEARCHES_KEY);
  }, []);

  const addToCart = useCallback(
    (product: ProductSummary, shop: ShopSummary): boolean => {
      setCartFeedback(null);
      const outcome = applyAddToCart(cartItems, product, shop);
      if (outcome.kind === 'added') {
        setCartItems(outcome.items);
        setCartFeedback(`Added ${product.name} to cart.`);
        return true;
      }
      if (outcome.kind === 'shop_conflict') {
        setShopConflict({
          existingShopName: outcome.existingShopName,
          incomingProduct: product,
          incomingShop: shop,
        });
        return false;
      }
      setCartFeedback(outcome.reason);
      return false;
    },
    [cartItems],
  );

  const confirmSwitchShop = useCallback(() => {
    if (!shopConflict) return;
    const outcome = applyAddToCart([], shopConflict.incomingProduct, shopConflict.incomingShop);
    if (outcome.kind === 'added') {
      setCartItems(outcome.items);
      setCartFeedback(`Switched cart to ${shopConflict.incomingShop.name}.`);
    }
    setShopConflict(null);
  }, [shopConflict]);

  const dismissShopConflict = useCallback(() => {
    setShopConflict(null);
  }, []);

  const updateItemQuantity = useCallback((productId: string, delta: number) => {
    setCartItems((prev) => applyUpdateCartQuantity(prev, productId, delta));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setPickupNotes('');
  }, []);

  const selectPickupSlotById = useCallback((slotId: string) => {
    const found = MOBILE_PICKUP_SLOTS.find((slot) => slot.id === slotId);
    if (found) {
      setSelectedPickupSlot(found);
    }
  }, []);

  const submitPreOrder = useCallback(async (): Promise<OrderSummary> => {
    if (!authToken || !authUser) {
      throw new Error('Please sign in to place your pickup pre-order.');
    }
    if (authUser.role !== UserRole.CUSTOMER) {
      throw new Error('Customer account required to place pre-orders.');
    }
    if (cartItems.length === 0) {
      throw new Error('Your cart is empty.');
    }

    const order = await createCustomerOrder(authToken, {
      shopId: cartItems[0].shop.id,
      items: cartItems.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
      })),
      pickupWindowLabel: selectedPickupSlot.label,
      pickupOffsetMinutes: selectedPickupSlot.offsetMinutes,
      notes: pickupNotes.trim() || undefined,
    });

    setLastCreatedOrder(order);
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    setCartItems([]);
    setPickupNotes('');
    return order;
  }, [authToken, authUser, cartItems, pickupNotes, selectedPickupSlot]);

  const cancelOrder = useCallback(
    async (orderId: string): Promise<OrderSummary> => {
      if (!authToken || !authUser) {
        throw new Error('Please sign in to cancel an order.');
      }
      const cancelled = await cancelCustomerOrder(authToken, orderId);
      setOrders((prev) => prev.map((o) => (o.id === cancelled.id ? cancelled : o)));
      setLastCreatedOrder((prev) => (prev?.id === cancelled.id ? cancelled : prev));
      return cancelled;
    },
    [authToken, authUser],
  );

  const { itemCount: cartCount, subtotalMinor: cartSubtotalMinor } = useMemo(
    () => computeCartTotals(cartItems),
    [cartItems],
  );

  const value = useMemo(
    () => ({
      cities,
      citiesLoading,
      citiesError,
      reloadCities,
      selectedCity,
      selectCityById,
      activeCoordinates,
      geoStatus,
      geoMessage,
      requestDeviceLocation,
      authUser,
      authToken,
      authLoading,
      signIn,
      registerAccount,
      signOut,
      activeSearchQuery,
      setActiveSearchQuery,
      recentSearches,
      addRecentSearch,
      clearRecentSearches,
      cartItems,
      cartCount,
      cartSubtotalMinor,
      cartFeedback,
      clearCartFeedback: () => setCartFeedback(null),
      shopConflict,
      confirmSwitchShop,
      dismissShopConflict,
      addToCart,
      updateItemQuantity,
      clearCart,
      selectedPickupSlot,
      selectPickupSlotById,
      pickupNotes,
      setPickupNotes,
      submitPreOrder,
      cancelOrder,
      orders,
      ordersLoading,
      ordersError,
      refreshOrders,
      lastCreatedOrder,
    }),
    [
      activeCoordinates,
      activeSearchQuery,
      addRecentSearch,
      addToCart,
      authLoading,
      authToken,
      authUser,
      cancelOrder,
      cartCount,
      cartFeedback,
      cartItems,
      cartSubtotalMinor,
      cities,
      citiesError,
      citiesLoading,
      clearCart,
      clearRecentSearches,
      confirmSwitchShop,
      dismissShopConflict,
      geoMessage,
      geoStatus,
      lastCreatedOrder,
      orders,
      ordersError,
      ordersLoading,
      pickupNotes,
      recentSearches,
      refreshOrders,
      registerAccount,
      reloadCities,
      requestDeviceLocation,
      selectCityById,
      selectPickupSlotById,
      selectedCity,
      selectedPickupSlot,
      shopConflict,
      signIn,
      signOut,
      submitPreOrder,
      updateItemQuantity,
    ],
  );

  return <MobileAppContext.Provider value={value}>{children}</MobileAppContext.Provider>;
}

export function useMobileApp(): MobileAppContextValue {
  const ctx = useContext(MobileAppContext);
  if (!ctx) {
    throw new Error('useMobileApp must be used inside MobileAppProvider');
  }
  return ctx;
}
