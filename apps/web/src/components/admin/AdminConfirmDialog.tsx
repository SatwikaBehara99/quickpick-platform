'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

export interface AdminConfirmState {
  title: string;
  subtitle?: string;
  description: string;
  confirmLabel: string;
  variant?: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

interface AdminConfirmDialogProps {
  state: AdminConfirmState | null;
  submitting: boolean;
  onClose: () => void;
}

/** Confirmation modal for state-changing admin governance actions. */
export function AdminConfirmDialog({
  state,
  submitting,
  onClose,
}: AdminConfirmDialogProps) {
  return (
    <Dialog
      open={Boolean(state)}
      onClose={onClose}
      title={state?.title ?? ''}
      subtitle={state?.subtitle}
    >
      {state && (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-fg-secondary">{state.description}</p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={state.variant ?? 'primary'}
              size="sm"
              disabled={submitting}
              data-testid="admin-confirm-submit"
              onClick={() => void state.onConfirm()}
            >
              {submitting ? 'Applying...' : state.confirmLabel}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
