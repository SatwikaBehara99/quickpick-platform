'use client';

import {
  MerchantDashboardSummary,
  OrderStatus,
  OrderSummary,
  ProductModerationStatus,
  ProductSummary,
  ShopStatus,
  ShopSummary,
} from '@quickpick/shared-types';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { MerchantOrderCard } from '@/components/merchant/MerchantOrderCard';
import {
  ProductEditorDialog,
  ProductFormValues,
} from '@/components/merchant/ProductEditorDialog';
import {
  ShopProfileDialog,
  ShopProfileFormValues,
} from '@/components/merchant/ShopProfileDialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  ShoppingBagIcon,
  StoreIcon,
} from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import {
  createMerchantProduct,
  createMerchantShop,
  fetchMerchantOrders,
  fetchMerchantShops,
  fetchMerchantSummary,
  toggleMerchantShopOpen,
  updateMerchantOrderStatus,
  updateMerchantProduct,
  updateMerchantShopProfile,
  verifyMerchantPickupCode,
} from '@/lib/api';

type DashboardTab = 'overview' | 'orders' | 'verify' | 'products' | 'shop';

const ORDER_FILTERS: Array<{ label: string; value: 'ALL' | OrderStatus }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Pending', value: OrderStatus.PENDING },
  { label: 'Confirmed', value: OrderStatus.CONFIRMED },
  { label: 'Preparing', value: OrderStatus.PREPARING },
  { label: 'Ready for Pickup', value: OrderStatus.READY_FOR_PICKUP },
  { label: 'Completed', value: OrderStatus.PICKED_UP },
  { label: 'Rejected', value: OrderStatus.REJECTED },
];

export function MerchantDashboard() {
  const { authToken, authUser, cities, notifications } = useCustomerStore();

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [summary, setSummary] = useState<MerchantDashboardSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Order filters
  const [orderFilter, setOrderFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [orderSearch, setOrderSearch] = useState('');

  // Pickup verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifySuccessOrder, setVerifySuccessOrder] = useState<OrderSummary | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Product management state
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('All');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductSummary | null>(null);
  const [productFeedback, setProductFeedback] = useState<string | null>(null);

  // Shop onboarding / profile edit / toggle state
  const [togglingShop, setTogglingShop] = useState(false);
  const [shopFeedback, setShopFeedback] = useState<string | null>(null);
  const [shopDialogOpen, setShopDialogOpen] = useState(false);
  const [shopDialogMode, setShopDialogMode] = useState<'create' | 'edit'>('create');
  const pollingInFlightRef = useRef(false);
  const lastSeenNotifIdRef = useRef<string | null>(null);

  const activeShop = useMemo(
    () => shops.find((s) => s.id === selectedShopId) ?? shops[0] ?? null,
    [selectedShopId, shops],
  );

  const loadDashboardData = useCallback(
    async (silent = false) => {
      if (!authToken) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const merchantShops = await fetchMerchantShops(authToken);
        setShops(merchantShops);

        const resolvedShopId =
          selectedShopId && merchantShops.some((s) => s.id === selectedShopId)
            ? selectedShopId
            : (merchantShops[0]?.id ?? '');

        if (!selectedShopId && resolvedShopId) {
          setSelectedShopId(resolvedShopId);
        }

        const hasApprovedShop = merchantShops.some((s) => s.status === ShopStatus.APPROVED);
        if (!hasApprovedShop) {
          setSummary(null);
          setOrders([]);
          setError(null);
          return;
        }

        const [summaryData, ordersData] = await Promise.all([
          fetchMerchantSummary(authToken, resolvedShopId || undefined),
          fetchMerchantOrders(authToken, {
            shopId: resolvedShopId || undefined,
          }),
        ]);

        setSummary(summaryData);
        setOrders(ordersData);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load merchant dashboard.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, selectedShopId],
  );

  useEffect(() => {
    void loadDashboardData(false);
  }, [loadDashboardData]);

  // Fast 5-second background polling + immediate refresh on window focus / visibility change
  useEffect(() => {
    if (!authToken || !activeShop) return;

    const triggerSilentRefresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (pollingInFlightRef.current) return;
      pollingInFlightRef.current = true;
      void loadDashboardData(true).finally(() => {
        pollingInFlightRef.current = false;
      });
    };

    const timer = window.setInterval(triggerSilentRefresh, 5_000);
    window.addEventListener('focus', triggerSilentRefresh);
    document.addEventListener('visibilitychange', triggerSilentRefresh);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', triggerSilentRefresh);
      document.removeEventListener('visibilitychange', triggerSilentRefresh);
      pollingInFlightRef.current = false;
    };
  }, [activeShop, authToken, loadDashboardData]);

  // Immediately refresh orders & metrics whenever a new merchant notification arrives
  useEffect(() => {
    const latestId = notifications[0]?.id ?? null;
    if (!latestId) return;
    if (lastSeenNotifIdRef.current && lastSeenNotifIdRef.current !== latestId) {
      if (!pollingInFlightRef.current) {
        pollingInFlightRef.current = true;
        void loadDashboardData(true).finally(() => {
          pollingInFlightRef.current = false;
        });
      }
    }
    lastSeenNotifIdRef.current = latestId;
  }, [loadDashboardData, notifications]);

  const handleOrderStatusUpdate = async (
    orderId: string,
    status: OrderStatus,
    options?: { pickupCode?: string; rejectionReason?: string },
  ) => {
    if (!authToken) return;
    await updateMerchantOrderStatus(authToken, orderId, {
      status,
      pickupCode: options?.pickupCode,
      rejectionReason: options?.rejectionReason,
    });
    await loadDashboardData(true);
  };

  const handleVerifyPickupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setVerifyError(null);
    setVerifySuccessOrder(null);

    const trimmed = verifyCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setVerifyError('Please enter a valid 6-digit pickup verification code.');
      return;
    }

    setVerifying(true);
    try {
      const completed = await verifyMerchantPickupCode(authToken, {
        pickupCode: trimmed,
        shopId: activeShop?.id,
      });
      setVerifySuccessOrder(completed);
      setVerifyCode('');
      await loadDashboardData(true);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Pickup verification failed.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveProduct = async (values: ProductFormValues) => {
    if (!authToken || !activeShop) return;
    setProductFeedback(null);
    if (editingProduct) {
      await updateMerchantProduct(authToken, editingProduct.id, {
        ...values,
        badge: values.badge ?? null,
        imageUrl: values.imageUrl ?? null,
      });
      setProductFeedback(`Updated "${values.name}".`);
    } else {
      await createMerchantProduct(authToken, activeShop.id, values);
      setProductFeedback(`Added "${values.name}" to ${activeShop.name}.`);
    }
    await loadDashboardData(true);
  };

  const handleToggleProductAvailability = async (product: ProductSummary) => {
    if (!authToken) return;
    setProductFeedback(null);
    await updateMerchantProduct(authToken, product.id, {
      isAvailable: !product.isAvailable,
    });
    setProductFeedback(
      `${product.name} marked ${!product.isAvailable ? 'available' : 'unavailable'}.`,
    );
    await loadDashboardData(true);
  };

  const handleToggleShopOpen = async () => {
    if (!authToken || !activeShop) return;
    setTogglingShop(true);
    setShopFeedback(null);
    try {
      const updated = await toggleMerchantShopOpen(
        authToken,
        activeShop.id,
        !activeShop.isOpen,
      );
      setShops((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setShopFeedback(
        `${updated.name} is now ${updated.isOpen ? 'Open for Pickup' : 'Closed'}.`,
      );
    } catch (err) {
      setShopFeedback(err instanceof Error ? err.message : 'Unable to update shop status.');
    } finally {
      setTogglingShop(false);
    }
  };

  const handleSaveShopProfile = async (values: ShopProfileFormValues) => {
    if (!authToken) return;
    setShopFeedback(null);
    if (shopDialogMode === 'edit' && activeShop) {
      const updated = await updateMerchantShopProfile(authToken, activeShop.id, {
        name: values.name,
        category: values.category,
        neighborhood: values.neighborhood,
        tagline: values.tagline,
        description: values.description,
        address: values.address,
        prepMinutesMin: values.prepMinutesMin,
        prepMinutesMax: values.prepMinutesMax,
        openHours: values.openHours,
        pickupInstructions: values.pickupInstructions,
      });
      setShops((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setShopFeedback(`Saved updated storefront profile for "${updated.name}".`);
      return;
    }

    const city = cities.find((c) => c.id === values.cityId) ?? cities[0];
    const created = await createMerchantShop(authToken, {
      ...values,
      latitude: city?.latitude ?? 12.9716,
      longitude: city?.longitude ?? 77.5946,
    });
    setShops((prev) => [created, ...prev]);
    setSelectedShopId(created.id);
    setShopFeedback(
      `Created "${created.name}" (${created.status}). Admin approval makes it visible to nearby customers.`,
    );
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderFilter !== 'ALL' && order.status !== orderFilter) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        (order.customerName ?? '').toLowerCase().includes(q) ||
        (order.customerEmail ?? '').toLowerCase().includes(q) ||
        order.items.some((i) => i.productNameSnapshot.toLowerCase().includes(q))
      );
    });
  }, [orderFilter, orderSearch, orders]);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.READY_FOR_PICKUP),
    [orders],
  );

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.PENDING),
    [orders],
  );

  const shopProducts = useMemo(() => activeShop?.products ?? [], [activeShop]);
  const productCategories = useMemo(
    () => ['All', ...Array.from(new Set(shopProducts.map((p) => p.category)))],
    [shopProducts],
  );
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return shopProducts.filter((p) => {
      if (productCategoryFilter !== 'All' && p.category !== productCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [productCategoryFilter, productSearch, shopProducts]);

  const navTabs: Array<{ id: DashboardTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'orders', label: 'Orders', count: summary?.pendingOrders },
    { id: 'verify', label: 'Pickup Verification', count: summary?.readyForPickupOrders },
    { id: 'products', label: 'Products & Stock', count: shopProducts.length },
    { id: 'shop', label: 'Shop Settings' },
  ];

  if (loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Skeleton className="h-72" />
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={() => void loadDashboardData(false)} />;
  }

  if (shops.length === 0) {
    return (
      <>
        <EmptyState
          icon={<StoreIcon className="h-6 w-6" />}
          title="No shops linked to this merchant account"
          description={`Signed in as ${authUser?.email}. Create your storefront profile below to start accepting pre-orders after admin approval.`}
          action={
            <Button
              data-testid="merchant-create-first-shop-btn"
              onClick={() => {
                setShopDialogMode('create');
                setShopDialogOpen(true);
              }}
            >
              + Create Your Shop
            </Button>
          }
        />

        <ShopProfileDialog
          open={shopDialogOpen}
          onClose={() => setShopDialogOpen(false)}
          shop={null}
          cities={cities}
          onSave={handleSaveShopProfile}
        />
      </>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block">
        <Card className="sticky top-24 space-y-5 p-4">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              Active Storefront
            </div>
            <label htmlFor="merchant-shop-select" className="sr-only">
              Select merchant shop
            </label>
            <select
              id="merchant-shop-select"
              data-testid="merchant-shop-select"
              value={activeShop?.id ?? ''}
              onChange={(e) => setSelectedShopId(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-surface-muted px-3 py-2 text-xs font-semibold text-fg outline-none focus:border-brand"
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {activeShop && (
              <div className="flex items-center justify-between pt-1">
                <Badge variant={activeShop.isOpen ? 'success' : 'neutral'}>
                  {activeShop.isOpen ? 'Open for Pickup' : 'Closed'}
                </Badge>
                <span className="text-[11px] text-fg-muted">{activeShop.neighborhood}</span>
              </div>
            )}
          </div>

          <nav className="space-y-1 border-t border-border pt-4" aria-label="Merchant sections">
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`merchant-nav-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${active
                      ? 'bg-brand-soft font-semibold text-brand-soft-fg'
                      : 'text-fg-secondary hover:bg-surface-muted hover:text-fg'
                    }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <Badge variant={active ? 'brand' : 'neutral'}>{tab.count}</Badge>
                  )}
                </button>
              );
            })}
          </nav>
        </Card>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 space-y-6">
        {/* Top Bar (Mobile/Tablet Nav + Header Actions) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                {activeShop?.name ?? 'Merchant Dashboard'}
              </h1>
              <p className="text-xs text-fg-muted sm:text-sm">
                Signed in as <strong className="text-fg">{authUser?.fullName}</strong> · Live
                PostgreSQL fulfillment
              </p>
            </div>

            <div className="flex items-center gap-2">
              {shops.some((s) => s.status === ShopStatus.APPROVED) && (
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="merchant-add-shop-btn"
                  onClick={() => {
                    setShopDialogMode('create');
                    setShopDialogOpen(true);
                  }}
                >
                  + New Shop
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadDashboardData(true)}
                disabled={refreshing}
                data-testid="merchant-refresh-btn"
              >
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </Button>
              {activeShop && (
                <Button
                  variant={activeShop.isOpen ? 'outline' : 'primary'}
                  size="sm"
                  disabled={togglingShop || activeShop.status !== ShopStatus.APPROVED}
                  onClick={() => void handleToggleShopOpen()}
                  data-testid="header-shop-toggle"
                >
                  {activeShop.isOpen ? 'Close Shop' : 'Open Shop'}
                </Button>
              )}
            </div>
          </div>
        </div>

          {activeShop && !shops.some((s) => s.status === ShopStatus.APPROVED) ? (
            <Card
              data-testid="merchant-approval-banner"
              className="mx-auto max-w-2xl space-y-4 p-6 sm:p-8"
            >
              <Badge variant={activeShop.status === ShopStatus.PENDING_APPROVAL ? 'warning' : 'danger'}>
                {activeShop.status === ShopStatus.PENDING_APPROVAL
                  ? 'Pending Admin Approval'
                  : `Shop ${activeShop.status}`}
              </Badge>
              <h2 className="text-xl font-extrabold text-fg">
                {activeShop.status === ShopStatus.PENDING_APPROVAL
                  ? 'Your merchant application is under review'
                  : `Storefront operations are ${activeShop.status.toLowerCase()}`}
              </h2>
              <p className="text-sm text-fg-secondary">
                {activeShop.status === ShopStatus.PENDING_APPROVAL
                  ? `Shop "${activeShop.name}" (${activeShop.category}) has been submitted in Pending Approval status. Store opening, incoming pre-orders, pickup OTP verification, and catalog management unlock automatically once an administrator approves your shop.`
                  : `Shop "${activeShop.name}" is currently marked ${activeShop.status.toLowerCase()}. Contact a Quick Pick administrator before resuming storefront operations.`}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  size="sm"
                  onClick={() => void loadDashboardData(true)}
                  disabled={refreshing}
                  data-testid="merchant-refresh-approval-btn"
                >
                  {refreshing ? 'Checking Status...' : 'Check Approval Status'}
                </Button>
              </div>
            </Card>
          ) : (
            <>
          {activeShop && activeShop.status !== ShopStatus.APPROVED && (
            <div
              data-testid="merchant-approval-banner"
              className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              {activeShop.status === ShopStatus.PENDING_APPROVAL ? (
                <>
                  <strong>Pending Admin Approval:</strong> Your shop profile is under review. Live storefront opening and incoming customer pre-orders activate as soon as the platform administrator approves your shop.
                </>
              ) : (
                <>
                  <strong>Shop {activeShop.status}:</strong> Storefront operations are paused until approved/reactivated by an administrator.
                </>
              )}
            </div>
          )}

          {/* Mobile & Tablet Shop Switcher + Tabs */}
          <div className="space-y-2.5 lg:hidden">
            {shops.length > 1 && (
              <select
                aria-label="Select storefront"
                value={activeShop?.id ?? ''}
                onChange={(e) => setSelectedShopId(e.target.value)}
                className="w-full rounded-xl border border-border-strong bg-surface px-3 py-2 text-xs font-semibold text-fg"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.isOpen ? 'Open' : 'Closed'})
                  </option>
                ))}
              </select>
            )}

            <div className="flex gap-2 overflow-x-auto pb-1">
              {navTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${active
                        ? 'bg-brand text-white'
                        : 'border border-border bg-surface text-fg-secondary'
                      }`}
                  >
                    {tab.label}
                    {tab.count !== undefined && tab.count > 0 ? ` (${tab.count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {shopFeedback && (
            <div className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-2.5 text-xs font-semibold text-brand-soft-fg">
              {shopFeedback}
            </div>
          )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && summary && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Today&apos;s Sales
                </div>
                <div
                  data-testid="metric-today-sales"
                  className="mt-2 text-2xl font-extrabold text-fg"
                >
                  {formatPriceMinor(summary.todaySalesMinor)}
                </div>
                <div className="mt-1 text-xs text-fg-muted">
                  Across {summary.todayOrdersCount} active orders today
                </div>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Total Orders
                </div>
                <div
                  data-testid="metric-total-orders"
                  className="mt-2 text-2xl font-extrabold text-fg"
                >
                  {summary.totalOrders}
                </div>
                <div className="mt-1 text-xs text-fg-muted">
                  {summary.completedOrders} completed · {summary.cancelledOrRejectedOrders}{' '}
                  cancelled/rejected
                </div>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Shop Status
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Badge variant={activeShop?.isOpen ? 'success' : 'neutral'}>
                    {activeShop?.isOpen ? 'Open for Pickup' : 'Closed'}
                  </Badge>
                </div>
                <div className="mt-2 text-xs text-fg-muted">
                  {activeShop?.openHours} · Prep {activeShop?.prepMinutesMin}–
                  {activeShop?.prepMinutesMax} mins
                </div>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Pending Review
                </div>
                <div
                  data-testid="metric-pending-orders"
                  className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-400"
                >
                  {summary.pendingOrders}
                </div>
                <div className="mt-1 text-xs text-fg-muted">Awaiting merchant acceptance</div>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Preparing
                </div>
                <div
                  data-testid="metric-preparing-orders"
                  className="mt-2 text-2xl font-extrabold text-brand"
                >
                  {summary.preparingOrders + summary.confirmedOrders}
                </div>
                <div className="mt-1 text-xs text-fg-muted">
                  {summary.confirmedOrders} confirmed · {summary.preparingOrders} preparing
                </div>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Ready for Pickup
                </div>
                <div
                  data-testid="metric-ready-orders"
                  className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400"
                >
                  {summary.readyForPickupOrders}
                </div>
                <div className="mt-1 text-xs text-fg-muted">Waiting for customer pickup code</div>
              </Card>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-fg">Pending Orders Needing Action</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  View all orders →
                </button>
              </div>

              {pendingOrders.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBagIcon className="h-5 w-5" />}
                  title="No pending orders right now"
                  description="New customer pre-orders will appear here for acceptance or preparation."
                />
              ) : (
                <div className="space-y-4">
                  {pendingOrders.slice(0, 3).map((order) => (
                    <MerchantOrderCard
                      key={order.id}
                      order={order}
                      onUpdateStatus={handleOrderStatusUpdate}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-5">
            <Card className="space-y-4 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search by order #, customer name, or item..."
                    className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ORDER_FILTERS.map((f) => {
                  const active = orderFilter === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setOrderFilter(f.value)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active
                          ? 'bg-fg text-canvas'
                          : 'bg-surface-muted text-fg-secondary hover:text-fg'
                        }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </Card>

            {filteredOrders.length === 0 ? (
              <EmptyState
                icon={<ShoppingBagIcon className="h-5 w-5" />}
                title="No orders match this filter"
                description="Try switching order status filters or clearing your search query."
                action={
                  orderFilter !== 'ALL' || orderSearch ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOrderFilter('ALL');
                        setOrderSearch('');
                      }}
                    >
                      Show all orders
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <MerchantOrderCard
                    key={order.id}
                    order={order}
                    onUpdateStatus={handleOrderStatusUpdate}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* PICKUP VERIFICATION TAB */}
        {activeTab === 'verify' && (
          <div className="space-y-6">
            <Card className="p-6 sm:p-8">
              <div className="max-w-lg space-y-4">
                <div className="space-y-1">
                  <Badge variant="brand">Counter Handoff</Badge>
                  <h2 className="text-xl font-extrabold tracking-tight text-fg">
                    Verify Customer Pickup Code
                  </h2>
                  <p className="text-sm text-fg-secondary">
                    Ask the customer for their 6-digit pickup code. Verification validates against
                    PostgreSQL and completes the order.
                  </p>
                </div>

                <form
                  onSubmit={handleVerifyPickupSubmit}
                  className="flex flex-col gap-3 sm:flex-row"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    aria-label="6-digit pickup verification code"
                    data-testid="verify-pickup-input"
                    className="h-12 flex-1 rounded-xl border border-border-strong bg-surface-muted px-4 font-mono text-xl font-extrabold tracking-[0.35em] text-fg placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/20"
                  />
                  <Button
                    type="submit"
                    size="lg"
                    disabled={verifying}
                    data-testid="verify-pickup-submit"
                  >
                    {verifying ? 'Verifying...' : 'Verify & Complete'}
                  </Button>
                </form>

                {verifyError && (
                  <div
                    role="alert"
                    data-testid="verify-pickup-error"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                  >
                    {verifyError}
                  </div>
                )}

                {verifySuccessOrder && (
                  <div
                    data-testid="verify-pickup-success"
                    className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <CheckCircleIcon className="h-5 w-5" />
                      Order {verifySuccessOrder.orderNumber} marked PICKED_UP
                    </div>
                    <p className="mt-1 text-xs">
                      Customer: <strong>{verifySuccessOrder.customerName}</strong> · Total{' '}
                      <strong>{formatPriceMinor(verifySuccessOrder.totalMinor)}</strong>
                    </p>
                  </div>
                )}
              </div>
            </Card>

            <div className="space-y-3">
              <h3 className="text-base font-bold text-fg">
                Orders Ready for Pickup ({readyOrders.length})
              </h3>
              {readyOrders.length === 0 ? (
                <EmptyState
                  icon={<ClockIcon className="h-5 w-5" />}
                  title="No orders waiting at pickup counter"
                  description="Mark preparing orders as Ready for Pickup in the Orders tab when packed."
                />
              ) : (
                <div className="space-y-4">
                  {readyOrders.map((order) => (
                    <MerchantOrderCard
                      key={order.id}
                      order={order}
                      onUpdateStatus={handleOrderStatusUpdate}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PRODUCTS & INVENTORY TAB */}
        {activeTab === 'products' && (
          <div className="space-y-5">
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-3">
                <div className="relative min-w-[200px] flex-1">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search shop products..."
                    className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                  />
                </div>

                <select
                  aria-label="Filter product category"
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
                >
                  {productCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                size="sm"
                data-testid="add-product-btn"
                onClick={() => {
                  setEditingProduct(null);
                  setEditorOpen(true);
                }}
              >
                + Add Product
              </Button>
            </Card>

            {productFeedback && (
              <div className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-2.5 text-xs font-semibold text-brand-soft-fg">
                {productFeedback}
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <EmptyState
                icon={<ShoppingBagIcon className="h-5 w-5" />}
                title="No products found"
                description="Add products to your storefront catalog or adjust your search filter."
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingProduct(null);
                      setEditorOpen(true);
                    }}
                  >
                    + Add First Product
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {filteredProducts.map((product) => {
                  const inStock = product.isAvailable && product.stockCount > 0;
                  return (
                    <Card
                      key={product.id}
                      data-testid={`merchant-product-${product.id}`}
                      className="flex flex-col justify-between p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="neutral">{product.category}</Badge>
                            <Badge variant={inStock ? 'success' : 'danger'}>
                              {!product.isAvailable
                                ? 'Disabled'
                                : product.stockCount <= 0
                                  ? 'Out of stock'
                                  : `Stock: ${product.stockCount}`}
                            </Badge>
                            {product.moderationStatus &&
                              product.moderationStatus !== ProductModerationStatus.APPROVED && (
                                <Badge
                                  variant={
                                    product.moderationStatus === ProductModerationStatus.REJECTED
                                      ? 'danger'
                                      : 'warning'
                                  }
                                >
                                  {product.moderationStatus === ProductModerationStatus.REJECTED
                                    ? 'Rejected by Admin'
                                    : 'Pending Review'}
                                </Badge>
                              )}
                          </div>
                          <h3 className="text-base font-bold text-fg">{product.name}</h3>
                          {product.description && (
                            <p className="line-clamp-2 text-xs text-fg-secondary">
                              {product.description}
                            </p>
                          )}
                        </div>

                        {product.imageUrl && (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="h-14 w-14 shrink-0 rounded-xl border border-border object-cover"
                          />
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                        <div>
                          <span className="text-base font-extrabold text-fg">
                            {formatPriceMinor(product.priceMinor, product.currency)}
                          </span>
                          <span className="ml-1.5 text-xs text-fg-muted">
                            · {product.unitLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            data-testid={`toggle-product-${product.id}`}
                            onClick={() => void handleToggleProductAvailability(product)}
                          >
                            {product.isAvailable ? 'Disable' : 'Enable'}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            data-testid={`edit-product-${product.id}`}
                            onClick={() => {
                              setEditingProduct(product);
                              setEditorOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SHOP SETTINGS TAB */}
        {activeTab === 'shop' && activeShop && (
          <Card className="space-y-6 p-6 sm:p-8">
            <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">{activeShop.category}</Badge>
                  <Badge variant="brand">{activeShop.status}</Badge>
                  <Badge variant={activeShop.isOpen ? 'success' : 'neutral'}>
                    {activeShop.isOpen ? 'Open for Pickup' : 'Closed'}
                  </Badge>
                </div>
                <h2 className="text-xl font-extrabold text-fg">{activeShop.name}</h2>
                <p className="text-sm text-fg-secondary">{activeShop.tagline}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  data-testid="edit-shop-profile-btn"
                  onClick={() => {
                    setShopDialogMode('edit');
                    setShopDialogOpen(true);
                  }}
                >
                  Edit Profile
                </Button>
                <Button
                  variant={activeShop.isOpen ? 'outline' : 'primary'}
                  disabled={togglingShop}
                  data-testid="shop-settings-toggle"
                  onClick={() => void handleToggleShopOpen()}
                >
                  {togglingShop
                    ? 'Updating...'
                    : activeShop.isOpen
                      ? 'Set Shop Closed'
                      : 'Set Shop Open'}
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-surface-muted p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  <MapPinIcon className="h-3.5 w-3.5 text-brand" />
                  Address & Neighborhood
                </div>
                <div className="mt-1.5 text-sm font-semibold text-fg">
                  {activeShop.address}
                </div>
                <div className="text-xs text-fg-muted">{activeShop.neighborhood}</div>
              </div>

              <div className="rounded-2xl border border-border bg-surface-muted p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  <ClockIcon className="h-3.5 w-3.5 text-brand" />
                  Operating Hours & Prep Time
                </div>
                <div className="mt-1.5 text-sm font-semibold text-fg">
                  {activeShop.openHours}
                </div>
                <div className="text-xs text-fg-muted">
                  Estimated prep: {activeShop.prepMinutesMin}–{activeShop.prepMinutesMax} mins
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-surface-muted p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Customer Pickup Instructions
              </div>
              <p className="mt-1 text-sm text-fg-secondary">{activeShop.pickupInstructions}</p>
            </div>
          </Card>
        )}
            </>
          )}
      </div>

      <ProductEditorDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        product={editingProduct}
        onSave={handleSaveProduct}
      />

      <ShopProfileDialog
        open={shopDialogOpen}
        onClose={() => setShopDialogOpen(false)}
        shop={shopDialogMode === 'edit' ? activeShop : null}
        cities={cities}
        onSave={handleSaveShopProfile}
      />
    </div>
  );
}
