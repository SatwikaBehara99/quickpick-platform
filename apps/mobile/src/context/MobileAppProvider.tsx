import {
  CitySummary,
  NotificationSummary,
  OrderSummary,
  PaymentMethod,
  ProductSummary,
  RequestOtpResponse,
  ScheduleMode,
  ShopSummary,
  UserRole,
  UserSummary,
} from '@quickpick/shared-types';
import { matchCatalogProduct } from '@quickpick/validation';
import * as Location from 'expo-location';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import {
  cancelCustomerOrder,
  createCustomerOrder,
  fetchCities,
  fetchMe,
  fetchMyOrders,
  fetchNotifications,
  fetchShopById,
  loginUser,
  markNotificationRead as apiMarkNotificationRead,
  MobileApiError,
  registerCustomer,
  requestCustomerOtp as apiRequestCustomerOtp,
  simulateOrderDemoPayment,
  updateMyProfile,
  verifyCustomerOtp as apiVerifyCustomerOtp,
} from '../lib/api';
import {
  applyAddToCart,
  applyUpdateCartQuantity,
  computeCartTotals,
  MobileCartItem,
  MobileCustomCartItem,
  MobileShoppingListDraft,
  parsePersistedMobileCart,
  PersistedMobileCartPayload,
  reconcileCartWithLiveShop,
  shouldApplyStartupRevalidation,
} from '../lib/cart-helpers';
import { MOBILE_PICKUP_SLOTS, MobilePickupSlot } from '../lib/format';
import {
  getAppDataItem,
  getSecureItem,
  removeAppDataItem,
  removeSecureItem,
  setAppDataItem,
  setSecureItem,
} from '../lib/storage';

export type GeoStatus = 'idle' | 'locating' | 'granted' | 'denied';

interface ShopConflictState {
  existingShopName: string;
  incomingProduct: ProductSummary;
  incomingShop: ShopSummary;
}

const TOKEN_KEY = 'quickpick_mobile_access_token';
const RECENT_SEARCHES_KEY = 'quickpick_mobile_recent_searches';
const MOBILE_CART_STORAGE_KEY = 'quickpick_mobile_cart_v1';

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
  signIn: (identifier: string, password: string) => Promise<UserSummary>;
  registerAccount: (
    fullName: string,
    email: string,
    password: string,
    phone?: string,
  ) => Promise<UserSummary>;
  requestOtpCode: (identifier: string, fullName?: string) => Promise<RequestOtpResponse>;
  verifyOtpSignIn: (
    identifier: string,
    otp: string,
    fullName?: string,
  ) => Promise<UserSummary>;
  signOut: () => Promise<void>;

  // Search Handoff & History & Shopping List
  activeSearchQuery: string;
  setActiveSearchQuery: (q: string) => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  shoppingList: MobileShoppingListDraft[];
  setShoppingList: React.Dispatch<React.SetStateAction<MobileShoppingListDraft[]>>;
  applyShoppingListToShop: (shop: ShopSummary, drafts: MobileShoppingListDraft[]) => void;

  // Cart, Custom Items, Scheduling & Payments
  cartItems: MobileCartItem[];
  customCartItems: MobileCustomCartItem[];
  cartCount: number;
  cartSubtotalMinor: number;
  cartFeedback: string | null;
  clearCartFeedback: () => void;
  shopConflict: ShopConflictState | null;
  confirmSwitchShop: () => void;
  dismissShopConflict: () => void;
  addToCart: (product: ProductSummary, shop: ShopSummary) => boolean;
  addCustomItemToCart: (
    shop: ShopSummary,
    customText: string,
    quantity?: number,
    requestedQuantityText?: string,
  ) => void;
  removeCustomCartItem: (id: string) => void;
  updateItemQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  scheduleMode: ScheduleMode;
  setScheduleMode: (mode: ScheduleMode) => void;
  requestedTimeIso: string | null;
  setRequestedTimeIso: (iso: string | null) => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (method: PaymentMethod) => void;
  selectedPickupSlot: MobilePickupSlot;
  selectPickupSlotById: (slotId: string) => void;
  pickupNotes: string;
  setPickupNotes: (notes: string) => void;
  submitPreOrder: () => Promise<OrderSummary>;
  cancelOrder: (orderId: string) => Promise<OrderSummary>;
  updateProfile: (payload: {
    fullName?: string;
    phone?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    pincode?: string;
    profileNote?: string;
  }) => Promise<UserSummary>;
  simulateUpiPayment: (orderId: string, outcome: 'APPROVE' | 'FAIL') => Promise<OrderSummary>;

  // Orders & Notifications
  orders: OrderSummary[];
  ordersLoading: boolean;
  ordersError: string | null;
  refreshOrders: () => Promise<void>;
  lastCreatedOrder: OrderSummary | null;
  notifications: NotificationSummary[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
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
  const [customCartItems, setCustomCartItems] = useState<MobileCustomCartItem[]>([]);
  const [shoppingList, setShoppingList] = useState<MobileShoppingListDraft[]>([]);
  const [cartOwnerUserId, setCartOwnerUserId] = useState<string | null>(null);
  const [cartHydrated, setCartHydrated] = useState(false);
  const cartRevisionRef = useRef(0);
  const cartShopIdRef = useRef<string | null>(null);
  const authEpochRef = useRef(0);
  const deferredCartOwnerRef = useRef<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const [shopConflict, setShopConflict] = useState<ShopConflictState | null>(null);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(ScheduleMode.READY_BY);
  const [requestedTimeIso, setRequestedTimeIso] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    PaymentMethod.CASH_AT_SHOP,
  );
  const [selectedPickupSlot, setSelectedPickupSlot] = useState<MobilePickupSlot>(
    MOBILE_PICKUP_SLOTS[0],
  );
  const [pickupNotes, setPickupNotes] = useState('');
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationSummary[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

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
        const storedSearches = await getAppDataItem(RECENT_SEARCHES_KEY);
        if (storedSearches && active) {
          const parsed = JSON.parse(storedSearches) as unknown;
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.filter((item): item is string => typeof item === 'string'));
          }
        }
      } catch {
        // ignore invalid recent searches
      }

      let resolvedUserId: string | null = null;
      let preserveAuthenticatedOffline = false;
      const bootAuthEpoch = authEpochRef.current;
      const token = await getSecureItem(TOKEN_KEY);
      if (token) {
        try {
          const me = await fetchMe(token);
          if (me.role !== UserRole.CUSTOMER) {
            await removeSecureItem(TOKEN_KEY);
          } else if (active) {
            resolvedUserId = me.id;
            setAuthToken(token);
            setAuthUser(me);
          }
        } catch (err) {
          // Clear stored token only on explicit auth/role rejection; preserve session & cart during transient offline starts
          if (
            err instanceof MobileApiError &&
            (err.statusCode === 401 || err.statusCode === 403)
          ) {
            await removeSecureItem(TOKEN_KEY);
          } else {
            preserveAuthenticatedOffline = true;
          }
        }
      }

      try {
        const storedCartRaw = await getAppDataItem(MOBILE_CART_STORAGE_KEY);
        const restored = parsePersistedMobileCart(storedCartRaw, resolvedUserId, {
          preserveAuthenticatedOffline,
        });
        if (active && restored.deferredOwnerUserId) {
          deferredCartOwnerRef.current = restored.deferredOwnerUserId;
        } else if (
          active &&
          (restored.items.length > 0 || restored.customItems.length > 0)
        ) {
          cartRevisionRef.current += 1;
          const hydratedRevision = cartRevisionRef.current;
          const expectedShopId =
            restored.items[0]?.shop.id ?? restored.customItems[0]?.shop.id;
          cartShopIdRef.current = expectedShopId;
          deferredCartOwnerRef.current = null;
          setCartItems(restored.items);
          setCustomCartItems(restored.customItems);
          setCartOwnerUserId(resolvedUserId ?? restored.ownerUserId);
          if (restored.scheduleMode) setScheduleMode(restored.scheduleMode);
          if (restored.requestedTimeIso) setRequestedTimeIso(restored.requestedTimeIso);
          if (restored.paymentMethod) setPaymentMethod(restored.paymentMethod);
          if (restored.pickupSlotId) {
            const slotMatch = MOBILE_PICKUP_SLOTS.find((s) => s.id === restored.pickupSlotId);
            if (slotMatch) setSelectedPickupSlot(slotMatch);
          }
          if (restored.pickupNotes) {
            setPickupNotes(restored.pickupNotes);
          }

          // Background live inventory check guarded by shopId, cart revision, and auth epoch
          if (restored.items.length > 0 && expectedShopId) {
            void fetchShopById(expectedShopId)
              .then((liveShop) => {
                if (
                  !shouldApplyStartupRevalidation({
                    active,
                    bootRevision: hydratedRevision,
                    currentRevision: cartRevisionRef.current,
                    expectedShopId,
                    currentShopId: cartShopIdRef.current,
                    bootAuthEpoch,
                    currentAuthEpoch: authEpochRef.current,
                  })
                ) {
                  return;
                }
                const reconciled = reconcileCartWithLiveShop(restored.items, liveShop);
                if (reconciled.changed) {
                  cartRevisionRef.current += 1;
                  cartShopIdRef.current =
                    reconciled.items[0]?.shop.id ??
                    (restored.customItems.length > 0 ? expectedShopId : null);
                  setCartItems(reconciled.items);
                }
                if (reconciled.issues.length > 0) {
                  setCartFeedback(reconciled.issues[0]);
                }
              })
              .catch(() => {
                // Offline startup preserves valid local snapshot until checkout revalidation
              });
          }
        } else if (restored.shouldClearStorage) {
          await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
        }
      } catch {
        await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
      } finally {
        if (active) {
          setCartHydrated(true);
          setAuthLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    const effectRevision = cartRevisionRef.current;
    if (cartItems.length === 0 && customCartItems.length === 0) {
      if (deferredCartOwnerRef.current !== null) {
        // Keep deferred offline authenticated cart on disk until user identity verifies or switches
        return;
      }
      void removeAppDataItem(MOBILE_CART_STORAGE_KEY);
      return;
    }
    deferredCartOwnerRef.current = null;
    const activeShopId = cartItems[0]?.shop.id ?? customCartItems[0]?.shop.id;
    const payload: PersistedMobileCartPayload = {
      version: 1,
      ownerUserId: authUser?.id ?? cartOwnerUserId,
      shopId: activeShopId,
      items: cartItems,
      customItems: customCartItems,
      scheduleMode,
      requestedTimeIso,
      paymentMethod,
      pickupSlotId: selectedPickupSlot.id,
      pickupNotes: pickupNotes.trim() ? pickupNotes : undefined,
      updatedAt: new Date().toISOString(),
    };
    void setAppDataItem(
      MOBILE_CART_STORAGE_KEY,
      JSON.stringify(payload),
      () => cartRevisionRef.current === effectRevision,
    );
  }, [
    authUser?.id,
    cartHydrated,
    cartItems,
    cartOwnerUserId,
    customCartItems,
    paymentMethod,
    pickupNotes,
    requestedTimeIso,
    scheduleMode,
    selectedPickupSlot.id,
  ]);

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

  const applyAuthenticatedCartIsolation = useCallback(
    async (verifiedUserId: string) => {
      authEpochRef.current += 1;
      cartRevisionRef.current += 1;

      if (cartOwnerUserId && cartOwnerUserId !== verifiedUserId) {
        deferredCartOwnerRef.current = null;
        cartShopIdRef.current = null;
        setCartItems([]);
        setCustomCartItems([]);
        setPickupNotes('');
        await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
      } else if (
        cartItems.length === 0 &&
        customCartItems.length === 0 &&
        deferredCartOwnerRef.current !== null
      ) {
        const storedCartRaw = await getAppDataItem(MOBILE_CART_STORAGE_KEY);
        const recovered = parsePersistedMobileCart(storedCartRaw, verifiedUserId);
        deferredCartOwnerRef.current = null;
        if (recovered.items.length > 0 || recovered.customItems.length > 0) {
          cartRevisionRef.current += 1;
          cartShopIdRef.current =
            recovered.items[0]?.shop.id ?? recovered.customItems[0]?.shop.id ?? null;
          setCartItems(recovered.items);
          setCustomCartItems(recovered.customItems);
          if (recovered.scheduleMode) setScheduleMode(recovered.scheduleMode);
          if (recovered.requestedTimeIso) setRequestedTimeIso(recovered.requestedTimeIso);
          if (recovered.paymentMethod) setPaymentMethod(recovered.paymentMethod);
          if (recovered.pickupSlotId) {
            const slotMatch = MOBILE_PICKUP_SLOTS.find((s) => s.id === recovered.pickupSlotId);
            if (slotMatch) setSelectedPickupSlot(slotMatch);
          }
          if (recovered.pickupNotes) {
            setPickupNotes(recovered.pickupNotes);
          }
        } else if (recovered.shouldClearStorage) {
          await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
        }
      } else {
        deferredCartOwnerRef.current = null;
      }

      setCartOwnerUserId(verifiedUserId);
    },
    [cartItems.length, cartOwnerUserId, customCartItems.length],
  );

  const signIn = useCallback(
    async (identifier: string, password: string): Promise<UserSummary> => {
      const res = await loginUser(identifier.trim(), password);
      if (res.user.role !== UserRole.CUSTOMER) {
        throw new Error(
          'This account belongs to another portal. Please sign in with a customer account.',
        );
      }
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      await setSecureItem(TOKEN_KEY, res.accessToken);
      await applyAuthenticatedCartIsolation(res.user.id);
      return res.user;
    },
    [applyAuthenticatedCartIsolation],
  );

  const registerAccount = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      phone?: string,
    ): Promise<UserSummary> => {
      const res = await registerCustomer(
        fullName.trim(),
        email.trim(),
        password,
        phone?.trim() || undefined,
      );
      if (res.user.role !== UserRole.CUSTOMER) {
        throw new Error('Customer account role is required.');
      }
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      await setSecureItem(TOKEN_KEY, res.accessToken);
      await applyAuthenticatedCartIsolation(res.user.id);
      return res.user;
    },
    [applyAuthenticatedCartIsolation],
  );

  const requestOtpCode = useCallback(
    (identifier: string, fullName?: string) =>
      apiRequestCustomerOtp(identifier.trim(), fullName?.trim() || undefined),
    [],
  );

  const verifyOtpSignIn = useCallback(
    async (identifier: string, otp: string, fullName?: string): Promise<UserSummary> => {
      const res = await apiVerifyCustomerOtp(
        identifier.trim(),
        otp.trim(),
        fullName?.trim() || undefined,
      );
      if (res.user.role !== UserRole.CUSTOMER) {
        throw new Error(
          'This account belongs to another portal. Please sign in with a customer account.',
        );
      }
      setAuthToken(res.accessToken);
      setAuthUser(res.user);
      await setSecureItem(TOKEN_KEY, res.accessToken);
      await applyAuthenticatedCartIsolation(res.user.id);
      return res.user;
    },
    [applyAuthenticatedCartIsolation],
  );

  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    cartRevisionRef.current += 1;
    deferredCartOwnerRef.current = null;
    cartShopIdRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setOrders([]);
    setNotifications([]);
    setUnreadNotificationCount(0);
    setLastCreatedOrder(null);
    setCartItems([]);
    setCustomCartItems([]);
    setCartOwnerUserId(null);
    setPickupNotes('');
    setCartFeedback(null);
    await removeSecureItem(TOKEN_KEY);
    await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
  }, []);

  useEffect(() => {
    if (!authToken || !authUser) return;
    let active = true;
    const poll = () => {
      fetchNotifications(authToken)
        .then((res) => {
          if (active) {
            setNotifications(res.items);
            setUnreadNotificationCount(res.unreadCount);
          }
        })
        .catch(() => {
          // ignore silent poll errors
        });
    };
    poll();
    const timer = setInterval(poll, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authToken, authUser]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!authToken) return;
      const updated = await apiMarkNotificationRead(authToken, id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
      setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
    },
    [authToken],
  );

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
      void setAppDataItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    void removeAppDataItem(RECENT_SEARCHES_KEY);
  }, []);

  const addToCart = useCallback(
    (product: ProductSummary, shop: ShopSummary): boolean => {
      setCartFeedback(null);
      const outcome = applyAddToCart(cartItems, product, shop);
      if (outcome.kind === 'added') {
        cartRevisionRef.current += 1;
        cartShopIdRef.current = outcome.items[0]?.shop.id ?? null;
        deferredCartOwnerRef.current = null;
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
      cartRevisionRef.current += 1;
      cartShopIdRef.current = outcome.items[0]?.shop.id ?? null;
      deferredCartOwnerRef.current = null;
      setCustomCartItems([]);
      setCartItems(outcome.items);
      setCartFeedback(`Switched cart to ${shopConflict.incomingShop.name}.`);
    }
    setShopConflict(null);
  }, [shopConflict]);

  const addCustomItemToCart = useCallback(
    (
      shop: ShopSummary,
      customText: string,
      quantity = 1,
      requestedQuantityText?: string,
    ) => {
      const trimmed = customText.trim();
      if (!trimmed) return;
      cartRevisionRef.current += 1;
      deferredCartOwnerRef.current = null;
      const activeShopId = cartItems[0]?.shop.id ?? customCartItems[0]?.shop.id;
      const nextEntry: MobileCustomCartItem = {
        id: `mcustom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        shop,
        customText: trimmed,
        quantity: Math.max(1, Math.min(50, quantity)),
        requestedQuantityText,
      };
      if (activeShopId && activeShopId !== shop.id) {
        cartShopIdRef.current = shop.id;
        setCartItems([]);
        setCustomCartItems([nextEntry]);
      } else {
        cartShopIdRef.current = shop.id;
        setCustomCartItems((prev) => [...prev, nextEntry]);
      }
      setCartFeedback(`Added "${trimmed}" (Needs Merchant Confirmation).`);
    },
    [cartItems, customCartItems],
  );

  const removeCustomCartItem = useCallback((id: string) => {
    cartRevisionRef.current += 1;
    setCustomCartItems((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0 && cartItems.length === 0) {
        cartShopIdRef.current = null;
      }
      return next;
    });
  }, [cartItems.length]);

  const applyShoppingListToShop = useCallback(
    (shop: ShopSummary, drafts: MobileShoppingListDraft[]) => {
      const nextCatalog: MobileCartItem[] = [];
      const nextCustom: MobileCustomCartItem[] = [];
      const shopProducts = shop.products ?? [];

      for (const draft of drafts) {
        const directMatch = matchCatalogProduct(
          {
            ...draft,
            matchedShopId: draft.matchedShop?.id ?? null,
          },
          shop.id,
          shopProducts,
        );
        const requestedLabel = draft.attributes
          ? `${draft.normalizedName} (${draft.attributes})`
          : draft.normalizedName;

        if (directMatch && directMatch.isAvailable && directMatch.stockCount > 0) {
          const existing = nextCatalog.find((c) => c.product.id === directMatch.id);
          const qty = Math.max(1, Math.min(draft.orderQuantity, directMatch.stockCount));
          if (existing) {
            existing.quantity = Math.min(directMatch.stockCount, existing.quantity + qty);
            existing.sourceDraftIds = Array.from(
              new Set([...(existing.sourceDraftIds ?? []), draft.id]),
            );
          } else {
            nextCatalog.push({
              product: directMatch,
              shop,
              quantity: qty,
              requestedLabel,
              sourceDraftIds: [draft.id],
            });
          }
        } else {
          nextCustom.push({
            id: `mcustom-${Date.now()}-${draft.id}`,
            shop,
            customText: requestedLabel,
            quantity: Math.max(1, Math.min(50, draft.orderQuantity)),
            requestedQuantityText:
              draft.unit ? `${draft.quantity} ${draft.unit}` : `${draft.quantity}`,
            sourceDraftId: draft.id,
          });
        }
      }

      cartRevisionRef.current += 1;
      cartShopIdRef.current = shop.id;
      deferredCartOwnerRef.current = null;
      setCartItems(nextCatalog);
      setCustomCartItems(nextCustom);
      setCartFeedback(`List sent to ${shop.name}. Choose scheduling & checkout.`);
    },
    [],
  );

  const dismissShopConflict = useCallback(() => {
    setShopConflict(null);
  }, []);

  const updateItemQuantity = useCallback((productId: string, delta: number) => {
    cartRevisionRef.current += 1;
    deferredCartOwnerRef.current = null;
    setCartItems((prev) => {
      const next = applyUpdateCartQuantity(prev, productId, delta);
      cartShopIdRef.current = next[0]?.shop.id ?? null;
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    cartRevisionRef.current += 1;
    deferredCartOwnerRef.current = null;
    cartShopIdRef.current = null;
    setCartItems([]);
    setCustomCartItems([]);
    setRequestedTimeIso(null);
    setPickupNotes('');
    void removeAppDataItem(MOBILE_CART_STORAGE_KEY);
  }, []);

  const selectPickupSlotById = useCallback((slotId: string) => {
    const found = MOBILE_PICKUP_SLOTS.find((slot) => slot.id === slotId);
    if (found) {
      setSelectedPickupSlot(found);
      setRequestedTimeIso(null);
    }
  }, []);

  const submitPreOrder = useCallback(async (): Promise<OrderSummary> => {
    if (!authToken || !authUser) {
      throw new Error('Please sign in to place your pickup pre-order.');
    }
    if (authUser.role !== UserRole.CUSTOMER) {
      throw new Error('Customer account required to place pre-orders.');
    }
    if (cartItems.length === 0 && customCartItems.length === 0) {
      throw new Error('Your cart is empty.');
    }

    const activeShopId = cartItems[0]?.shop.id ?? customCartItems[0].shop.id;
    const liveShop = await fetchShopById(activeShopId);

    let finalCatalogItems = cartItems;
    if (cartItems.length > 0) {
      const reconciled = reconcileCartWithLiveShop(cartItems, liveShop);
      if (reconciled.changed) {
        cartRevisionRef.current += 1;
        cartShopIdRef.current = reconciled.items[0]?.shop.id ?? activeShopId;
        setCartItems(reconciled.items);
      }
      if (reconciled.issues.length > 0) {
        throw new Error(reconciled.issues[0]);
      }
      finalCatalogItems = reconciled.items;
    }

    const modeLabel =
      scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By';
    const computedLabel = requestedTimeIso
      ? `${modeLabel} ${new Date(requestedTimeIso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`
      : `${modeLabel}: ${selectedPickupSlot.label}`;

    const order = await createCustomerOrder(authToken, {
      shopId: liveShop.id,
      items: finalCatalogItems.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        customText: item.requestedLabel?.trim() || undefined,
      })),
      customItems:
        customCartItems.length > 0
          ? customCartItems.map((c) => ({
            customText: c.customText,
            quantity: c.quantity,
            requestedQuantityText: c.requestedQuantityText,
          }))
          : undefined,
      scheduleMode,
      requestedTime: requestedTimeIso ?? undefined,
      pickupWindowLabel: computedLabel,
      pickupOffsetMinutes: requestedTimeIso ? undefined : selectedPickupSlot.offsetMinutes,
      paymentMethod,
      notes: pickupNotes.trim() || undefined,
    });

    const orderedDraftIds = new Set<string>();
    for (const item of finalCatalogItems) {
      for (const id of item.sourceDraftIds ?? []) orderedDraftIds.add(id);
    }
    for (const c of customCartItems) {
      if (c.sourceDraftId) orderedDraftIds.add(c.sourceDraftId);
    }
    const orderedProducts = finalCatalogItems.map((i) => i.product);
    const orderedProductIds = new Set(orderedProducts.map((p) => p.id));
    const orderedCustomTexts = new Set(
      customCartItems.map((c) => c.customText.trim().toLowerCase()),
    );

    cartRevisionRef.current += 1;
    cartShopIdRef.current = null;
    deferredCartOwnerRef.current = null;
    setLastCreatedOrder(order);
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    setCartItems([]);
    setCustomCartItems([]);
    setShoppingList((prev) =>
      prev.filter((row) => {
        if (orderedDraftIds.has(row.id)) return false;
        if (row.matchedProduct && orderedProductIds.has(row.matchedProduct.id)) {
          return false;
        }
        if (orderedProducts.length > 0 && matchCatalogProduct(row, liveShop.id, orderedProducts)) {
          return false;
        }
        const rowLabel = (
          row.attributes ? `${row.normalizedName} (${row.attributes})` : row.normalizedName
        )
          .trim()
          .toLowerCase();
        if (
          orderedCustomTexts.has(rowLabel) ||
          orderedCustomTexts.has(row.normalizedName.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    );
    setRequestedTimeIso(null);
    setPickupNotes('');
    await removeAppDataItem(MOBILE_CART_STORAGE_KEY);
    return order;
  }, [
    authToken,
    authUser,
    cartItems,
    customCartItems,
    paymentMethod,
    pickupNotes,
    requestedTimeIso,
    scheduleMode,
    selectedPickupSlot,
  ]);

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

  const updateProfile = useCallback(
    async (payload: {
      fullName?: string;
      phone?: string;
      addressLine?: string;
      city?: string;
      state?: string;
      pincode?: string;
      profileNote?: string;
    }): Promise<UserSummary> => {
      if (!authToken) {
        throw new Error('Please sign in first.');
      }
      const updated = await updateMyProfile(authToken, payload);
      setAuthUser(updated);
      return updated;
    },
    [authToken],
  );

  const simulateUpiPayment = useCallback(
    async (orderId: string, outcome: 'APPROVE' | 'FAIL'): Promise<OrderSummary> => {
      if (!authToken || !authUser) {
        throw new Error('Please sign in first.');
      }
      const updated = await simulateOrderDemoPayment(authToken, orderId, outcome);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setLastCreatedOrder((prev) => (prev?.id === updated.id ? updated : prev));
      return updated;
    },
    [authToken, authUser],
  );

  const { itemCount: catalogCount, subtotalMinor: cartSubtotalMinor } = useMemo(
    () => computeCartTotals(cartItems),
    [cartItems],
  );
  const cartCount = useMemo(
    () => catalogCount + customCartItems.reduce((sum, c) => sum + c.quantity, 0),
    [catalogCount, customCartItems],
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
      requestOtpCode,
      verifyOtpSignIn,
      signOut,
      activeSearchQuery,
      setActiveSearchQuery,
      recentSearches,
      addRecentSearch,
      clearRecentSearches,
      shoppingList,
      setShoppingList,
      applyShoppingListToShop,
      cartItems,
      customCartItems,
      cartCount,
      cartSubtotalMinor,
      cartFeedback,
      clearCartFeedback: () => setCartFeedback(null),
      shopConflict,
      confirmSwitchShop,
      dismissShopConflict,
      addToCart,
      addCustomItemToCart,
      removeCustomCartItem,
      updateItemQuantity,
      clearCart,
      scheduleMode,
      setScheduleMode,
      requestedTimeIso,
      setRequestedTimeIso,
      paymentMethod,
      setPaymentMethod,
      selectedPickupSlot,
      selectPickupSlotById,
      pickupNotes,
      setPickupNotes,
      submitPreOrder,
      cancelOrder,
      updateProfile,
      simulateUpiPayment,
      orders,
      ordersLoading,
      ordersError,
      refreshOrders,
      lastCreatedOrder,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
    }),
    [
      activeCoordinates,
      activeSearchQuery,
      addCustomItemToCart,
      addRecentSearch,
      addToCart,
      applyShoppingListToShop,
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
      customCartItems,
      dismissShopConflict,
      geoMessage,
      geoStatus,
      lastCreatedOrder,
      markNotificationRead,
      notifications,
      orders,
      ordersError,
      ordersLoading,
      paymentMethod,
      pickupNotes,
      recentSearches,
      refreshOrders,
      registerAccount,
      reloadCities,
      removeCustomCartItem,
      requestDeviceLocation,
      requestOtpCode,
      requestedTimeIso,
      updateProfile,
      scheduleMode,
      selectCityById,
      selectPickupSlotById,
      selectedCity,
      selectedPickupSlot,
      shopConflict,
      shoppingList,
      signIn,
      signOut,
      simulateUpiPayment,
      submitPreOrder,
      unreadNotificationCount,
      updateItemQuantity,
      verifyOtpSignIn,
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
