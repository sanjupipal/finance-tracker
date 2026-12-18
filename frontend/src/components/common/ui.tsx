/**
 * Re-exports of the primitives in `components/ui` for pages that have not been redesigned yet.
 * Only where an old prop differs is there a thin adapter.
 */
import type { ReactNode } from 'react';
import { Button as UiButton } from '../ui/Button';
import { ConfirmDialog as UiConfirmDialog, Drawer, type ConfirmDialogProps } from '../ui/Dialog';
import { StatusPill as UiStatusPill } from '../ui/StatusPill';

export { Card, PageTitle } from '../ui/Card';
export { EmptyState, ErrorState, LoadingState } from '../ui/Feedback';
export { FinancialSummaryCard } from '../ui/MetricCard';
export { Badge } from '../ui/StatusPill';
export { Tabs as TabStrip } from '../ui/Tabs';
export { Toast } from '../ui/Toast';

export function Button({
  variant = 'primary',
  size = 'md',
  ...props
}: {
  children: ReactNode;
  variant?: 'primary' | 'dark' | 'success' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const next = variant === 'ghost' ? 'secondary' : variant === 'danger' ? 'danger' : 'primary';
  return <UiButton {...props} size={size} variant={next} />;
}

/** The old status pill printed the raw value when no label was given; pages keep that until migrated. */
export function StatusPill({ status, label }: { status: string; label?: string }) {
  return <UiStatusPill status={status} label={label || status} />;
}

export function ConfirmDialog(props: Omit<ConfirmDialogProps, 'variant'>) {
  return <UiConfirmDialog {...props} variant="danger" />;
}

export { Drawer as DetailDrawer };
