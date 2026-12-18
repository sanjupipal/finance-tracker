# Accessibility audit (Round 1), WCAG 2.2 AA

**Method.** **T** = tested in Chrome via Playwright on `:5199` (admin fixture; 320–1440 px). **C** = read from source. **M** = ratio computed from `tokens.css` hex values. No screen reader was run, so announcement behaviour is inferred. No axe scan. 400% zoom was approximated with a 320×256 viewport. Light theme unless stated.

| ID | Sev | WCAG | Problem | Evidence |
|---|---|---|---|---|
| A01 | Critical | 1.4.10, 1.4.4 | **No primary navigation from 769 to 1040 px** (includes 200% zoom on a 1920 px screen). `.desktop-nav` hides at ≤1040, the bottom bar appears only at ≤768. Overview, Transactions, Planning, Insights and Wealth have no nav link. | **T** at 769, 900, 1024, 1040; `components.css` breakpoints |
| A02 | Critical | 1.4.10 | Header is clipped with no horizontal scroll (`body overflow-x:hidden`). At 320 px **Sign out is wholly off-screen** (x=324) and is not in More; Ask AI is off-screen at 320/360. At 1041–~1234 px "+ Add Transaction" is clipped. | **T** 320, 360, 1100 |
| A03 | Critical | 2.4.3, 4.1.2 | **Dialogs do not manage focus.** Delete confirm and Inspect drawer open with focus left on the page behind; Tab walks the ledger underneath. Quick-add focuses Amount but Tab/Shift+Tab escapes to page controls. No `inert`. Focus is not returned on close (`BODY` after Escape). | **T**; `ui.tsx` `DetailDrawer`, `ConfirmDialog`. PDF password modal same pattern, also no Escape (**C**) |
| A04 | High | 1.4.3 | White on fills fails 4.5:1. Primary 3.77 light / **2.54 dark**; success 2.54 / **1.92**; danger 4.83 / **2.77**. Affects primary, Add, Mark Paid, Delete, active pills, user chat bubbles. | **M**, matches EVIDENCE measurements |
| A05 | High | 1.4.3 | Light theme text: primary on surface 3.77, on primary-soft (active nav) 3.58; warning on surface 3.19; muted on subtle 4.34. | **M** |
| A06 | High | 3.3.1, 3.3.3 | Quick-add: empty submit shows only a detached toast outside the modal. No inline error, `aria-invalid`, `required`, or focus move. The `error=` prop never fills (no zod resolver). Bills form is also toast-only. | **T** quick-add; **C** bills |
| A07 | High | 1.3.1, 4.1.2, 3.3.2 | Unnamed controls: table selects in Settings → Accounts & cards; Split category/amount rows; SMS textarea (placeholder only). Split remove buttons are named "✕". | **T** |
| A08 | High | 2.5.3, 4.1.2 | Theme button shows "Dark"/"Light" but is named "Toggle color theme": voice users cannot say the visible word, and state is not exposed. (2.5.3 is level A.) | **T** |
| A09 | High | 2.4.2 | Every route and tab has the same document title; nothing announces a route change. | **T** |
| A10 | Medium | 2.4.6 | Ledger has "Inspect" and "Delete" ×37 each with no row context; Notifications "Save" ×18; Accounts "Edit/Quick Balance/Archive" ×5. | **T** |
| A11 | Medium | 4.1.3 | Toasts mount `role="status"` together with their text, so may not be announced; errors use the same polite role. Settings search results and register errors have no live announcement. | **T** DOM; SR not tested |
| A12 | Medium | 4.1.2, 2.1.1 (APG) | `role="tab"` without `tabpanel`/`aria-controls`; arrow keys do nothing; all tabs are tab stops. Dashboard period "tabs" are really a toggle group. | **T** |
| A13 | Medium | 2.4.11 | Mobile bottom bar **entirely covers** focused controls: ledger Edit/Delete/Select All, bill Category, preference fields. Needs `scroll-padding-bottom`. | **T** 390×844 |
| A14 | Medium | 1.4.11 | Field borders 1.48 light / 1.64 dark. Field focus is `outline:none` plus a 1 px colour change and a 1.2:1 glow; chat input has the colour change only. Dark donut "Dining" slice `#0f172a` is 1.05:1. | **M**; focus styles **T** |
| A15 | Medium | 4.1.2, 1.3.1 | Current page not exposed (`aria-current`) on mobile tabs or Settings sidebar; mobile current tab is colour-only (also 1.4.1). Chat launcher and More lack `aria-expanded`; More and chat lack `aria-modal`. Launcher stays named "Open…" when it closes. | **T** |
| A16 | Medium | 1.4.10 | Chat panel at 320×256 starts at y=−63, so its header and Close are off-screen. | **T** |
| A17 | Low | 2.4.1 | No skip link; 11 tab stops before content on desktop. Headings/`main` give a partial bypass. | **T** |
| A18 | Low | 1.3.1 | Settings nests `<main>` inside `<main>`. Top `nav` unnamed; `aria-label` on role-less `.desktop-nav` and `.donut` is ignored. Tables lack captions. | **T** |
| A19 | Low | 3.3.2 | Register/goal forms do not mark required fields. | **T** |
| A20 | Low (AAA / good practice) | 2.3.3 | `prefers-reduced-motion` is ignored; only the in-app preference reduces motion. | **T** |

## What passes (tested)
- Escape closes quick-add, delete confirm, chat and More. Ledger drawer closes too.
- Focus order in the header follows visual order; buttons and links show a 2 px outline.
- 2.5.8 target size: many controls are under 24 px (checkboxes 13 px, text links 18–20 px), but none sampled on 8 views failed the spacing exception. Mobile comfort is still poor.
- Login error uses `role="alert"`; register errors are inline with `aria-invalid`.
- Most filters and forms have accessible names; `lang="en"`; zoom is not disabled.

## Requirements for the redesign
1. One navigation that exists at **every** width; test 320, 768, 900, 1024, 1280 and 200/400% zoom. No `overflow-x:hidden` as a mask.
2. One dialog primitive (native `<dialog>.showModal()` needs no new dependency): initial focus, inert background, Escape on the top layer only, focus return. Use it for drawer, confirm, PDF password, More sheet, user menu.
3. Token pairs checked in both themes: dedicated `--on-primary/-success/-danger`; text ≥4.5, field borders and focus ring ≥3. One `:focus-visible` ring, fields included.
4. Forms: zod resolver, inline errors, focus the first invalid field.
5. A persistent live region for toasts; per-route `document.title` and focus to `h1`; skip link.
6. Row actions named with context ("Delete Sample Cafe, ₹1,850").
7. New user menu and More: disclosure buttons with `aria-expanded`, keyboard operable, Sign out reachable at 320 px.

## Not tested
Screen readers, forced-colors mode, text-spacing override (1.4.12), Capacitor/Android, user-role keyboard paths, session-expiry flows, high-contrast preference.
