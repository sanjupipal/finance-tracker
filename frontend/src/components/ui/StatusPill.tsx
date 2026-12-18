import type { ReactNode } from 'react';

/** The closed status vocabulary (spec C4): label and colour. The text always carries the meaning. */
const VOCABULARY: Record<string, { label: string; tone: string }> = {
  DUE: { label: 'Due', tone: 'warning' },
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  PAID: { label: 'Paid', tone: 'success' },
  NEEDS_REVIEW: { label: 'Needs review', tone: 'warning' },
  DUPLICATE: { label: 'Duplicate', tone: 'warning' },
  OVER_BUDGET: { label: 'Over budget', tone: 'danger' },
  NEAR_LIMIT: { label: 'Near limit', tone: 'warning' },
  ON_TRACK: { label: 'On track', tone: 'success' },
  PARTIAL_DATA: { label: 'Partial data', tone: 'warning' },
  ADMIN: { label: 'Admin', tone: 'admin' },
};

/** Sentence case for any API enum, so raw values are never printed. */
export function labelFor(value: string): string {
  const known = VOCABULARY[value];
  if (known) return known.label;
  const words = value.replace(/_+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = VOCABULARY[status]?.tone ?? status.toLowerCase();
  return <span className={`status-pill ${tone}`}>{label || labelFor(status)}</span>;
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}
