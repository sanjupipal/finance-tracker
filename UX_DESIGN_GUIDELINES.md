# UX Design Guidelines — Finance Tracker AI

## 1. Core UX Principles
1. **Clarity over Cleverness**: Every financial number uses `tabular-nums`, Indian Rupee grouping (`₹1,23,456.50` via `formatINR`), and explicit period/household scope labels.
2. **Every Metric Has a Next Step**: No inert statistics or decorative chips. Category charts filter the ledger; insight cards link to supporting transactions and `"Ask AI why"`; unconfigured Safe-to-Spend links directly to Account setup; post-import summaries link directly to the Review Queue.
3. **Progressive Disclosure**: High-signal summaries live on Overview; detailed editing, category splitting, and raw JSON/SMS/email source inspection live inside slide-over `DetailDrawer`s rather than cluttering tables.
4. **Consistent Feedback & Destructive Safety**: Every mutation surfaces a `Toast` (`success` or `error`); every destructive action (`Delete Transaction`, `Bulk Delete`, `Delete Budget`, `Delete Bill`, `Delete Goal`, `Delete Investment`, `Remove Credit Card`, `Archive Account`, `Delete Rule`, `Purge Mailbox`) requires an explicit `ConfirmDialog` (never native `window.confirm()`).
5. **Responsive Mobile-First Parity**: Every desktop table pairs with a structured `.mobile-card-list` card layout (including selection checkboxes for bulk operations on mobile) and a thumb-friendly 5-slot bottom tab bar with safe-area padding (`env(safe-area-inset-bottom)`).

## 2. Screen-Level Standards
- **Loading, Empty & Error States**: All async queries render `<LoadingState />`, `<ErrorState onRetry={...} />`, and `<EmptyState message={...} action={...} />` uniformly.
- **Accessibility & Keyboard Support**:
  - Every `DetailDrawer`, `ConfirmDialog`, and modal uses `role="dialog"`, `aria-modal="true"`, backdrop click dismissal, and `Escape` key closing.
  - All form controls use `<FormField label=... error=...>` with visible labels or `aria-label`.
  - Mobile inputs enforce `font-size: 16px` at `<= 768px` to prevent iOS Safari auto-zoom.
- **Anti-Clutter Guardrails**:
  - No unstyled CSS framework utility classes in JSX.
  - No inline `style={{ display: 'flex' }}` or `gridTemplateColumns` overrides that break `@media` responsive stacking.
  - No duplicated widgets across pages (Briefing/Runway/Forecast live in Insights; Subscriptions/Bills live in Planning).
