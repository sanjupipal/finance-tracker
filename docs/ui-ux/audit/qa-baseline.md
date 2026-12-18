# QA baseline (Round 1)

## Baseline: PASS
`cd frontend && npm run lint && npm test && npm run build`, no source edits.

| Gate | Result | Detail |
|---|---|---|
| Lint | PASS | exit 0 |
| Vitest | PASS | 23/23 files, 437/437 tests |
| Build | PASS with warning | JS 701.82 kB (gzip 194.92), CSS 22.90 kB; Vite >500 kB chunk warning |

Backend and Docker Compose gates: NOT TESTED (outside this task).

## Defects (throwaway app, :5199)
New findings; `EVIDENCE.md` items (dashboard/insights 500, header overflow, contrast) are not repeated.

### Critical
**Q1. Any ledger date filter returns 500.**
- Repro: `/transactions?from=2026-12-01`, `?to=...`, or both. Also dashboard "Filter Ledger".
- Backend error: `timestamp without time zone >= character varying`. Likely source: string date arguments near lines 100-106 of the search query builder (`fromDate`/`toDate`).
- UI shows "Showing 0 matching transaction(s)" plus, after retries, "Unable to execute filtered search". Category insight routes that carry `from`/`to` will hit the same fault (inferred).

### High
**Q2. Bulk actions apply to rows hidden by a filter.** Select All (37), then type a merchant filter: 1 row visible, bar still says 37, confirm reads "Delete 37 transaction(s)?". Categorize, Set Type and Confirm share the selection.

**Q3. Bulk action bar is never in view after selecting a row.** `position: sticky` is defeated by `html, body {overflow-x: hidden}` (`base.css:14`). Bar top was y=2639 at 1440px and y=5785 at 390px. Overriding overflow at runtime put it back in view.

**Q4. Dialogs do not manage focus.**
- Add Transaction drawer: 18 of 30 Tabs left the drawer despite `aria-modal`.
- Delete confirm: focus stays on the row button behind; 6/6 Tabs outside the modal.
- Focus is not returned to the trigger (drawer, chat: lands on `body`).
- Mobile More sheet: no `aria-modal`, focus stays on "More", Tabs escape.

### Medium
- **Q5.** Amount `1e15` in Add Transaction returns 500 (`numeric field overflow`) with a generic toast; expected 400.
- **Q6.** A parsed statement preview is lost on reload and is not listed anywhere to resume. Loss on tab switch is inferred from component state.
- **Q7.** Form errors (quick add, budgets, bills, goals, accounts, investments) are toast-only: no inline text or `aria-invalid`. Bills give one generic message. Error toasts use `role="status"` and stayed for over 12s.
- **Q8.** Ledger flashes "No transactions match the current filters" on each filter keystroke, although matches exist.
- **Q9.** Tabs have no arrow-key support or `tabpanel`. Inspect drawer tabs are plain buttons; split rows have an unlabelled select and input.

### Low
- "Discard Staged Preview" deletes without confirmation.
- Escape does not cancel the inline Quick Balance editor.
- At 390px the chat launcher covers row Delete buttons while scrolling (not at page bottom).
- Dev server only: reloading `/assistant` as USER gets a raw 403 (extends the known proxy issue).

## USER vs ADMIN: PASS
- No Ask AI link, chat launcher or "Import & Sources" tab for USER.
- `/import`, `/mailbox`, in-app `/assistant` and all 11 administration `?section=` URLs show "Access denied (403)". Unknown section keys fall back to the overview.
- Settings nav lists only Overview and four personal sections; searching "backup" shows 0.
- 15 admin API calls as USER returned 403.
- `POST /api/v1/settings/person` is open to USER (empty body gave 400, not 403). `SecurityConfig` permits it explicitly; noted, not filed.
- No account Edit/Archive on the USER's account view.

## Behaved correctly
- Escape closes drawer, confirm, chat and More sheet; backdrop closes drawer and More sheet.
- Double-click Save sends one POST.
- Server rejects negative edit amount, long merchant, negative goal contribution and negative card limit.
- Login and register validation; password form disabled with field errors.
- Wizard: Parse disabled with no file; bad extension, empty CSV and fake PDF rejected cleanly; valid CSV previews and discards.
- Chat answered a spend question (AI provider `none`).
- Tab deep links work; invalid `?tab=` falls back.
- At 390/360: More sheet navigation, FAB drawer, Save and chat Send are reachable.

## Not tested
- Statement Confirm & Import, row editing in preview, password-protected PDF modal, OCR/AI fallback, multi-file and drag-and-drop.
- Gmail OAuth, mailbox disconnect/purge, iOS SMS import.
- Review approve/reject and duplicate resolution (empty queues).
- Accepting any destructive confirm in the UI (transaction dialogs were opened and cancelled only); backup/restore; household, rules, automation and AI setting saves.
- Real password change, session revocation, registration success.
- 768px interactions, dark-theme interactions, screen readers, Safari/Firefox, Capacitor native.
- Playwright e2e suite (`npm run test:e2e`).

## Test data left in the throwaway app
One USER account "QA user acct", one pasted non-bank SMS batch, budgets copied from the previous month. The QA transaction was deleted. Non-localhost requests were blocked; ports 3000/8080 were not touched.
