import {
  CitySummary,
  MerchantDashboardSummary,
  OrderStatus,
  OrderSummary,
  ProductSummary,
  ShopSummary,
  UserRole,
  UserSummary,
} from '@quickpick/shared-types';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import {
  CreateMerchantShopPayload,
  createMerchantProduct,
  createMerchantShop,
  fetchCities,
  fetchMe,
  fetchMerchantOrders,
  fetchMerchantShops,
  fetchMerchantSummary,
  loginMerchant,
  MerchantApiError,
  registerMerchant,
  RegisterMerchantPayload,
  toggleMerchantShopOpen,
  updateMerchantOrderStatus,
  updateMerchantProduct,
  updateMerchantShopProfile,
  UpdateMerchantShopProfilePayload,
  updateMyProfile,
  verifyMerchantPickupCode,
} from '../lib/api';
import { ShopStatus } from '@quickpick/shared-types';
import { ValidatedProductPayload } from '../lib/format';
import { getSecureItem, removeSecureItem, setSecureItem } from '../lib/storage';

const MERCHANT_TOKEN_KEY = 'quickpick_merchant_mobile_token';
const MERCHANT_SHOP_KEY = 'quickpick_merchant_selected_shop_id';

interface MerchantAppContextValue {
  authToken: string | null;
  authUser: UserSummary | null;
  authLoading: boolean;
  sessionRestoreError: string | null;
  shops: ShopSummary[];
  hasApprovedShop: boolean;
  cities: CitySummary[];
  activeShop: ShopSummary | null;
  selectedShopId: string;
  setSelectedShopId: (shopId: string) => void;
  summary: MerchantDashboardSummary | null;
  orders: OrderSummary[];
  dataLoading: boolean;
  refreshing: boolean;
  dataError: string | null;
  retryRestoreSession: () => Promise<void>;
  reloadCities: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<UserSummary>;
  registerAccount: (payload: RegisterMerchantPayload) => Promise<UserSummary>;
  signOut: () => Promise<void>;
  refreshDashboard: (silent?: boolean) => Promise<void>;
  changeOrderStatus: (
    orderId: string,
    status: OrderStatus,
    rejectionReason?: string,
  ) => Promise<OrderSummary>;
  updateProfile: (payload: {
    fullName?: string;
    phone?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    pincode?: string;
    profileNote?: string;
  }) => Promise<UserSummary>;
  verifyPickupCode: (pickupCode: string) => Promise<OrderSummary>;
  toggleShopOpen: () => Promise<ShopSummary | null>;
  createShop: (payload: CreateMerchantShopPayload) => Promise<ShopSummary>;
  updateShopProfile: (
    shopId: string,
    payload: UpdateMerchantShopProfilePayload,
  ) => Promise<ShopSummary>;
  saveProduct: (
    payload: ValidatedProductPayload,
    editingProductId?: string,
  ) => Promise<ProductSummary>;
  toggleProductAvailability: (product: ProductSummary) => Promise<ProductSummary>;
}

const MerchantAppContext = createContext<MerchantAppContextValue | null>(null);

export function MerchantAppProvider({ children }: { children: React.ReactNode }) {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<UserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionRestoreError, setSessionRestoreError] = useState<string | null>(null);

  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [selectedShopId, setSelectedShopIdState] = useState<string>('');
  const setSelectedShopId = useCallback((shopId: string) => {
    setSelectedShopIdState(shopId);
    if (shopId) {
      void setSecureItem(MERCHANT_SHOP_KEY, shopId);
    } else {
      void removeSecureItem(MERCHANT_SHOP_KEY);
    }
  }, []);
  const [summary, setSummary] = useState<MerchantDashboardSummary | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const restoreSession = useCallback(async () => {
    if (mountedRef.current) {
      setAuthLoading(true);
      setSessionRestoreError(null);
    }
    try {
      const [stored, savedShopId] = await Promise.all([
        getSecureItem(MERCHANT_TOKEN_KEY),
        getSecureItem(MERCHANT_SHOP_KEY),
      ]);
      if (savedShopId && mountedRef.current) {
        setSelectedShopIdState(savedShopId);
      }
      if (!stored) {
        if (mountedRef.current) {
          setAuthToken(null);
          setAuthUser(null);
          setAuthLoading(false);
        }
        return;
      }
      const me = await fetchMe(stored);
      if (me.role !== UserRole.MERCHANT) {
        await Promise.all([
          removeSecureItem(MERCHANT_TOKEN_KEY),
          removeSecureItem(MERCHANT_SHOP_KEY),
        ]);
        if (mountedRef.current) {
          setAuthToken(null);
          setAuthUser(null);
          setSelectedShopIdState('');
        }
        return;
      }
      if (mountedRef.current) {
        setAuthToken(stored);
        setAuthUser(me);
        setSessionRestoreError(null);
      }
    } catch (err) {
      // Clear stored token only on explicit auth/role rejection; preserve during offline restarts
      if (
        err instanceof MerchantApiError &&
        (err.statusCode === 401 || err.statusCode === 403)
      ) {
        await Promise.all([
          removeSecureItem(MERCHANT_TOKEN_KEY),
          removeSecureItem(MERCHANT_SHOP_KEY),
        ]);
        if (mountedRef.current) {
          setAuthToken(null);
          setAuthUser(null);
          setSelectedShopIdState('');
          setSessionRestoreError(null);
        }
      } else if (mountedRef.current) {
        const message =
          err instanceof Error
            ? err.message
            : 'Network unavailable while restoring session.';
        setSessionRestoreError(message);
        setDataError(message);
      }
    } finally {
      if (mountedRef.current) setAuthLoading(false);
    }
  }, []);

  // Restore saved JWT session safely and enforce MERCHANT role
  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const activeShop = useMemo(
    () => shops.find((s) => s.id === selectedShopId) ?? shops[0] ?? null,
    [selectedShopId, shops],
  );
  const hasApprovedShop = useMemo(
    () => shops.some((s) => s.status === ShopStatus.APPROVED),
    [shops],
  );

  const refreshDashboard = useCallback(
    async (silent = false) => {
      if (!authToken || authUser?.role !== UserRole.MERCHANT) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setDataLoading(true);
      }
      setDataError(null);
      try {
        const shopList = await fetchMerchantShops(authToken);
        setShops(shopList);
        const approvedAvailable = shopList.some((s) => s.status === ShopStatus.APPROVED);
        const targetShopId =
          (selectedShopId && shopList.some((s) => s.id === selectedShopId)
            ? selectedShopId
            : shopList[0]?.id) ?? '';
        if (targetShopId && targetShopId !== selectedShopId) {
          setSelectedShopId(targetShopId);
        }

        if (!approvedAvailable) {
          setSummary(null);
          setOrders([]);
          return;
        }

        const [summaryData, orderList] = await Promise.all([
          fetchMerchantSummary(authToken, targetShopId || undefined),
          fetchMerchantOrders(authToken, { shopId: targetShopId || undefined }),
        ]);
        setSummary(summaryData);
        setOrders(orderList);
      } catch (err) {
        setDataError(
          err instanceof Error ? err.message : 'Unable to sync merchant dashboard data.',
        );
      } finally {
        setDataLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, authUser?.role, selectedShopId],
  );

  useEffect(() => {
    if (authToken && authUser?.role === UserRole.MERCHANT) {
      void refreshDashboard(false);
    } else {
      setShops([]);
      setSummary(null);
      setOrders([]);
    }
  }, [authToken, authUser?.role, refreshDashboard]);

  const [cities, setCities] = useState<CitySummary[]>([]);
  const pollingInFlightRef = useRef(false);

  const reloadCities = useCallback(async () => {
    try {
      const list = await fetchCities();
      if (mountedRef.current) {
        setCities(list);
      }
    } catch {
      // Non-blocking fallback when offline during startup
    }
  }, []);

  useEffect(() => {
    void reloadCities();
  }, [reloadCities]);

  useEffect(() => {
    if (!authToken || authUser?.role !== UserRole.MERCHANT) {
      return;
    }

    let appActive = AppState.currentState === 'active';
    const triggerSilentSync = () => {
      if (!appActive) return;
      const webDoc = (globalThis as { document?: { hidden?: boolean } }).document;
      if (webDoc?.hidden) return;
      if (pollingInFlightRef.current) return;
      pollingInFlightRef.current = true;
      void refreshDashboard(true).finally(() => {
        pollingInFlightRef.current = false;
      });
    };

    const sub = AppState.addEventListener('change', (nextState) => {
      const becameActive = !appActive && nextState === 'active';
      appActive = nextState === 'active';
      if (becameActive) {
        triggerSilentSync();
      }
    });

    const intervalId = setInterval(triggerSilentSync, 6000);

    return () => {
      clearInterval(intervalId);
      sub.remove();
    };
  }, [authToken, authUser?.role, refreshDashboard]);

  const signIn = useCallback(async (email: string, password: string): Promise<UserSummary> => {
    const auth = await loginMerchant(email, password);
    if (auth.user.role !== UserRole.MERCHANT) {
      throw new Error(
        'This account is not a merchant account. Please use the Customer app or Admin portal.',
      );
    }
    await removeSecureItem(MERCHANT_SHOP_KEY);
    await setSecureItem(MERCHANT_TOKEN_KEY, auth.accessToken);
    setSessionRestoreError(null);
    setSelectedShopIdState('');
    setAuthToken(auth.accessToken);
    setAuthUser(auth.user);
    return auth.user;
  }, []);

  const registerAccount = useCallback(
    async (payload: RegisterMerchantPayload): Promise<UserSummary> => {
      const auth = await registerMerchant(payload);
      await removeSecureItem(MERCHANT_SHOP_KEY);
      await setSecureItem(MERCHANT_TOKEN_KEY, auth.accessToken);
      setSessionRestoreError(null);
      setSelectedShopIdState('');
      setAuthToken(auth.accessToken);
      setAuthUser(auth.user);
      return auth.user;
    },
    [],
  );

  const signOut = useCallback(async () => {
    await Promise.all([
      removeSecureItem(MERCHANT_TOKEN_KEY),
      removeSecureItem(MERCHANT_SHOP_KEY),
    ]);
    setAuthToken(null);
    setAuthUser(null);
    setSessionRestoreError(null);
    setShops([]);
    setSelectedShopIdState('');
    setSummary(null);
    setOrders([]);
    setDataError(null);
  }, []);

  const changeOrderStatus = useCallback(
    async (
      orderId: string,
      status: OrderStatus,
      rejectionReason?: string,
    ): Promise<OrderSummary> => {
      if (!authToken) throw new Error('Merchant authentication required.');
      const updated = await updateMerchantOrderStatus(
        authToken,
        orderId,
        status,
        rejectionReason,
      );
      await refreshDashboard(true);
      return updated;
    },
    [authToken, refreshDashboard],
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
      if (!authToken) throw new Error('Merchant authentication required.');
      const updated = await updateMyProfile(authToken, payload);
      setAuthUser(updated);
      return updated;
    },
    [authToken],
  );

  const verifyPickupCode = useCallback(
    async (pickupCode: string): Promise<OrderSummary> => {
      if (!authToken) throw new Error('Merchant authentication required.');
      const verified = await verifyMerchantPickupCode(
        authToken,
        pickupCode,
        activeShop?.id,
      );
      await refreshDashboard(true);
      return verified;
    },
    [activeShop?.id, authToken, refreshDashboard],
  );

  const toggleShopOpen = useCallback(async (): Promise<ShopSummary | null> => {
    if (!authToken || !activeShop) return null;
    const updated = await toggleMerchantShopOpen(
      authToken,
      activeShop.id,
      !activeShop.isOpen,
    );
    await refreshDashboard(true);
    return updated;
  }, [activeShop, authToken, refreshDashboard]);

  const saveProduct = useCallback(
    async (
      payload: ValidatedProductPayload,
      editingProductId?: string,
    ): Promise<ProductSummary> => {
      if (!authToken || !activeShop) {
        throw new Error('Select a merchant shop first.');
      }
      const saved = editingProductId
        ? await updateMerchantProduct(authToken, editingProductId, payload)
        : await createMerchantProduct(authToken, activeShop.id, payload);
      await refreshDashboard(true);
      return saved;
    },
    [activeShop, authToken, refreshDashboard],
  );

  const toggleProductAvailability = useCallback(
    async (product: ProductSummary): Promise<ProductSummary> => {
      if (!authToken) throw new Error('Merchant authentication required.');
      const updated = await updateMerchantProduct(authToken, product.id, {
        isAvailable: !product.isAvailable,
      });
      await refreshDashboard(true);
      return updated;
    },
    [authToken, refreshDashboard],
  );

  const createShop = useCallback(
    async (payload: CreateMerchantShopPayload): Promise<ShopSummary> => {
      if (!authToken) throw new Error('Merchant authentication required.');
      const created = await createMerchantShop(authToken, payload);
      await refreshDashboard(true);
      setSelectedShopId(created.id);
      return created;
    },
    [authToken, refreshDashboard, setSelectedShopId],
  );

  const updateShopProfile = useCallback(
    async (
      shopId: string,
      payload: UpdateMerchantShopProfilePayload,
    ): Promise<ShopSummary> => {
      if (!authToken) throw new Error('Merchant authentication required.');
      const updated = await updateMerchantShopProfile(authToken, shopId, payload);
      await refreshDashboard(true);
      return updated;
    },
    [authToken, refreshDashboard],
  );

  const value = useMemo<MerchantAppContextValue>(
    () => ({
      authToken,
      authUser,
      authLoading,
      sessionRestoreError,
      shops,
      hasApprovedShop,
      cities,
      activeShop,
      selectedShopId,
      setSelectedShopId,
      summary,
      orders,
      dataLoading,
      refreshing,
      dataError,
      retryRestoreSession: restoreSession,
      reloadCities,
      signIn,
      registerAccount,
      signOut,
      refreshDashboard,
      changeOrderStatus,
      updateProfile,
      verifyPickupCode,
      toggleShopOpen,
      createShop,
      updateShopProfile,
      saveProduct,
      toggleProductAvailability,
    }),
    [
      activeShop,
      authLoading,
      authToken,
      authUser,
      changeOrderStatus,
      cities,
      createShop,
      dataError,
      dataLoading,
      hasApprovedShop,
      orders,
      refreshDashboard,
      refreshing,
      registerAccount,
      reloadCities,
      restoreSession,
      sessionRestoreError,
      updateProfile,
      saveProduct,
      selectedShopId,
      shops,
      signIn,
      signOut,
      summary,
      toggleProductAvailability,
      toggleShopOpen,
      updateShopProfile,
      verifyPickupCode,
    ],
  );

  return (
    <MerchantAppContext.Provider value={value}>
      {children}
    </MerchantAppContext.Provider>
  );
}

export function useMerchantApp(): MerchantAppContextValue {
  const ctx = useContext(MerchantAppContext);
  if (!ctx) {
    throw new Error('useMerchantApp must be used within MerchantAppProvider');
  }
  return ctx;
}
