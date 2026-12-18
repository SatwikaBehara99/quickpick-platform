'use client';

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
import {
  findCatalogProductCandidates,
  matchCatalogProduct,
} from '@quickpick/validation';
import { usePathname } from 'next/navigation';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PICKUP_SLOTS } from '@/data/demo-customer-data';
import {
  ApiError,
  createOrder as apiCreateOrder,
  fetchCities,
  fetchMe,
  fetchNotifications,
  loginUser,
  markAllNotificationsRead as apiMarkAllNotificationsRead,
  markNotificationRead as apiMarkNotificationRead,
  registerCustomer,
  registerMerchant,
  requestCustomerOtp as apiRequestCustomerOtp,
  updateMyProfile as apiUpdateMyProfile,
  verifyCustomerOtp as apiVerifyCustomerOtp,
} from '@/lib/api';
import { PortalMode, resolvePortalFromPortOrPath } from '@/lib/portal';
import {
  ALL_PORTAL_MODES,
  applyPortalAuthSuccess,
  applyPortalHydrationError,
  applyPortalHydrationSuccess,
  applyPortalSignOut,
  clearLegacySharedToken,
  createInitialPortalSessions,
  PortalSessionsState,
  readPortalToken,
} from '@/lib/portal-auth';
import {
  CartItem,
  CustomCartItem,
  PickupSlot,
  ShoppingListDraftItem,
} from '@/types/customer';

export type GeolocationState = 'idle' | 'locating' | 'granted' | 'denied' | 'unsupported';

interface ShopConflictPrompt {
  existingShopName: string;
  incomingShop: ShopSummary;
  incomingProduct: ProductSummary;
}

const RECENT_SEARCHES_KEY = 'quickpick_recent_searches';
const CART_STORAGE_KEY = 'quickpick_web_cart_v1';
const SHOPPING_LIST_STORAGE_KEY = 'quickpick_web_shopping_list_v1';
const CITY_STORAGE_KEY = 'quickpick_selected_city_v1';
const DEFAULT_CITY_ID = 'vizianagaram';

interface PersistedCartPayload {
  shopId: string;
  shopName?: string;
  shopNeighborhood?: string;
  items: CartItem[];
  customItems?: CustomCartItem[];
  scheduleMode?: ScheduleMode;
  requestedTimeIso?: string | null;
  paymentMethod?: PaymentMethod;
  pickupSlotId?: string;
  pickupNotes?: string;
}

function parsePersistedCart(raw: string | null): {
  items: CartItem[];
  customItems: CustomCartItem[];
  scheduleMode?: ScheduleMode;
  requestedTimeIso?: string | null;
  paymentMethod?: PaymentMethod;
  pickupSlotId?: string;
  pickupNotes?: string;
} {
  if (!raw) return { items: [], customItems: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedCartPayload>;
    const hasCatalog = Array.isArray(parsed?.items) && parsed.items.length > 0;
    const hasCustom = Array.isArray(parsed?.customItems) && parsed.customItems.length > 0;
    if (!parsed || (!hasCatalog && !hasCustom)) {
      return { items: [], customItems: [] };
    }
    const firstShopId =
      parsed.shopId || parsed.items?.[0]?.shopId || parsed.customItems?.[0]?.shopId;
    if (typeof firstShopId !== 'string' || !firstShopId) {
      return { items: [], customItems: [] };
    }
    const validItems: CartItem[] = [];
    for (const item of parsed.items ?? []) {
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
    const validCustom: CustomCartItem[] = [];
    for (const c of parsed.customItems ?? []) {
      if (
        !c ||
        typeof c !== 'object' ||
        typeof c.id !== 'string' ||
        typeof c.customText !== 'string' ||
        !c.customText.trim() ||
        c.shopId !== firstShopId ||
        !Number.isInteger(c.quantity) ||
        c.quantity < 1
      ) {
        continue;
      }
      validCustom.push(c);
    }
    return {
      items: validItems,
      customItems: validCustom,
      scheduleMode:
        parsed.scheduleMode === ScheduleMode.PICKUP_AT
          ? ScheduleMode.PICKUP_AT
          : ScheduleMode.READY_BY,
      requestedTimeIso:
        typeof parsed.requestedTimeIso === 'string' ? parsed.requestedTimeIso : null,
      paymentMethod:
        parsed.paymentMethod === PaymentMethod.UPI_DEMO
          ? PaymentMethod.UPI_DEMO
          : PaymentMethod.CASH_AT_SHOP,
      pickupSlotId: typeof parsed.pickupSlotId === 'string' ? parsed.pickupSlotId : undefined,
      pickupNotes: typeof parsed.pickupNotes === 'string' ? parsed.pickupNotes : undefined,
    };
  } catch {
    return { items: [], customItems: [] };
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
  activePortal: PortalMode;
  authUser: UserSummary | null;
  authToken: string | null;
  authLoading: boolean;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isProfileModalOpen: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  updateProfile: (payload: {
    fullName?: string;
    phone?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    pincode?: string;
    profileNote?: string;
  }) => Promise<UserSummary>;
  signIn: (identifier: string, password: string) => Promise<void>;
  registerAccount: (fullName: string, email: string, password: string, phone?: string) => Promise<void>;
  registerMerchantAccount: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    shopName: string;
    shopCategory: string;
    shopAddress: string;
    cityId: string;
    neighborhood?: string;
  }) => Promise<void>;
  requestOtpCode: (identifier: string, fullName?: string) => Promise<RequestOtpResponse>;
  verifyOtpSignIn: (identifier: string, otp: string, fullName?: string) => Promise<void>;
  signOut: () => void;
  cartItems: CartItem[];
  customCartItems: CustomCartItem[];
  cartCount: number;
  cartSubtotalMinor: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: ProductSummary, shop: ShopSummary, quantity?: number) => void;
  addCustomItemToCart: (
    shop: ShopSummary,
    customText: string,
    quantity?: number,
    requestedQuantityText?: string,
  ) => void;
  removeCustomCartItem: (id: string) => void;
  resolveCustomCartItemToProduct: (customId: string, product: ProductSummary) => void;
  updateItemQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  shopConflict: ShopConflictPrompt | null;
  confirmSwitchShop: () => void;
  dismissShopConflict: () => void;
  scheduleMode: ScheduleMode;
  setScheduleMode: (mode: ScheduleMode) => void;
  requestedTimeIso: string | null;
  setRequestedTimeIso: (iso: string | null) => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (method: PaymentMethod) => void;
  selectedPickupSlot: PickupSlot;
  setSelectedPickupSlot: (slot: PickupSlot) => void;
  selectPickupSlotById: (slotId: string) => void;
  pickupNotes: string;
  setPickupNotes: (notes: string) => void;
  shoppingList: ShoppingListDraftItem[];
  setShoppingList: React.Dispatch<React.SetStateAction<ShoppingListDraftItem[]>>;
  isShoppingListOpen: boolean;
  openShoppingList: () => void;
  closeShoppingList: () => void;
  applyShoppingListToShop: (shop: ShopSummary, drafts: ShoppingListDraftItem[]) => void;
  notifications: NotificationSummary[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  lastCreatedOrder: OrderSummary | null;
  submitPreOrder: (override?: {
    requestedTimeIso?: string;
    customClockText?: string;
  }) => Promise<OrderSummary>;
}

const CustomerStoreContext = createContext<CustomerStoreContextValue | null>(null);

export function CustomerStoreProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [clientPort, setClientPort] = useState<string | null>(null);
  const activePortal = useMemo(
    () => resolvePortalFromPortOrPath(pathname, clientPort),
    [pathname, clientPort],
  );

  const [cities, setCities] = useState<CitySummary[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState<string | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string>(DEFAULT_CITY_ID);

  const [deviceCoords, setDeviceCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [geoState, setGeoState] = useState<GeolocationState>('idle');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const [sessionsByPortal, setSessionsByPortal] = useState<PortalSessionsState>(() =>
    createInitialPortalSessions(true),
  );
  const authRevisionRef = useRef<Record<PortalMode, number>>({
    customer: 0,
    merchant: 0,
    admin: 0,
  });
  const activeSession = sessionsByPortal[activePortal];
  const authToken = activeSession.token;
  const authUser = activeSession.user;
  const authLoading = activeSession.loading;
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [customCartItems, setCustomCartItems] = useState<CustomCartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [shopConflict, setShopConflict] = useState<ShopConflictPrompt | null>(null);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(ScheduleMode.READY_BY);
  const [requestedTimeIso, setRequestedTimeIso] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    PaymentMethod.CASH_AT_SHOP,
  );
  const [selectedPickupSlot, setSelectedPickupSlot] = useState<PickupSlot>(PICKUP_SLOTS[0]);
  const [pickupNotes, setPickupNotes] = useState('');
  const [shoppingList, setShoppingList] = useState<ShoppingListDraftItem[]>([]);
  const [isShoppingListOpen, setIsShoppingListOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationSummary[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const restored = parsePersistedCart(window.localStorage.getItem(CART_STORAGE_KEY));
    if (restored.items.length > 0 || restored.customItems.length > 0) {
      setCartItems(restored.items);
      setCustomCartItems(restored.customItems);
      if (restored.scheduleMode) setScheduleMode(restored.scheduleMode);
      if (restored.requestedTimeIso) setRequestedTimeIso(restored.requestedTimeIso);
      if (restored.paymentMethod) setPaymentMethod(restored.paymentMethod);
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
    try {
      const listRaw = window.localStorage.getItem(SHOPPING_LIST_STORAGE_KEY);
      if (listRaw) {
        const parsedList = JSON.parse(listRaw) as unknown;
        if (Array.isArray(parsedList)) {
          setShoppingList(parsedList as ShoppingListDraftItem[]);
        }
      }
    } catch {
      // ignore invalid list storage
    }
    setCartHydrated(true);
  }, []);

  useEffect(() => {
    if (!cartHydrated || typeof window === 'undefined') return;
    window.localStorage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(shoppingList));
  }, [cartHydrated, shoppingList]);

  useEffect(() => {
    if (!cartHydrated || typeof window === 'undefined') return;
    if (cartItems.length === 0 && customCartItems.length === 0) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      return;
    }
    const shopId = cartItems[0]?.shopId || customCartItems[0]?.shopId;
    const payload: PersistedCartPayload = {
      shopId,
      items: cartItems,
      customItems: customCartItems,
      scheduleMode,
      requestedTimeIso,
      paymentMethod,
      pickupSlotId: selectedPickupSlot.id,
      pickupNotes,
    };
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(payload));
  }, [
    cartHydrated,
    cartItems,
    customCartItems,
    paymentMethod,
    pickupNotes,
    requestedTimeIso,
    scheduleMode,
    selectedPickupSlot.id,
  ]);

  const loadCities = useCallback(async () => {
    setCitiesLoading(true);
    setCitiesError(null);
    try {
      const data = await fetchCities();
      setCities(data);
      if (data.length > 0) {
        const storedCityId =
          typeof window !== 'undefined' ? window.localStorage.getItem(CITY_STORAGE_KEY) : null;
        setSelectedCityId((prev) => {
          if (storedCityId && data.some((c) => c.id === storedCityId)) {
            return storedCityId;
          }
          if (data.some((c) => c.id === prev)) {
            return prev;
          }
          const vzm = data.find((c) => c.id === DEFAULT_CITY_ID);
          return vzm ? vzm.id : data[0].id;
        });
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
    if (typeof window === 'undefined') {
      setSessionsByPortal(createInitialPortalSessions(false));
      return;
    }

    const storage = window.localStorage;
    clearLegacySharedToken(storage);

    let active = true;
    for (const portal of ALL_PORTAL_MODES) {
      const storedToken = readPortalToken(portal, storage);
      const startRevision = authRevisionRef.current[portal];

      if (!storedToken) {
        setSessionsByPortal((prev) =>
          authRevisionRef.current[portal] === startRevision
            ? { ...prev, [portal]: { token: null, user: null, loading: false } }
            : prev,
        );
        continue;
      }

      fetchMe(storedToken)
        .then((user) => {
          if (!active || authRevisionRef.current[portal] !== startRevision) return;
          setSessionsByPortal((prev) =>
            applyPortalHydrationSuccess(prev, portal, storedToken, user, storage),
          );
        })
        .catch((err) => {
          if (!active || authRevisionRef.current[portal] !== startRevision) return;
          const isAuthError =
            err instanceof ApiError && (err.status === 401 || err.status === 403);
          setSessionsByPortal((prev) =>
            applyPortalHydrationError(prev, portal, storedToken, isAuthError, storage),
          );
        });
    }

    return () => {
      active = false;
    };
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
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(CITY_STORAGE_KEY, found.id);
        }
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
        setGeoMessage(
          `Location access unavailable or denied — centered on ${selectedCity?.name ?? 'selected city'}.`,
        );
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

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const targetPortal = activePortal;
      const res = await loginUser({ identifier, password });
      if (targetPortal === 'customer' && res.user.role !== UserRole.CUSTOMER) {
        throw new Error(
          'Customer account required. Merchants and Administrators must sign in through their dedicated portal.',
        );
      }
      authRevisionRef.current[targetPortal] += 1;
      const storage = typeof window !== 'undefined' ? window.localStorage : null;
      setSessionsByPortal((prev) =>
        applyPortalAuthSuccess(prev, targetPortal, res, storage),
      );
      setIsAuthModalOpen(false);
    },
    [activePortal],
  );

  const registerAccount = useCallback(
    async (fullName: string, email: string, password: string, phone?: string) => {
      const res = await registerCustomer({
        fullName,
        email,
        phone: phone?.trim() || undefined,
        password,
      });
      authRevisionRef.current.customer += 1;
      const storage = typeof window !== 'undefined' ? window.localStorage : null;
      setSessionsByPortal((prev) =>
        applyPortalAuthSuccess(prev, 'customer', res, storage),
      );
      setIsAuthModalOpen(false);
    },
    [],
  );

  const registerMerchantAccount = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      shopName: string;
      shopCategory: string;
      shopAddress: string;
      cityId: string;
      neighborhood?: string;
    }) => {
      const res = await registerMerchant(payload);
      authRevisionRef.current.merchant += 1;
      const storage = typeof window !== 'undefined' ? window.localStorage : null;
      setSessionsByPortal((prev) =>
        applyPortalAuthSuccess(prev, 'merchant', res, storage),
      );
      setIsAuthModalOpen(false);
    },
    [],
  );

  const requestOtpCode = useCallback(
    (identifier: string, fullName?: string) =>
      apiRequestCustomerOtp({ identifier, fullName }),
    [],
  );

  const verifyOtpSignIn = useCallback(
    async (identifier: string, otp: string, fullName?: string) => {
      const res = await apiVerifyCustomerOtp({ identifier, otp, fullName });
      if (res.user.role !== UserRole.CUSTOMER) {
        throw new Error('Customer account required for OTP sign in.');
      }
      authRevisionRef.current.customer += 1;
      const storage = typeof window !== 'undefined' ? window.localStorage : null;
      setSessionsByPortal((prev) =>
        applyPortalAuthSuccess(prev, 'customer', res, storage),
      );
      setIsAuthModalOpen(false);
    },
    [],
  );

  const signOut = useCallback(() => {
    const targetPortal = activePortal;
    authRevisionRef.current[targetPortal] += 1;
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    setSessionsByPortal((prev) => applyPortalSignOut(prev, targetPortal, storage));
    setIsProfileModalOpen(false);
    setNotifications([]);
    setUnreadNotificationCount(0);
  }, [activePortal]);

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
      const targetPortal = activePortal;
      if (!authToken) {
        throw new Error('Please sign in first.');
      }
      const updated = await apiUpdateMyProfile(authToken, payload);
      setSessionsByPortal((prev) => ({
        ...prev,
        [targetPortal]: {
          ...prev[targetPortal],
          user: updated,
        },
      }));
      return updated;
    },
    [activePortal, authToken],
  );

  useEffect(() => {
    if (!authToken || !authUser) {
      setNotifications([]);
      setUnreadNotificationCount(0);
      return;
    }
    let active = true;
    const poll = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchNotifications(authToken)
        .then((res) => {
          if (active) {
            setNotifications(res.items);
            setUnreadNotificationCount(res.unreadCount);
          }
        })
        .catch(() => {
          // silent background polling
        });
    };
    poll();
    const interval = setInterval(poll, 5000);
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        poll();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocusOrVisible);
      document.addEventListener('visibilitychange', onFocusOrVisible);
    }
    return () => {
      active = false;
      clearInterval(interval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocusOrVisible);
        document.removeEventListener('visibilitychange', onFocusOrVisible);
      }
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

  const markAllNotificationsRead = useCallback(async () => {
    if (!authToken) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNotificationCount(0);
    try {
      await apiMarkAllNotificationsRead(authToken);
    } catch {
      // keep optimistic UI clean; next poll will reconcile if network failed
    }
  }, [authToken]);

  const cartCount = useMemo(
    () =>
      cartItems.reduce((sum, item) => sum + item.quantity, 0) +
      customCartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems, customCartItems],
  );

  const cartSubtotalMinor = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0),
    [cartItems],
  );

  const addToCart = useCallback(
    (product: ProductSummary, shop: ShopSummary, quantityToAdd = 1) => {
      if (!product.isAvailable || product.stockCount <= 0) return;
      const safeAdd = Math.max(1, Math.min(product.stockCount, Math.round(quantityToAdd)));

      const activeShopId = cartItems[0]?.shopId || customCartItems[0]?.shopId;
      if (activeShopId && activeShopId !== shop.id) {
        setShopConflict({
          existingShopName:
            cartItems[0]?.shopName || customCartItems[0]?.shopName || 'another shop',
          incomingShop: shop,
          incomingProduct: product,
        });
        return;
      }

      setCartItems((prev) => {
        const existing = prev.find((i) => i.product.id === product.id);
        if (existing) {
          const nextQty = Math.min(existing.quantity + safeAdd, product.stockCount);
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
            quantity: safeAdd,
          },
        ];
      });
    },
    [cartItems, customCartItems],
  );

  const confirmSwitchShop = useCallback(() => {
    if (!shopConflict) return;
    setCustomCartItems([]);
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

  const addCustomItemToCart = useCallback(
    (
      shop: ShopSummary,
      customText: string,
      quantity = 1,
      requestedQuantityText?: string,
    ) => {
      const trimmed = customText.trim();
      if (!trimmed) return;
      const activeShopId = cartItems[0]?.shopId || customCartItems[0]?.shopId;
      if (activeShopId && activeShopId !== shop.id) {
        setCartItems([]);
        setCustomCartItems([
          {
            id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            shopId: shop.id,
            shopName: shop.name,
            shopNeighborhood: shop.neighborhood,
            customText: trimmed,
            quantity: Math.max(1, Math.min(50, quantity)),
            requestedQuantityText,
          },
        ]);
        return;
      }
      setCustomCartItems((prev) => [
        ...prev,
        {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          shopId: shop.id,
          shopName: shop.name,
          shopNeighborhood: shop.neighborhood,
          customText: trimmed,
          quantity: Math.max(1, Math.min(50, quantity)),
          requestedQuantityText,
        },
      ]);
    },
    [cartItems, customCartItems],
  );

  const removeCustomCartItem = useCallback((id: string) => {
    setCustomCartItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const resolveCustomCartItemToProduct = useCallback(
    (customId: string, product: ProductSummary) => {
      const target = customCartItems.find((c) => c.id === customId);
      if (!target || !product.isAvailable || product.stockCount <= 0) return;
      const qtyToUse = Math.max(1, Math.min(target.quantity, product.stockCount));
      setCustomCartItems((prev) => prev.filter((c) => c.id !== customId));
      setCartItems((prev) => {
        const existing = prev.find((i) => i.product.id === product.id);
        if (existing) {
          return prev.map((i) =>
            i.product.id === product.id
              ? {
                  ...i,
                  quantity: Math.min(product.stockCount, i.quantity + qtyToUse),
                  sourceDraftIds: Array.from(
                    new Set([
                      ...(i.sourceDraftIds ?? []),
                      ...(target.sourceDraftId ? [target.sourceDraftId] : []),
                    ]),
                  ),
                }
              : i,
          );
        }
        return [
          ...prev,
          {
            product,
            shopId: target.shopId,
            shopName: target.shopName,
            shopNeighborhood: target.shopNeighborhood,
            quantity: qtyToUse,
            requestedLabel: product.name,
            sourceDraftIds: target.sourceDraftId ? [target.sourceDraftId] : undefined,
          },
        ];
      });
    },
    [customCartItems],
  );

  const applyShoppingListToShop = useCallback(
    (shop: ShopSummary, drafts: ShoppingListDraftItem[]) => {
      const nextCatalog: CartItem[] = [];
      const nextCustom: CustomCartItem[] = [];
      const shopProducts = shop.products ?? [];

      for (const draft of drafts) {
        const directMatch = matchCatalogProduct(draft, shop.id, shopProducts);
        const requestedLabel = draft.attributes
          ? `${draft.normalizedName} (${draft.attributes})`
          : draft.normalizedName;

        if (directMatch && directMatch.isAvailable && directMatch.stockCount > 0) {
          const existing = nextCatalog.find((c) => c.product.id === directMatch.id);
          const addQty = Math.max(1, Math.min(draft.orderQuantity, directMatch.stockCount));
          if (existing) {
            existing.quantity = Math.min(directMatch.stockCount, existing.quantity + addQty);
            existing.sourceDraftIds = Array.from(
              new Set([...(existing.sourceDraftIds ?? []), draft.id]),
            );
          } else {
            nextCatalog.push({
              product: directMatch,
              shopId: shop.id,
              shopName: shop.name,
              shopNeighborhood: shop.neighborhood,
              quantity: addQty,
              requestedLabel,
              sourceDraftIds: [draft.id],
            });
          }
        } else {
          const shopVarieties = findCatalogProductCandidates(draft, shopProducts).slice(0, 6);
          nextCustom.push({
            id: `custom-${Date.now()}-${draft.id}`,
            shopId: shop.id,
            shopName: shop.name,
            shopNeighborhood: shop.neighborhood,
            customText: requestedLabel,
            quantity: Math.max(1, Math.min(50, draft.orderQuantity)),
            requestedQuantityText:
              draft.unit ? `${draft.quantity} ${draft.unit}` : `${draft.quantity}`,
            varietyOptions: shopVarieties.length > 0 ? shopVarieties : undefined,
            sourceDraftId: draft.id,
          });
        }
      }

      setCartItems(nextCatalog);
      setCustomCartItems(nextCustom);
      setIsShoppingListOpen(false);
      setIsCartOpen(true);
    },
    [],
  );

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
    setCustomCartItems([]);
    setRequestedTimeIso(null);
    setPickupNotes('');
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    }
  }, []);

  const selectPickupSlotById = useCallback((slotId: string) => {
    const slot = PICKUP_SLOTS.find((s) => s.id === slotId);
    if (slot) {
      setSelectedPickupSlot(slot);
      setRequestedTimeIso(null);
    }
  }, []);

  const submitPreOrder = useCallback(async (override?: {
    requestedTimeIso?: string;
    customClockText?: string;
  }): Promise<OrderSummary> => {
    if (!authToken) {
      throw new Error('Please sign in with a customer account to place a pre-order.');
    }
    if (cartItems.length === 0 && customCartItems.length === 0) {
      throw new Error('Your pickup cart is empty.');
    }

    const shopId = cartItems[0]?.shopId || customCartItems[0]?.shopId;
    const effectiveRequestedIso = override?.requestedTimeIso ?? requestedTimeIso;
    const modeLabel =
      scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By';
    const computedLabel = effectiveRequestedIso
      ? `${modeLabel} ${
          override?.customClockText?.trim() ||
          new Date(effectiveRequestedIso).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
        }`
      : `${modeLabel}: ${selectedPickupSlot.label} (${selectedPickupSlot.windowText})`;

    try {
      const order = await apiCreateOrder(authToken, {
        shopId,
        items: cartItems.map((item) => ({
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
        requestedTime: effectiveRequestedIso ?? undefined,
        pickupWindowLabel: computedLabel,
        pickupOffsetMinutes: effectiveRequestedIso ? undefined : selectedPickupSlot.offsetMinutes,
        paymentMethod,
        notes: pickupNotes.trim() || undefined,
      });

      const orderedDraftIds = new Set<string>();
      for (const item of cartItems) {
        for (const id of item.sourceDraftIds ?? []) orderedDraftIds.add(id);
      }
      for (const c of customCartItems) {
        if (c.sourceDraftId) orderedDraftIds.add(c.sourceDraftId);
      }
      const orderedProducts = cartItems.map((i) => i.product);
      const orderedProductIds = new Set(orderedProducts.map((p) => p.id));
      const orderedCustomTexts = new Set(
        customCartItems.map((c) => c.customText.trim().toLowerCase()),
      );

      setLastCreatedOrder(order);
      setCartItems([]);
      setCustomCartItems([]);
      setShoppingList((prev) => {
        const remaining = prev.filter((row) => {
          if (orderedDraftIds.has(row.id)) return false;
          if (row.matchedProduct && orderedProductIds.has(row.matchedProduct.id)) {
            return false;
          }
          if (orderedProducts.length > 0 && matchCatalogProduct(row, shopId, orderedProducts)) {
            return false;
          }
          const rowLabel = (
            row.attributes ? `${row.normalizedName} (${row.attributes})` : row.normalizedName
          )
            .trim()
            .toLowerCase();
          if (orderedCustomTexts.has(rowLabel) || orderedCustomTexts.has(row.normalizedName.trim().toLowerCase())) {
            return false;
          }
          return true;
        });
        if (typeof window !== 'undefined') {
          if (remaining.length === 0) {
            window.localStorage.removeItem(SHOPPING_LIST_STORAGE_KEY);
          } else {
            window.localStorage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(remaining));
          }
        }
        return remaining;
      });
      setRequestedTimeIso(null);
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
  }, [
    authToken,
    cartItems,
    customCartItems,
    paymentMethod,
    pickupNotes,
    requestedTimeIso,
    scheduleMode,
    selectedPickupSlot,
    signOut,
  ]);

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
    activePortal,
    authUser,
    authToken,
    authLoading,
    isAuthModalOpen,
    openAuthModal: () => setIsAuthModalOpen(true),
    closeAuthModal: () => setIsAuthModalOpen(false),
    isProfileModalOpen,
    openProfileModal: () => setIsProfileModalOpen(true),
    closeProfileModal: () => setIsProfileModalOpen(false),
    updateProfile,
    signIn,
    registerAccount,
    registerMerchantAccount,
    requestOtpCode,
    verifyOtpSignIn,
    signOut,
    cartItems,
    customCartItems,
    cartCount,
    cartSubtotalMinor,
    isCartOpen,
    openCart: () => setIsCartOpen(true),
    closeCart: () => setIsCartOpen(false),
    addToCart,
    addCustomItemToCart,
    removeCustomCartItem,
    resolveCustomCartItemToProduct,
    updateItemQuantity,
    clearCart,
    shopConflict,
    confirmSwitchShop,
    dismissShopConflict,
    scheduleMode,
    setScheduleMode,
    requestedTimeIso,
    setRequestedTimeIso,
    paymentMethod,
    setPaymentMethod,
    selectedPickupSlot,
    setSelectedPickupSlot,
    selectPickupSlotById,
    pickupNotes,
    setPickupNotes,
    shoppingList,
    setShoppingList,
    isShoppingListOpen,
    openShoppingList: () => setIsShoppingListOpen(true),
    closeShoppingList: () => setIsShoppingListOpen(false),
    applyShoppingListToShop,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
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
