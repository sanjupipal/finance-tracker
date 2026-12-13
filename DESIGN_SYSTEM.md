# Design System — Finance Tracker AI

## 1. Visual Identity & Tokens (`frontend/src/styles/tokens.css`)
Inspired by modern minimal fintech platforms (crisp high-contrast surfaces, calm emerald primary, slate ink, amber/crimson semantic alerts):

| Token | Light Mode | Dark Mode (`[data-theme="dark"]`) | Usage |
|---|---|---|---|
| `--bg` | `#f8fafc` | `#090d16` | Page canvas |
| `--surface` | `#ffffff` | `#131c2e` | Cards, nav, drawers, modals |
| `--surface-subtle` | `#f1f5f9` | `#1a2333` | Sub-cards, table hover, pills |
| `--border` | `#e2e8f0` | `#1e293b` | Card & table hairlines |
| `--ink` | `#0f172a` | `#f8fafc` | Primary headings & amounts |
| `--muted` | `#64748b` | `#94a3b8` | Secondary captions & labels |
| `--primary` | `#059669` | `#10b981` | Primary actions, active nav, positive trends |
| `--accent` | `#2563eb` | `#60a5fa` | Informational insight accents |
| `--warning` | `#d97706` | `#fbbf24` | 80%+ budget warnings, review queues |
| `--danger` | `#dc2626` | `#f87171` | Over-budget, overdue, delete actions |

## 2. Typography & Numeric Formatting
- **Primary Font**: `"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`
- **Monospace Font**: `"JetBrains Mono", ui-monospace, monospace` (patterns, reference IDs)
- **Tabular Numerals**: `.tabular { font-variant-numeric: tabular-nums; }` applied to all KPI grids, tables, charts, and card lists so INR columns align cleanly.

## 3. Core Reusable Components (`frontend/src/components/common/`)
- **`FinancialSummaryCard`**: Standard KPI card (`eyebrow`, `value`, semantic `tone`, `subtitle`, optional `action` CTA).
- **`TabStrip`**: Accessible `role="tablist"` segmented navigation with optional unread count badge (`nav-badge`).
- **`DetailDrawer`**: Slide-over drawer (`Escape` + backdrop close, `role="dialog"`, `aria-modal="true"`) used by `QuickAddDrawer`, Transaction Edit/Split/Source, Record Card Payment, and Assistant Grounded Evidence.
- **`ConfirmDialog`**: Accessible modal confirmation for all destructive mutations.
- **`PageTitle`**: Unified page header (`title`, `description`, `actions` slot).
- **`FormField` / `Input` / `Select` / `Textarea` / `FieldError`**: Standardized form primitives.
- **`Button` / `Card` / `Badge` / `StatusPill` / `Toast` / `LoadingState` / `ErrorState` / `EmptyState`**: Consistent status pills (`confirmed`, `review`, `rejected`, `overdue`, `completed`), loading spinners, and retryable errors.
- **`QuickAddDrawer` & `FloatingChat`**: Global overlays anchored via `AssistantContext`, offset cleanly above `.mobile-bottom-nav` (`--mobile-nav-h: 64px + env(safe-area-inset-bottom)`).

## 4. Responsive Grid Breakpoints (`base.css` & `components.css`)
- **Desktop (`> 1040px`)**: 4-column `.stat-grid` / `.form-grid` / `.import-grid`, 2-column `.two-col` (`1.35fr 1fr`), sticky top navigation.
- **Tablet (`<= 1040px`)**: 2-column grids, single-column `.two-col`.
- **Mobile (`<= 768px`)**: Fixed 5-slot `.mobile-bottom-nav` (`Overview`, `Ledger`, `+` FAB, `Plan`, `More` sheet), `.desktop-table-view` hidden in favor of `.mobile-card-list`, 16px form inputs to prevent Safari zoom, `.chat-root` and `.bulk-bar` offset above mobile tab bar.
- **Small Mobile (`<= 520px`)**: Single-column grids across all stat/form layouts.
