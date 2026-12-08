'use client';

import React from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CrosshairIcon, MapPinIcon } from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';

export function CityAndLocationBar() {
  const {
    cities,
    citiesLoading,
    citiesError,
    reloadCities,
    selectedCity,
    setSelectedCityById,
    geoState,
    geoMessage,
    requestDeviceLocation,
  } = useCustomerStore();

  return (
    <Card className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg-secondary">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <MapPinIcon className="h-4 w-4" />
          </span>
          <span>Pickup City</span>
        </div>

        {citiesLoading ? (
          <Skeleton className="h-9 w-44" />
        ) : citiesError ? (
          <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
            <span>{citiesError}</span>
            <Button variant="outline" size="sm" onClick={reloadCities}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            <label htmlFor="city-select" className="sr-only">
              Select pickup city
            </label>
            <select
              id="city-select"
              data-testid="city-select"
              value={selectedCity?.id ?? ''}
              onChange={(e) => setSelectedCityById(e.target.value)}
              className="h-9 rounded-xl border border-border-strong bg-surface-muted px-3 text-sm font-semibold text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
            >
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}, {city.state}
                </option>
              ))}
            </select>

            <div className="hidden flex-wrap items-center gap-1.5 lg:flex">
              {(selectedCity?.neighborhoods ?? []).map((hood) => (
                <span
                  key={hood}
                  className="rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-fg-muted"
                >
                  {hood}
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {geoMessage && <span className="text-xs text-fg-muted">{geoMessage}</span>}
        <Button
          variant="outline"
          size="sm"
          onClick={requestDeviceLocation}
          disabled={geoState === 'locating'}
          className="h-9"
        >
          <CrosshairIcon className="h-3.5 w-3.5 text-brand" />
          {geoState === 'locating'
            ? 'Locating...'
            : geoState === 'granted'
              ? 'Update location'
              : 'Use my location'}
        </Button>
      </div>
    </Card>
  );
}
