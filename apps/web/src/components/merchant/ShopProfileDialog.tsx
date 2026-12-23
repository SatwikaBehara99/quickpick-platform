'use client';

import { CitySummary, ShopSummary } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Textarea } from '@/components/ui/Input';

export interface ShopProfileFormValues {
  cityId: string;
  name: string;
  category: string;
  neighborhood: string;
  tagline: string;
  description?: string;
  address: string;
  prepMinutesMin: number;
  prepMinutesMax: number;
  openHours: string;
  pickupInstructions: string;
}

interface ShopProfileDialogProps {
  open: boolean;
  onClose: () => void;
  shop: ShopSummary | null;
  cities: CitySummary[];
  onSave: (values: ShopProfileFormValues) => Promise<void>;
}

const SHOP_CATEGORY_CHOICES = [
  'Bakery',
  'Coffee',
  'Food & Tiffins',
  'Produce',
  'Grocery',
  'Sweets & Snacks',
  'Pharmacy',
  'Stationery & Daily Needs',
  'Specialty',
];

export function ShopProfileDialog({
  open,
  onClose,
  shop,
  cities,
  onSave,
}: ShopProfileDialogProps) {
  const [cityId, setCityId] = useState('bengaluru');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Bakery');
  const [neighborhood, setNeighborhood] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [prepMinutesMin, setPrepMinutesMin] = useState('10');
  const [prepMinutesMax, setPrepMinutesMax] = useState('20');
  const [openHours, setOpenHours] = useState('8:00 AM – 9:00 PM');
  const [pickupInstructions, setPickupInstructions] = useState(
    'Show your 6-digit pickup code at the Quick Pick express counter.',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (shop) {
      setCityId(shop.cityId);
      setName(shop.name);
      setCategory(shop.category || 'Bakery');
      setNeighborhood(shop.neighborhood);
      setTagline(shop.tagline ?? '');
      setDescription(shop.description ?? '');
      setAddress(shop.address);
      setPrepMinutesMin(String(shop.prepMinutesMin));
      setPrepMinutesMax(String(shop.prepMinutesMax));
      setOpenHours(shop.openHours);
      setPickupInstructions(shop.pickupInstructions);
    } else {
      const defaultCity = cities[0];
      setCityId(defaultCity?.id ?? 'bengaluru');
      setName('');
      setCategory('Bakery');
      setNeighborhood(defaultCity?.neighborhoods[0] ?? 'Central');
      setTagline('');
      setDescription('');
      setAddress('');
      setPrepMinutesMin('10');
      setPrepMinutesMax('20');
      setOpenHours('8:00 AM – 9:00 PM');
      setPickupInstructions('Show your 6-digit pickup code at the Quick Pick express counter.');
    }
  }, [cities, open, shop]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedMin = Number(prepMinutesMin);
    const parsedMax = Number(prepMinutesMax);

    if (name.trim().length < 2) {
      setError('Shop name must be at least 2 characters.');
      return;
    }
    if (address.trim().length < 5) {
      setError('Full street address must be at least 5 characters.');
      return;
    }
    if (openHours.trim().length < 3) {
      setError('Opening hours are required.');
      return;
    }
    if (pickupInstructions.trim().length < 3) {
      setError('Pickup instructions are required.');
      return;
    }
    if (
      !Number.isInteger(parsedMin) ||
      !Number.isInteger(parsedMax) ||
      parsedMin < 1 ||
      parsedMax > 180 ||
      parsedMin > parsedMax
    ) {
      setError('Prep time range must satisfy 1 <= min <= max <= 180 minutes.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        cityId,
        name: name.trim(),
        category: category.trim(),
        neighborhood: neighborhood.trim() || 'Central',
        tagline: tagline.trim(),
        description: description.trim() || undefined,
        address: address.trim(),
        prepMinutesMin: parsedMin,
        prepMinutesMax: parsedMax,
        openHours: openHours.trim(),
        pickupInstructions: pickupInstructions.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save shop profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={shop ? `Edit ${shop.name}` : 'Create Your Quick Pick Shop'}
      subtitle={
        shop
          ? 'Updates sync immediately to your storefront profile in PostgreSQL.'
          : 'New shops start in Pending Approval review before appearing publicly to customers.'
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            id="shop-form-name"
            data-testid="shop-form-name"
            label="Shop Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cornerstone Artisan Bakery"
          />

          <div>
            <label
              htmlFor="shop-form-category"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
            >
              Category
            </label>
            <select
              id="shop-form-category"
              data-testid="shop-form-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-border-strong bg-surface-muted px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand focus:bg-surface"
            >
              {SHOP_CATEGORY_CHOICES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          {!shop && (
            <div>
              <label
                htmlFor="shop-form-city"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
              >
                City
              </label>
              <select
                id="shop-form-city"
                data-testid="shop-form-city"
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full rounded-xl border border-border-strong bg-surface-muted px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand focus:bg-surface"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Input
            id="shop-form-neighborhood"
            data-testid="shop-form-neighborhood"
            label="Neighborhood / Locality"
            required
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
            placeholder="Indiranagar 100ft Rd"
          />

          <Input
            id="shop-form-hours"
            data-testid="shop-form-hours"
            label="Opening Hours"
            required
            value={openHours}
            onChange={(e) => setOpenHours(e.target.value)}
            placeholder="8:00 AM – 9:00 PM"
          />
        </div>

        <Input
          id="shop-form-address"
          data-testid="shop-form-address"
          label="Full Pickup Address"
          required
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="42, 12th Main Road, Indiranagar, Bengaluru"
        />

        <Input
          id="shop-form-tagline"
          data-testid="shop-form-tagline"
          label="Short Tagline"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Fresh sourdough loaves and warm morning bakes"
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            id="shop-form-prep-min"
            data-testid="shop-form-prep-min"
            label="Min Prep Time (mins)"
            type="number"
            min="1"
            max="120"
            required
            value={prepMinutesMin}
            onChange={(e) => setPrepMinutesMin(e.target.value)}
          />
          <Input
            id="shop-form-prep-max"
            data-testid="shop-form-prep-max"
            label="Max Prep Time (mins)"
            type="number"
            min="1"
            max="180"
            required
            value={prepMinutesMax}
            onChange={(e) => setPrepMinutesMax(e.target.value)}
          />
        </div>

        <Textarea
          id="shop-form-pickup"
          data-testid="shop-form-pickup"
          label="Customer Pickup Instructions"
          rows={2}
          required
          value={pickupInstructions}
          onChange={(e) => setPickupInstructions(e.target.value)}
        />

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={saving}
            data-testid="save-shop-profile-btn"
          >
            {saving ? 'Saving...' : shop ? 'Save Shop Profile' : 'Submit Shop for Approval'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
