'use client';

import Link from 'next/link';
import React from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { DemoBanner } from '@/components/customer/DemoBanner';
import { CheckCircleIcon, ClockIcon, MapPinIcon } from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';

const PREVIEW_STEPS = [
  { label: 'Preview Created', done: true },
  { label: 'Merchant Confirm (Live API pending)', done: false },
  { label: 'Ready for Pickup', done: false },
  { label: 'Picked Up', done: false },
];

export default function OrderConfirmationPage() {
  const { lastDemoOrder } = useCustomerStore();

  if (!lastDemoOrder) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">No preview pickup pass yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Add items from a nearby shop and choose a pickup window to preview the Quick Pick order
          confirmation screen.
        </p>
        <Link
          href="/customer"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Discover Nearby Shops
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <DemoBanner
        title="Demo Order Preview Only"
        message="This pickup pass is a UI preview generated locally in your browser. No real order, inventory reservation, or payment was sent to the backend."
      />

      <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircleIcon className="h-5 w-5" />
              Pre-Order Preview Ready
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {lastDemoOrder.shopName}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Reference: <span className="font-mono text-slate-800">{lastDemoOrder.demoOrderNumber}</span>
            </p>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50/70 px-6 py-4 text-center">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-800">
              Demo Pickup Code
            </div>
            <div className="mt-1 font-mono text-3xl font-extrabold tracking-widest text-slate-950">
              {lastDemoOrder.demoPickupCode}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <ClockIcon className="mt-0.5 h-4 w-4 text-emerald-700" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pickup Window
              </div>
              <div className="text-sm font-bold text-slate-900">
                {lastDemoOrder.pickupSlot.label}
              </div>
              <div className="text-xs text-slate-600">{lastDemoOrder.pickupSlot.windowText}</div>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPinIcon className="mt-0.5 h-4 w-4 text-emerald-700" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pickup Location
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {lastDemoOrder.shopAddress}
              </div>
              <div className="text-xs text-slate-600">{lastDemoOrder.pickupInstructions}</div>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Fulfillment Lifecycle (Preview)
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            {PREVIEW_STEPS.map((step) => (
              <div
                key={step.label}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  step.done
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                {step.label}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Items Reserved (Preview)
          </h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {lastDemoOrder.items.map((item) => (
              <li
                key={item.product.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {item.quantity} × {item.product.name}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">{item.product.unitLabel}</span>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatPriceMinor(item.product.priceMinor * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {lastDemoOrder.notes && (
            <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <strong>Note:</strong> {lastDemoOrder.notes}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4">
            <span className="text-sm font-semibold text-slate-600">Preview Order Total</span>
            <span className="text-xl font-extrabold text-slate-900">
              {formatPriceMinor(lastDemoOrder.totalMinor)}
            </span>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/customer/shops/${lastDemoOrder.shopId}`}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          ← Back to {lastDemoOrder.shopName}
        </Link>
        <Link
          href="/customer"
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Browse More Shops
        </Link>
      </div>
    </div>
  );
}
