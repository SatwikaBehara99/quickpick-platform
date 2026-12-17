'use client';

import {
  ActivityLogRecord,
  AdminPaymentRecord,
  PaginatedResponse,
  PaymentMethod,
  PaymentStatus,
  SupportTicketRecord,
  SupportTicketStatus,
} from '@quickpick/shared-types';
import React, { useState } from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { PaginationBar } from './AdminDetailDialogs';

const PAYMENT_STATUS_BADGE: Record<PaymentStatus, { label: string; variant: BadgeVariant }> = {
  [PaymentStatus.PAY_AT_SHOP]: { label: 'Pay at Shop', variant: 'neutral' },
  [PaymentStatus.DEMO_PENDING]: { label: 'Demo Pending', variant: 'warning' },
  [PaymentStatus.DEMO_PAID]: { label: 'Demo Paid', variant: 'success' },
  [PaymentStatus.DEMO_FAILED]: { label: 'Demo Failed', variant: 'danger' },
  [PaymentStatus.VOIDED]: { label: 'Voided', variant: 'neutral' },
};

const TICKET_STATUS_BADGE: Record<SupportTicketStatus, { label: string; variant: BadgeVariant }> = {
  [SupportTicketStatus.OPEN]: { label: 'Open', variant: 'warning' },
  [SupportTicketStatus.IN_REVIEW]: { label: 'In Review', variant: 'brand' },
  [SupportTicketStatus.RESOLVED]: { label: 'Resolved', variant: 'success' },
  [SupportTicketStatus.CLOSED]: { label: 'Closed', variant: 'neutral' },
};

export function AdminPaymentsPanel({
  data,
  paymentMethodFilter,
  onMethodFilterChange,
  onPageChange,
}: {
  data: PaginatedResponse<AdminPaymentRecord> | null;
  paymentMethodFilter: string;
  onMethodFilterChange: (value: string) => void;
  onPageChange: (page: number) => void;
}) {
  if (!data) return null;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <strong>Portfolio Payment Oversight:</strong> Cash at Shop orders settle directly at counter pickup. UPI Demo entries are clearly marked <strong>DEMO / SIMULATED</strong> and represent portfolio simulation only (zero real settlements).
      </div>

      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ALL', label: 'All Payments' },
            { id: PaymentMethod.CASH_AT_SHOP, label: 'Cash at Shop' },
            { id: PaymentMethod.UPI_DEMO, label: 'UPI Demo (Simulated)' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onMethodFilterChange(opt.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                paymentMethodFilter === opt.id
                  ? 'bg-fg text-canvas'
                  : 'bg-surface-muted text-fg-secondary hover:text-fg'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {data.items.length === 0 ? (
          <EmptyState
            title="No payment records match"
            description="Orders placed using Cash at Shop or UPI Demo will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-fg-muted">
                  <th className="py-2.5 pr-3">Order</th>
                  <th className="py-2.5 pr-3">Customer / Shop</th>
                  <th className="py-2.5 pr-3">Method & Simulation Label</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((p) => {
                  const statusBadge = PAYMENT_STATUS_BADGE[p.paymentStatus] ?? {
                    label: p.paymentStatus,
                    variant: 'neutral' as BadgeVariant,
                  };
                  return (
                    <tr key={p.orderId}>
                      <td className="py-3 pr-3 font-mono font-bold text-fg">
                        {p.orderNumber}
                        {p.paymentReference && (
                          <div className="text-[10px] font-normal text-fg-muted">
                            {p.paymentReference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-fg">{p.customerName}</div>
                        <div className="text-[11px] text-fg-muted">{p.shopName}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant={p.isSimulated ? 'warning' : 'neutral'}>
                          {p.simulatedLabel}
                        </Badge>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                      </td>
                      <td className="py-3 text-right font-bold text-fg">
                        {formatPriceMinor(p.totalMinor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          page={data.page}
          totalPages={data.totalPages}
          total={data.total}
          pageSize={data.pageSize}
          onPageChange={onPageChange}
        />
      </Card>
    </div>
  );
}

export function AdminSupportTicketsPanel({
  data,
  onUpdateTicket,
  onPageChange,
}: {
  data: PaginatedResponse<SupportTicketRecord> | null;
  onUpdateTicket: (
    ticketId: string,
    status: SupportTicketStatus,
    adminNotes?: string,
  ) => Promise<void>;
  onPageChange: (page: number) => void;
}) {
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!data) return null;

  const handleAction = async (ticket: SupportTicketRecord, nextStatus: SupportTicketStatus) => {
    setBusyId(ticket.id);
    try {
      await onUpdateTicket(
        ticket.id,
        nextStatus,
        notesDraft[ticket.id]?.trim() || ticket.adminNotes || undefined,
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="space-y-4 p-4">
      {data.items.length === 0 ? (
        <EmptyState
          title="No support tickets yet"
          description="Customer or merchant order support requests will appear here for resolution."
        />
      ) : (
        <div className="space-y-3">
          {data.items.map((ticket) => {
            const badge = TICKET_STATUS_BADGE[ticket.status] ?? {
              label: ticket.status,
              variant: 'neutral' as BadgeVariant,
            };
            return (
              <div
                key={ticket.id}
                data-testid={`admin-ticket-${ticket.id}`}
                className="space-y-2 rounded-xl border border-border bg-surface p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-fg">{ticket.subject}</span>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {ticket.orderNumber && (
                      <Badge variant="neutral">{ticket.orderNumber}</Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-fg-muted">
                    {new Date(ticket.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-fg-secondary">{ticket.message}</p>
                <div className="text-[11px] text-fg-muted">
                  Submitted by <strong>{ticket.userName ?? 'User'}</strong> ({ticket.userEmail})
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={notesDraft[ticket.id] ?? ticket.adminNotes ?? ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder="Admin resolution note..."
                    className="flex-1 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs text-fg outline-none focus:border-brand"
                  />
                  {ticket.status !== SupportTicketStatus.IN_REVIEW && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === ticket.id}
                      onClick={() => void handleAction(ticket, SupportTicketStatus.IN_REVIEW)}
                    >
                      Mark In Review
                    </Button>
                  )}
                  {ticket.status !== SupportTicketStatus.RESOLVED && (
                    <Button
                      size="sm"
                      disabled={busyId === ticket.id}
                      onClick={() => void handleAction(ticket, SupportTicketStatus.RESOLVED)}
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaginationBar
        page={data.page}
        totalPages={data.totalPages}
        total={data.total}
        pageSize={data.pageSize}
        onPageChange={onPageChange}
      />
    </Card>
  );
}

export function AdminActivityPanel({
  data,
  onPageChange,
}: {
  data: PaginatedResponse<ActivityLogRecord> | null;
  onPageChange: (page: number) => void;
}) {
  if (!data) return null;
  return (
    <Card className="space-y-4 p-4">
      {data.items.length === 0 ? (
        <EmptyState
          title="No activity logs recorded yet"
          description="Governance approvals, merchant reviews, order updates, and demo payments appear here."
        />
      ) : (
        <div className="divide-y divide-border">
          {data.items.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="brand">{log.action}</Badge>
                  <span className="font-semibold text-fg">{log.summary}</span>
                </div>
                <div className="text-[11px] text-fg-muted">
                  Target: {log.targetType} ({log.targetId})
                  {log.actorRole ? ` · Actor Role: ${log.actorRole}` : ''}
                </div>
              </div>
              <span className="text-[11px] text-fg-muted">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}

      <PaginationBar
        page={data.page}
        totalPages={data.totalPages}
        total={data.total}
        pageSize={data.pageSize}
        onPageChange={onPageChange}
      />
    </Card>
  );
}
