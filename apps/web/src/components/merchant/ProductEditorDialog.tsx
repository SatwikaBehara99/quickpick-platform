'use client';

import { ProductSummary } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input, Textarea } from '@/components/ui/Input';

export interface ProductFormValues {
  name: string;
  category: string;
  description?: string;
  priceMinor: number;
  stockCount: number;
  isAvailable: boolean;
  unitLabel: string;
  badge?: string;
  imageUrl?: string;
}

interface ProductEditorDialogProps {
  open: boolean;
  onClose: () => void;
  product: ProductSummary | null;
  onSave: (values: ProductFormValues) => Promise<void>;
}

export function ProductEditorDialog({
  open,
  onClose,
  product,
  onSave,
}: ProductEditorDialogProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [stockCount, setStockCount] = useState('10');
  const [unitLabel, setUnitLabel] = useState('1 unit');
  const [badge, setBadge] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (product) {
      setName(product.name);
      setCategory(product.category);
      setDescription(product.description ?? '');
      setPriceInr(String(product.priceMinor / 100));
      setStockCount(String(product.stockCount));
      setUnitLabel(product.unitLabel);
      setBadge(product.badge ?? '');
      setImageUrl(product.imageUrl ?? '');
      setIsAvailable(product.isAvailable);
    } else {
      setName('');
      setCategory('');
      setDescription('');
      setPriceInr('');
      setStockCount('10');
      setUnitLabel('piece');
      setBadge('');
      setImageUrl('');
      setIsAvailable(true);
    }
  }, [open, product]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(priceInr);
    const parsedStock = Number(stockCount);

    if (name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!category.trim()) {
      setError('Category is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
      setError('Price must be at least ₹1.');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError('Stock quantity must be a whole number (0 or greater).');
      return;
    }
    const trimmedImg = imageUrl.trim();
    if (trimmedImg && !/^https?:\/\/.+/i.test(trimmedImg)) {
      setError('Image URL must start with http:// or https://');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        category: category.trim(),
        description: description.trim() || undefined,
        priceMinor: Math.round(parsedPrice * 100),
        stockCount: parsedStock,
        isAvailable,
        unitLabel: unitLabel.trim() || '1 unit',
        badge: badge.trim() || undefined,
        imageUrl: trimmedImg || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={product ? `Edit ${product.name}` : 'Add New Product'}
      subtitle="Changes sync directly to PostgreSQL and appear on the Customer Website."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            id="prod-name"
            label="Product Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cardamom Brioche"
          />
          <Input
            id="prod-category"
            label="Category"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Pastries"
          />
        </div>

        <Textarea
          id="prod-desc"
          label="Description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description for customers..."
        />

        <div className="grid gap-3.5 sm:grid-cols-3">
          <Input
            id="prod-price"
            label="Unit Price (INR ₹)"
            type="number"
            min="1"
            step="0.5"
            required
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
            placeholder="20"
          />
          <Input
            id="prod-stock"
            label="Stock Quantity"
            type="number"
            min="0"
            step="1"
            required
            value={stockCount}
            onChange={(e) => setStockCount(e.target.value)}
          />
          <div className="space-y-1.5">
            <label htmlFor="prod-unit" className="block text-xs font-semibold text-fg-secondary">
              Unit of Measurement
            </label>
            <input
              id="prod-unit"
              list="quickpick-unit-options"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              placeholder="piece"
              className="w-full rounded-xl border border-border-strong bg-surface-muted px-3 py-2 text-sm text-fg outline-none focus:border-brand focus:bg-surface"
            />
            <datalist id="quickpick-unit-options">
              <option value="piece" />
              <option value="bottle" />
              <option value="packet" />
              <option value="kg" />
              <option value="litre" />
              <option value="box" />
              <option value="plate" />
            </datalist>
          </div>
        </div>
        {Number(priceInr) >= 1 && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-900 dark:border-blue-500/35 dark:bg-blue-950/30 dark:text-blue-200">
            Customer quantity pricing: 1 {unitLabel || 'unit'} = ₹{Number(priceInr)} · 4 = ₹{Number(priceInr) * 4} · 5 = ₹{Number(priceInr) * 5}
          </div>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            id="prod-badge"
            label="Badge (Optional)"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            placeholder="Fresh batch"
          />
          <Input
            id="prod-image"
            label="Image URL (Optional)"
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-fg-secondary">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(e) => setIsAvailable(e.target.checked)}
            className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
          />
          Available for customer pre-order
        </label>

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
            data-testid="save-product-btn"
          >
            {saving ? 'Saving...' : product ? 'Save Changes' : 'Create Product'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
