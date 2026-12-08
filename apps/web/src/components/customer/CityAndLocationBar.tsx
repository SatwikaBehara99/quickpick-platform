'use client';

import React from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { CrosshairIcon, MapPinIcon } from '@/components/ui/Icons';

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
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <MapPinIcon className="h-4 w-4" />
          </span>
          <span>Pickup City</span>
        </div>

        {citiesLoading ? (
          <div className="h-9 w-44 animate-pulse rounded-xl bg-slate-100" />
        ) : citiesError ? (
          <div className="flex items-center gap-2 text-xs text-rose-700">
            <span>{citiesError}</span>
            <button
              type="button"
              onClick={reloadCities}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <label htmlFor="city-select" className="sr-only">
              Select pickup city
            </label>
            <select
              id="city-select"
              value={selectedCity?.id ?? ''}
              onChange={(e) => setSelectedCityById(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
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
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                >
                  {hood}
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col items-start gap-2 sm:items-end">
        <button
          type="button"
          onClick={requestDeviceLocation}
          disabled={geoState === 'locating'}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
        >
          <CrosshairIcon className="h-4 w-4" />
          {geoState === 'locating'
            ? 'Locating device...'
            : geoState === 'granted'
              ? 'Update device location'
              : 'Use my current location'}
        </button>
        {geoMessage && <p className="text-xs text-slate-500">{geoMessage}</p>}
      </div>
    </div>
  );
}
