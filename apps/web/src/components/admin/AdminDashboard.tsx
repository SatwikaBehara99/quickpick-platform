'use client';

import {
  ActivityLogRecord,
  AdminAnalyticsData,
  AdminOrderRecord,
  AdminOverviewMetrics,
  AdminPaymentRecord,
  AdminProductRecord,
  AdminShopDetail,
  AdminShopRecord,
  AdminUserDetail,
  AdminUserRecord,
  OrderStatus,
  PaginatedResponse,
  PaymentMethod,
  ProductModerationStatus,
  ShopStatus,
  SupportTicketRecord,
  SupportTicketStatus,
  UserRole,
} from '@quickpick/shared-types';
import React, { useCallback, useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  BarChartIcon,
  BellIcon,
  SearchIcon,
  ShieldIcon,
  ShoppingBagIcon,
  StoreIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import {
  fetchAdminActivityLogs,
  fetchAdminAnalytics,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminPayments,
  fetchAdminProducts,
  fetchAdminShopDetail,
  fetchAdminShops,
  fetchAdminSupportTickets,
  fetchAdminUserDetail,
  fetchAdminUsers,
  moderateAdminProduct,
  updateAdminShopStatus,
  updateAdminSupportTicket,
  updateAdminUserStatus,
} from '@/lib/api';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminConfirmDialog, AdminConfirmState } from './AdminConfirmDialog';
import {
  AdminActivityPanel,
  AdminPaymentsPanel,
  AdminSupportTicketsPanel,
} from './AdminCrmPanels';
import {
  AdminOrderDetailDialog,
  AdminShopDetailDialog,
  AdminUserDetailDialog,
  MODERATION_BADGE,
  ORDER_STATUS_BADGE,
  PaginationBar,
  SHOP_STATUS_BADGE,
} from './AdminDetailDialogs';

type AdminTab =
  | 'overview'
  | 'shops'
  | 'users'
  | 'orders'
  | 'payments'
  | 'support'
  | 'activity'
  | 'products'
  | 'analytics';

const PAGE_SIZE = 12;

/** Full Admin Governance Console with PostgreSQL oversight, moderation, and analytics. */
export function AdminDashboard() {
  const { authUser, authToken } = useCustomerStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewMetrics | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);

  // Shops state
  const [shopsPageData, setShopsPageData] = useState<PaginatedResponse<AdminShopRecord> | null>(
    null,
  );
  const [shopSearch, setShopSearch] = useState('');
  const [shopStatusFilter, setShopStatusFilter] = useState<string>('ALL');
  const [shopPage, setShopPage] = useState(1);

  // Accounts state
  const [usersPageData, setUsersPageData] = useState<PaginatedResponse<AdminUserRecord> | null>(
    null,
  );
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('ALL');
  const [userPage, setUserPage] = useState(1);

  // Orders state
  const [ordersPageData, setOrdersPageData] =
    useState<PaginatedResponse<AdminOrderRecord> | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [orderDateTo, setOrderDateTo] = useState('');
  const [orderPage, setOrderPage] = useState(1);

  // Products state
  const [productsPageData, setProductsPageData] =
    useState<PaginatedResponse<AdminProductRecord> | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productModFilter, setProductModFilter] = useState<string>('ALL');
  const [productPage, setProductPage] = useState(1);

  // CRM Payments, Support, Activity state
  const [paymentsPageData, setPaymentsPageData] =
    useState<PaginatedResponse<AdminPaymentRecord> | null>(null);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('ALL');
  const [paymentPage, setPaymentPage] = useState(1);
  const [ticketsPageData, setTicketsPageData] =
    useState<PaginatedResponse<SupportTicketRecord> | null>(null);
  const [ticketPage, setTicketPage] = useState(1);
  const [activityPageData, setActivityPageData] =
    useState<PaginatedResponse<ActivityLogRecord> | null>(null);
  const [activityPage, setActivityPage] = useState(1);

  // Global feedback, loading, detail modals, confirm modal
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<AdminConfirmState | null>(null);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  const [inspectedShop, setInspectedShop] = useState<AdminShopDetail | null>(null);
  const [inspectedUser, setInspectedUser] = useState<AdminUserDetail | null>(null);
  const [inspectedOrder, setInspectedOrder] = useState<AdminOrderRecord | null>(null);

  const loadCoreData = useCallback(
    async (silent = false) => {
      if (!authToken) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [
          overviewRes,
          analyticsRes,
          shopsRes,
          usersRes,
          ordersRes,
          productsRes,
          paymentsRes,
          ticketsRes,
          activityRes,
        ] = await Promise.all([
          fetchAdminOverview(authToken),
          fetchAdminAnalytics(authToken),
          fetchAdminShops(authToken, {
            search: shopSearch.trim() || undefined,
            status:
              shopStatusFilter !== 'ALL' ? (shopStatusFilter as ShopStatus) : undefined,
            page: shopPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminUsers(authToken, {
            search: userSearch.trim() || undefined,
            role: userRoleFilter !== 'ALL' ? (userRoleFilter as UserRole) : undefined,
            status:
              userStatusFilter !== 'ALL'
                ? (userStatusFilter as 'ACTIVE' | 'SUSPENDED')
                : undefined,
            page: userPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminOrders(authToken, {
            search: orderSearch.trim() || undefined,
            status:
              orderStatusFilter !== 'ALL' ? (orderStatusFilter as OrderStatus) : undefined,
            dateFrom: orderDateFrom || undefined,
            dateTo: orderDateTo || undefined,
            page: orderPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminProducts(authToken, {
            search: productSearch.trim() || undefined,
            moderationStatus:
              productModFilter !== 'ALL'
                ? (productModFilter as ProductModerationStatus)
                : undefined,
            page: productPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminPayments(authToken, {
            paymentMethod:
              paymentMethodFilter !== 'ALL'
                ? (paymentMethodFilter as PaymentMethod)
                : undefined,
            page: paymentPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminSupportTickets(authToken, {
            page: ticketPage,
            pageSize: PAGE_SIZE,
          }),
          fetchAdminActivityLogs(authToken, {
            page: activityPage,
            pageSize: PAGE_SIZE,
          }),
        ]);

        setOverview(overviewRes);
        setAnalytics(analyticsRes);
        setShopsPageData(shopsRes);
        setUsersPageData(usersRes);
        setOrdersPageData(ordersRes);
        setProductsPageData(productsRes);
        setPaymentsPageData(paymentsRes);
        setTicketsPageData(ticketsRes);
        setActivityPageData(activityRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load admin console data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      activityPage,
      authToken,
      orderDateFrom,
      orderDateTo,
      orderPage,
      orderSearch,
      orderStatusFilter,
      paymentMethodFilter,
      paymentPage,
      productModFilter,
      productPage,
      productSearch,
      shopPage,
      shopSearch,
      shopStatusFilter,
      ticketPage,
      userPage,
      userRoleFilter,
      userSearch,
      userStatusFilter,
    ],
  );

  useEffect(() => {
    void loadCoreData(false);
  }, [loadCoreData]);

  const executeConfirmedAction = async (
    action: () => Promise<void>,
    successMessage: string,
  ) => {
    setConfirmSubmitting(true);
    setFeedback(null);
    try {
      await action();
      setConfirmState(null);
      setFeedback(successMessage);
      await loadCoreData(true);
    } catch (err) {
      setConfirmState(null);
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const requestShopStatusChange = (shop: AdminShopRecord, nextStatus: ShopStatus) => {
    const labelMap: Record<ShopStatus, { title: string; confirm: string; variant: 'primary' | 'danger' }> = {
      [ShopStatus.APPROVED]: {
        title: `Approve ${shop.name}?`,
        confirm: 'Approve Shop',
        variant: 'primary',
      },
      [ShopStatus.REJECTED]: {
        title: `Reject ${shop.name}?`,
        confirm: 'Reject Application',
        variant: 'danger',
      },
      [ShopStatus.SUSPENDED]: {
        title: `Suspend ${shop.name}?`,
        confirm: 'Suspend Shop',
        variant: 'danger',
      },
      [ShopStatus.PENDING_APPROVAL]: {
        title: `Move ${shop.name} to Pending Review?`,
        confirm: 'Set Pending',
        variant: 'primary',
      },
    };
    const cfg = labelMap[nextStatus];
    setConfirmState({
      title: cfg.title,
      subtitle: `${shop.ownerName} (${shop.ownerEmail})`,
      description:
        nextStatus === ShopStatus.APPROVED
          ? 'Approved shops become visible to nearby customers and can accept new pre-orders.'
          : 'Non-approved shops are hidden from customer discovery and blocked from receiving new customer pre-orders.',
      confirmLabel: cfg.confirm,
      variant: cfg.variant,
      onConfirm: async () => {
        if (!authToken) return;
        await executeConfirmedAction(
          async () => {
            await updateAdminShopStatus(authToken, shop.id, nextStatus);
          },
          `Updated ${shop.name} status to ${nextStatus}.`,
        );
      },
    });
  };

  const requestUserStatusChange = (user: AdminUserRecord) => {
    const nextActive = !user.isActive;
    setConfirmState({
      title: nextActive ? `Reactivate ${user.fullName}?` : `Suspend ${user.fullName}?`,
      subtitle: `${user.email} · ${user.role}`,
      description: nextActive
        ? 'Reactivating restores sign-in and platform access while keeping full historical data.'
        : 'Suspending prevents this account from signing in or using authenticated APIs while preserving historical orders and records.',
      confirmLabel: nextActive ? 'Reactivate Account' : 'Suspend Account',
      variant: nextActive ? 'primary' : 'danger',
      onConfirm: async () => {
        if (!authToken) return;
        await executeConfirmedAction(
          async () => {
            await updateAdminUserStatus(authToken, user.id, nextActive);
          },
          `${user.fullName} is now ${nextActive ? 'active' : 'suspended'}.`,
        );
      },
    });
  };

  const requestProductModeration = (
    product: AdminProductRecord,
    payload: { moderationStatus?: ProductModerationStatus; isAvailable?: boolean },
    title: string,
    description: string,
    confirmLabel: string,
    variant: 'primary' | 'danger',
  ) => {
    setConfirmState({
      title,
      subtitle: `${product.name} · ${product.shopName}`,
      description,
      confirmLabel,
      variant,
      onConfirm: async () => {
        if (!authToken) return;
        await executeConfirmedAction(
          async () => {
            await moderateAdminProduct(authToken, product.id, payload);
          },
          `Updated moderation settings for "${product.name}".`,
        );
      },
    });
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
      { id: 'overview', label: 'Overview', icon: <ShieldIcon className="h-4 w-4" /> },
      {
        id: 'shops',
        label: 'Shop Approvals',
        icon: <StoreIcon className="h-4 w-4" />,
        badge: overview?.pendingShops,
      },
      { id: 'users', label: 'Merchants & Users', icon: <UsersIcon className="h-4 w-4" /> },
      {
        id: 'orders',
        label: 'Orders',
        icon: <ShoppingBagIcon className="h-4 w-4" />,
        badge: overview?.todayOrdersCount,
      },
      { id: 'payments', label: 'Payments & UPI Demo', icon: <ShieldIcon className="h-4 w-4" /> },
      {
        id: 'support',
        label: 'Support',
        icon: <BellIcon className="h-4 w-4" />,
        badge: ticketsPageData?.items.filter((t) => t.status === SupportTicketStatus.OPEN).length,
      },
      { id: 'activity', label: 'Activity Log', icon: <BarChartIcon className="h-4 w-4" /> },
      {
        id: 'products',
        label: 'Product Moderation',
        icon: <ShoppingBagIcon className="h-4 w-4" />,
        badge: overview?.rejectedProducts,
      },
      { id: 'analytics', label: 'Analytics', icon: <BarChartIcon className="h-4 w-4" /> },
    ];

  if (loading && !overview) {
    return (
      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <Skeleton className="h-80" />
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error && !overview) {
    return <ErrorBanner message={error} onRetry={() => void loadCoreData(false)} />;
  }

  const pendingShopQueue =
    shopsPageData?.items.filter((s) => s.status === ShopStatus.PENDING_APPROVAL) ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block">
        <Card className="sticky top-24 space-y-4 p-4">
          <div className="space-y-1 border-b border-border pb-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand">
              <ShieldIcon className="h-4 w-4" />
              Platform Admin
            </div>
            <div className="text-sm font-bold text-fg">{authUser?.fullName}</div>
            <div className="truncate text-xs text-fg-muted">{authUser?.email}</div>
          </div>

          <nav className="space-y-1" aria-label="Admin sections">
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`admin-nav-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${active
                    ? 'bg-brand-soft font-semibold text-brand-soft-fg'
                    : 'text-fg-secondary hover:bg-surface-muted hover:text-fg'
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <Badge variant={active ? 'brand' : 'neutral'}>{tab.badge}</Badge>
                  )}
                </button>
              );
            })}
          </nav>
        </Card>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 space-y-6">
        {/* Header & Mobile Nav */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                Quick Pick Admin Console
              </h1>
              <p className="text-xs text-fg-muted sm:text-sm">
                PostgreSQL-backed shop approvals, account governance, product moderation & analytics
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={refreshing}
              data-testid="admin-refresh-btn"
              onClick={() => void loadCoreData(true)}
            >
              {refreshing ? 'Refreshing...' : 'Refresh Data'}
            </Button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {navItems.map((tab) => {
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
                  {tab.badge !== undefined && tab.badge > 0 ? ` (${tab.badge})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void loadCoreData(true)} />}

        {feedback && (
          <div
            role="status"
            data-testid="admin-feedback-banner"
            className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-2.5 text-xs font-semibold text-brand-soft-fg"
          >
            {feedback}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && overview && (
          <div className="space-y-6" data-testid="admin-overview-panel">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card
                className="flex h-full flex-col justify-between gap-3 p-5"
                data-testid="admin-metric-customers"
              >
                <div className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-fg-muted">
                  Users & Merchants
                </div>
                <div className="text-2xl font-extrabold leading-tight text-fg">
                  {overview.totalCustomers} <span className="text-sm font-semibold text-fg-muted">cust</span>{' '}
                  · {overview.totalMerchants} <span className="text-sm font-semibold text-fg-muted">merch</span>
                </div>
                <div className="text-xs text-fg-secondary">
                  {overview.activeUsers} active · {overview.suspendedUsers} suspended
                </div>
              </Card>

              <Card
                className="flex h-full flex-col justify-between gap-3 p-5"
                data-testid="admin-metric-shops"
              >
                <div className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-fg-muted">
                  Platform Shops ({overview.totalShops})
                </div>
                <div className="text-2xl font-extrabold leading-tight text-fg">
                  {overview.approvedShops} Approved
                </div>
                <div className="text-xs text-fg-secondary">
                  {overview.pendingShops} pending · {overview.suspendedShops} suspended ·{' '}
                  {overview.rejectedShops} rejected
                </div>
              </Card>

              <Card
                className="flex h-full flex-col justify-between gap-3 p-5"
                data-testid="admin-metric-orders"
              >
                <div className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-fg-muted">
                  Total Orders ({overview.todayOrdersCount} Today)
                </div>
                <div className="text-2xl font-extrabold leading-tight text-fg">
                  {overview.totalOrders}
                </div>
                <div className="text-xs text-fg-secondary">
                  {overview.completedOrdersCount} completed · {overview.cancelledOrRejectedOrdersCount}{' '}
                  cancelled/rejected
                </div>
              </Card>

              <Card
                className="flex h-full flex-col justify-between gap-3 p-5"
                data-testid="admin-metric-sales"
              >
                <div className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-fg-muted">
                  Pay-at-Pickup Total
                </div>
                <div className="text-2xl font-extrabold leading-tight text-fg">
                  {formatPriceMinor(overview.platformOrderTotalMinor)}
                </div>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatPriceMinor(overview.pickedUpOrderTotalMinor)} picked up · Today:{' '}
                  {formatPriceMinor(overview.todayOrderTotalMinor)}
                </div>
              </Card>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-fg">Pending Shop Applications</h2>
                  <p className="text-xs text-fg-muted">
                    Review merchant onboarding applications before making stores visible to customers
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveTab('shops')}>
                  Manage all shops →
                </Button>
              </div>

              {pendingShopQueue.length === 0 ? (
                <EmptyState
                  icon={<StoreIcon className="h-5 w-5" />}
                  title="All shop applications reviewed"
                  description="There are no shops waiting in the PENDING_APPROVAL queue."
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {pendingShopQueue.map((shop) => (
                    <Card key={shop.id} className="space-y-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="warning">Pending Approval</Badge>
                            <Badge variant="neutral">{shop.category}</Badge>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-fg">{shop.name}</h3>
                          <p className="text-xs text-fg-muted">
                            {shop.cityName} · {shop.ownerName} ({shop.ownerEmail})
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          onClick={() => requestShopStatusChange(shop, ShopStatus.APPROVED)}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => requestShopStatusChange(shop, ShopStatus.REJECTED)}
                        >
                          Reject
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SHOPS MANAGEMENT TAB */}
        {activeTab === 'shops' && (
          <div className="space-y-4" data-testid="admin-shops-panel">
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-[200px] flex-1">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                <input
                  type="text"
                  value={shopSearch}
                  onChange={(e) => {
                    setShopSearch(e.target.value);
                    setShopPage(1);
                  }}
                  placeholder="Search shop, category, city, or merchant..."
                  className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                />
              </div>

              <select
                aria-label="Filter shop status"
                value={shopStatusFilter}
                onChange={(e) => {
                  setShopStatusFilter(e.target.value);
                  setShopPage(1);
                }}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
              >
                <option value="ALL">All Statuses</option>
                <option value={ShopStatus.PENDING_APPROVAL}>Pending Review</option>
                <option value={ShopStatus.APPROVED}>Approved</option>
                <option value={ShopStatus.SUSPENDED}>Suspended</option>
                <option value={ShopStatus.REJECTED}>Rejected</option>
              </select>
            </Card>

            <Card className="p-4 sm:p-5">
              {!shopsPageData || shopsPageData.items.length === 0 ? (
                <EmptyState
                  title="No shops match this filter"
                  description="Try clearing the shop search or status filter."
                />
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase tracking-wider text-fg-muted">
                          <th className="pb-3 pr-3">Shop & Location</th>
                          <th className="pb-3 pr-3">Merchant</th>
                          <th className="pb-3 pr-3">Catalog / Orders</th>
                          <th className="pb-3 pr-3">Status</th>
                          <th className="pb-3 text-right">Governance Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {shopsPageData.items.map((shop) => {
                          const badge = SHOP_STATUS_BADGE[shop.status];
                          return (
                            <tr key={shop.id} data-testid={`admin-shop-row-${shop.id}`}>
                              <td className="py-3.5 pr-3">
                                <div className="font-bold text-fg">{shop.name}</div>
                                <div className="text-fg-muted">
                                  {shop.category} · {shop.cityName}
                                </div>
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="font-semibold text-fg">{shop.ownerName}</div>
                                <div className="text-fg-muted">{shop.ownerEmail}</div>
                              </td>
                              <td className="py-3.5 pr-3 text-fg-secondary">
                                {shop.productCount} products · {shop.orderCount} orders
                              </td>
                              <td className="py-3.5 pr-3">
                                <Badge variant={badge.variant}>{badge.label}</Badge>
                              </td>
                              <td className="py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      if (!authToken) return;
                                      void fetchAdminShopDetail(authToken, shop.id).then(
                                        setInspectedShop,
                                      );
                                    }}
                                  >
                                    Inspect
                                  </Button>
                                  {shop.status === ShopStatus.PENDING_APPROVAL && (
                                    <>
                                      <Button
                                        size="sm"
                                        data-testid={`approve-shop-${shop.id}`}
                                        onClick={() =>
                                          requestShopStatusChange(shop, ShopStatus.APPROVED)
                                        }
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        variant="danger"
                                        size="sm"
                                        data-testid={`reject-shop-${shop.id}`}
                                        onClick={() =>
                                          requestShopStatusChange(shop, ShopStatus.REJECTED)
                                        }
                                      >
                                        Reject
                                      </Button>
                                    </>
                                  )}
                                  {shop.status === ShopStatus.APPROVED && (
                                    <Button
                                      variant="danger"
                                      size="sm"
                                      data-testid={`suspend-shop-${shop.id}`}
                                      onClick={() =>
                                        requestShopStatusChange(shop, ShopStatus.SUSPENDED)
                                      }
                                    >
                                      Suspend
                                    </Button>
                                  )}
                                  {(shop.status === ShopStatus.SUSPENDED ||
                                    shop.status === ShopStatus.REJECTED) && (
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        data-testid={`reactivate-shop-${shop.id}`}
                                        onClick={() =>
                                          requestShopStatusChange(shop, ShopStatus.APPROVED)
                                        }
                                      >
                                        Reactivate
                                      </Button>
                                    )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <PaginationBar
                    page={shopsPageData.page}
                    totalPages={shopsPageData.totalPages}
                    total={shopsPageData.total}
                    pageSize={shopsPageData.pageSize}
                    onPageChange={setShopPage}
                  />
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ACCOUNTS TAB */}
        {activeTab === 'users' && (
          <div className="space-y-4" data-testid="admin-users-panel">
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-[200px] flex-1">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder="Search account name or email..."
                  className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Filter account role"
                  value={userRoleFilter}
                  onChange={(e) => {
                    setUserRoleFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
                >
                  <option value="ALL">All Roles</option>
                  <option value={UserRole.CUSTOMER}>Customers</option>
                  <option value={UserRole.MERCHANT}>Merchants</option>
                  <option value={UserRole.ADMIN}>Admins</option>
                </select>

                <select
                  aria-label="Filter account status"
                  value={userStatusFilter}
                  onChange={(e) => {
                    setUserStatusFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
                >
                  <option value="ALL">All States</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              {!usersPageData || usersPageData.items.length === 0 ? (
                <EmptyState
                  title="No accounts match filters"
                  description="Adjust search or role filters to inspect customer and merchant accounts."
                />
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[660px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase tracking-wider text-fg-muted">
                          <th className="pb-3 pr-3">Account</th>
                          <th className="pb-3 pr-3">Role</th>
                          <th className="pb-3 pr-3">Activity</th>
                          <th className="pb-3 pr-3">Status</th>
                          <th className="pb-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {usersPageData.items.map((account) => (
                          <tr key={account.id} data-testid={`admin-user-row-${account.email}`}>
                            <td className="py-3.5 pr-3">
                              <div className="font-bold text-fg">{account.fullName}</div>
                              <div className="text-fg-muted">{account.email}</div>
                            </td>
                            <td className="py-3.5 pr-3">
                              <Badge variant={account.role === UserRole.ADMIN ? 'brand' : 'neutral'}>
                                {account.role}
                              </Badge>
                            </td>
                            <td className="py-3.5 pr-3 text-fg-secondary">
                              {account.shopCount} shops · {account.orderCount} orders
                            </td>
                            <td className="py-3.5 pr-3">
                              <Badge variant={account.isActive ? 'success' : 'danger'}>
                                {account.isActive ? 'Active' : 'Suspended'}
                              </Badge>
                            </td>
                            <td className="py-3.5 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    if (!authToken) return;
                                    void fetchAdminUserDetail(authToken, account.id).then(
                                      setInspectedUser,
                                    );
                                  }}
                                >
                                  Inspect
                                </Button>
                                {account.role !== UserRole.ADMIN && (
                                  <Button
                                    variant={account.isActive ? 'danger' : 'secondary'}
                                    size="sm"
                                    data-testid={`toggle-user-${account.email}`}
                                    onClick={() => requestUserStatusChange(account)}
                                  >
                                    {account.isActive ? 'Suspend' : 'Activate'}
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <PaginationBar
                    page={usersPageData.page}
                    totalPages={usersPageData.totalPages}
                    total={usersPageData.total}
                    pageSize={usersPageData.pageSize}
                    onPageChange={setUserPage}
                  />
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-4" data-testid="admin-orders-panel">
            <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative min-w-[200px] flex-1">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder="Search order #, shop, or customer..."
                  className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter order status"
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value);
                    setOrderPage(1);
                  }}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
                >
                  <option value="ALL">All Statuses</option>
                  {Object.values(OrderStatus).map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_BADGE[st].label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Order date from"
                  value={orderDateFrom}
                  onChange={(e) => {
                    setOrderDateFrom(e.target.value);
                    setOrderPage(1);
                  }}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-fg"
                />
                <input
                  type="date"
                  aria-label="Order date to"
                  value={orderDateTo}
                  onChange={(e) => {
                    setOrderDateTo(e.target.value);
                    setOrderPage(1);
                  }}
                  className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-fg"
                />
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              {!ordersPageData || ordersPageData.items.length === 0 ? (
                <EmptyState
                  title="No orders match filters"
                  description="Platform pre-orders matching your search and date range appear here."
                />
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase tracking-wider text-fg-muted">
                          <th className="pb-3 pr-3">Order</th>
                          <th className="pb-3 pr-3">Customer</th>
                          <th className="pb-3 pr-3">Shop</th>
                          <th className="pb-3 pr-3">Status</th>
                          <th className="pb-3 pr-3">Total</th>
                          <th className="pb-3 text-right">Inspect</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {ordersPageData.items.map((ord) => {
                          const badge = ORDER_STATUS_BADGE[ord.status];
                          return (
                            <tr key={ord.id}>
                              <td className="py-3.5 pr-3">
                                <div className="font-mono font-bold text-fg">{ord.orderNumber}</div>
                                <div className="text-fg-muted">
                                  {new Date(ord.createdAt).toLocaleString()}
                                </div>
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="font-semibold text-fg">{ord.customerName}</div>
                                <div className="text-fg-muted">{ord.customerEmail}</div>
                              </td>
                              <td className="py-3.5 pr-3 font-medium text-fg">
                                {ord.shopName ?? ord.shopId}
                              </td>
                              <td className="py-3.5 pr-3">
                                <Badge variant={badge.variant}>{badge.label}</Badge>
                              </td>
                              <td className="py-3.5 pr-3 font-bold text-fg">
                                {formatPriceMinor(ord.totalMinor)}
                              </td>
                              <td className="py-3.5 text-right">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setInspectedOrder(ord)}
                                >
                                  View Items
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <PaginationBar
                    page={ordersPageData.page}
                    totalPages={ordersPageData.totalPages}
                    total={ordersPageData.total}
                    pageSize={ordersPageData.pageSize}
                    onPageChange={setOrderPage}
                  />
                </div>
              )}
            </Card>
          </div>
        )}

        {/* PRODUCTS MODERATION TAB */}
        {activeTab === 'products' && (
          <div className="space-y-4" data-testid="admin-products-panel">
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-[200px] flex-1">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setProductPage(1);
                  }}
                  placeholder="Search product, shop, or merchant..."
                  className="w-full rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
                />
              </div>

              <select
                aria-label="Filter product moderation status"
                value={productModFilter}
                onChange={(e) => {
                  setProductModFilter(e.target.value);
                  setProductPage(1);
                }}
                className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg"
              >
                <option value="ALL">All Moderation States</option>
                <option value={ProductModerationStatus.APPROVED}>Approved</option>
                <option value={ProductModerationStatus.PENDING}>Pending Review</option>
                <option value={ProductModerationStatus.REJECTED}>Rejected</option>
              </select>
            </Card>

            <Card className="p-4 sm:p-5">
              {!productsPageData || productsPageData.items.length === 0 ? (
                <EmptyState
                  title="No products match filters"
                  description="Try clearing the search query or moderation status filter."
                />
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-[11px] uppercase tracking-wider text-fg-muted">
                          <th className="pb-3 pr-3">Product</th>
                          <th className="pb-3 pr-3">Shop & Merchant</th>
                          <th className="pb-3 pr-3">Price & Stock</th>
                          <th className="pb-3 pr-3">Moderation & Availability</th>
                          <th className="pb-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {productsPageData.items.map((product) => {
                          const modBadge = MODERATION_BADGE[product.moderationStatus];
                          return (
                            <tr key={product.id} data-testid={`admin-product-row-${product.id}`}>
                              <td className="py-3.5 pr-3">
                                <div className="font-bold text-fg">{product.name}</div>
                                <div className="text-fg-muted">{product.category}</div>
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="font-semibold text-fg">{product.shopName}</div>
                                <div className="text-fg-muted">{product.merchantName}</div>
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="font-bold text-fg">
                                  {formatPriceMinor(product.priceMinor)}
                                </div>
                                <div className="text-fg-muted">Stock: {product.stockCount}</div>
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="flex flex-wrap gap-1.5">
                                  <Badge variant={modBadge.variant}>{modBadge.label}</Badge>
                                  <Badge variant={product.isAvailable ? 'success' : 'neutral'}>
                                    {product.isAvailable ? 'Enabled' : 'Disabled'}
                                  </Badge>
                                </div>
                              </td>
                              <td className="py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                                  {product.moderationStatus !== ProductModerationStatus.APPROVED && (
                                    <Button
                                      size="sm"
                                      data-testid={`approve-product-${product.id}`}
                                      onClick={() =>
                                        requestProductModeration(
                                          product,
                                          { moderationStatus: ProductModerationStatus.APPROVED },
                                          `Approve "${product.name}"?`,
                                          'Approving allows this product to appear in customer storefront discovery and checkout.',
                                          'Approve Product',
                                          'primary',
                                        )
                                      }
                                    >
                                      Approve
                                    </Button>
                                  )}
                                  {product.moderationStatus !== ProductModerationStatus.REJECTED && (
                                    <Button
                                      variant="danger"
                                      size="sm"
                                      data-testid={`reject-product-${product.id}`}
                                      onClick={() =>
                                        requestProductModeration(
                                          product,
                                          { moderationStatus: ProductModerationStatus.REJECTED },
                                          `Reject "${product.name}"?`,
                                          'Rejected products are immediately hidden from customer discovery and blocked from new pre-orders.',
                                          'Reject Product',
                                          'danger',
                                        )
                                      }
                                    >
                                      Reject
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    data-testid={`toggle-product-avail-${product.id}`}
                                    onClick={() =>
                                      requestProductModeration(
                                        product,
                                        { isAvailable: !product.isAvailable },
                                        product.isAvailable
                                          ? `Disable "${product.name}"?`
                                          : `Enable "${product.name}"?`,
                                        product.isAvailable
                                          ? 'Disabling marks this item unavailable for immediate customer pre-ordering.'
                                          : 'Enabling allows the item to be ordered when stock is positive.',
                                        product.isAvailable ? 'Disable' : 'Enable',
                                        product.isAvailable ? 'danger' : 'primary',
                                      )
                                    }
                                  >
                                    {product.isAvailable ? 'Disable' : 'Enable'}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <PaginationBar
                    page={productsPageData.page}
                    totalPages={productsPageData.totalPages}
                    total={productsPageData.total}
                    pageSize={productsPageData.pageSize}
                    onPageChange={setProductPage}
                  />
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ANALYTICS TAB */}
        {activeTab === 'analytics' && analytics && <AdminAnalyticsView data={analytics} />}

        {/* PAYMENTS TAB */}
        {activeTab === 'payments' && (
          <AdminPaymentsPanel
            data={paymentsPageData}
            paymentMethodFilter={paymentMethodFilter}
            onMethodFilterChange={(v) => {
              setPaymentMethodFilter(v);
              setPaymentPage(1);
            }}
            onPageChange={setPaymentPage}
          />
        )}

        {/* SUPPORT TICKETS TAB */}
        {activeTab === 'support' && (
          <AdminSupportTicketsPanel
            data={ticketsPageData}
            onUpdateTicket={async (ticketId, status, adminNotes) => {
              if (!authToken) return;
              await updateAdminSupportTicket(authToken, ticketId, { status, adminNotes });
              setFeedback('Support ticket updated.');
              await loadCoreData(true);
            }}
            onPageChange={setTicketPage}
          />
        )}

        {/* ACTIVITY LOG TAB */}
        {activeTab === 'activity' && (
          <AdminActivityPanel data={activityPageData} onPageChange={setActivityPage} />
        )}
      </div>

      <AdminConfirmDialog
        state={confirmState}
        submitting={confirmSubmitting}
        onClose={() => !confirmSubmitting && setConfirmState(null)}
      />

      <AdminShopDetailDialog
        shop={inspectedShop}
        onClose={() => setInspectedShop(null)}
      />

      <AdminUserDetailDialog
        user={inspectedUser}
        onClose={() => setInspectedUser(null)}
      />

      <AdminOrderDetailDialog
        order={inspectedOrder}
        onClose={() => setInspectedOrder(null)}
      />
    </div>
  );
}
