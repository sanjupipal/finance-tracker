# Design Critic — Round 1

Severity: **S1** breaks access or trust · **S2** materially hurts daily use · **S3** polish. Based on screenshots and source; no live interaction.

## A. Challenges to the brief and the target

| # | Sev | Objection | Counter-proposal |
|---|---|---|---|
| A1 | S1 | **The target nav drops destinations.** Neither the bar nor More contains Insights or Accounts / Net Worth, and More has no theme, profile or Sign out. | Test every `NAV_ITEMS` entry and tab against the new map before design starts. |
| A2 | S1 | **It flattens tabs into peers.** Budget / Goals / Subscriptions split Planning; Cards / Investments split Wealth; Mailbox / Import / Review are Transactions tabs listed three times. Active states, tab permissions and aliases get muddled. | Keep five pillars: Dashboard, Transactions, Budget (=Planning), Wealth, Insights. Cards and Investments stay Wealth tabs. |
| A3 | S2 | **Review is buried in More**, losing the actionable badge, which signals the only recurring chore. | Badge stays on Transactions. |
| A4 | S2 | **No user menu in the reference**, though the brief asks for one. The extra control competes with six labels and a long CTA. | Avatar menu: name, theme, Settings, Sign out. Define the 768–1280 collapse first. |
| A5 | S2 | **"Add Income / Expense" is false.** QuickAdd also does Transfer, Refund and Investment. | "Add transaction" / "Add". |
| A6 | S1 | **Fabricated numbers.** Investments are cost basis only ("market returns are not estimated"), so "+2.4% vs last month" implies performance. The overview code shows a previous-period comparison for spend, not net worth. A red "-6.1%" on *lower* spend inverts the meaning. | Show a delta only where the API returns one; colour by good/bad, label direction. |
| A7 | S2 | **Gold text fails AA.** Estimated from the image, gold is about 3:1 on white and below 4.5 for the small "OVERVIEW" eyebrow and ".AI". Gold bars on near-white tracks are also weak, and gold reads as "warning". | Gold for decoration only; a separately tested darker text token; status colours stay distinct. |
| A8 | S2 | **Condensed serif display.** Tight at small sizes; needs a self-hosted file (CSP), which even the current fonts lack. "₹" and lakh grouping must be checked. | One self-hosted sans with tabular figures; serif for the wordmark at most. |
| A9 | S2 | **Editorial whitespace.** "Welcome back" plus a slogan spends about 300px before data. This density would wreck a 36-row ledger. | Compact page header; separate density for tables and settings. |
| A10 | S3 | **Quick actions duplicate nav**, and the floating chat duplicates More → Assistant. "Reconcile transactions" may name a flow we lack. | Cut the panel. |

The target is also light-only with no empty, error or setup state. Today's users need exactly those.

## B. Over-built or redundant in the current app

| # | Sev | Finding → change | What is lost |
|---|---|---|---|
| B1 | S2 | **Dashboard has about 11 blocks** and eight headline money figures. Keep: actions needed, four KPIs, spend by category, upcoming bills, budgets at risk, five recent rows. | At-a-glance net worth, trend, goals (one click away). Keep one net worth line. |
| B2 | S2 | Trend chart: constant salary flattens expenses into stubs. Donut's Dining colour (`#0f172a`) nearly vanishes on dark. Replace with expense-only columns and ranked bars. | Income-vs-expense comparison; keep net savings as text. |
| B3 | S2 | Accounts with inline balance edit on Dashboard duplicates Wealth; Settings also has "Accounts & Cards". Make Wealth the owner. | One-click balance edit; retain only in the setup prompt. |
| B4 | S2 | Add appears in header, hero and ledger card; Ask AI in header, hero, floating button, insight and budget cards. Keep one global each, plus contextual "why". | Little; hero buttons are pure repeats. |
| B5 | S2 | Notifications: 18 cards, each with quiet hours and its own Save (~4,200px). Compact rows, expand for detail, one Save. | Instant visibility of per-alert settings. A global quiet-hours control needs backend confirmation; do not assume it. |
| B6 | S2 | Settings overview repeats the sidebar as ~14 status cards ("READY", "HEALTHY"). Three sections cover transaction automation/import. Open on Profile, show only attention states, group related sections. | Status-at-a-glance; deep links must redirect. |
| B7 | S2 | Ledger: a red Delete on all 36 rows, eight filters always open. Use a row menu, and search plus a Filters drawer. | One extra click to delete or filter. |
| B8 | S3 | Import shows telemetry, "Reprocess Raw Messages", "Demo Mailbox (Local Testing)", OCR/AI toggles. Move under Advanced; hide the demo outside development. | Faster troubleshooting. |
| B9 | S3 | Insights repeats Dashboard alerts and categories. Dashboard shows one alert; Insights owns analysis (forecast, runway). | Some dashboard context. |
| B10 | S3 | Always-open Add Account / Set Budget forms push content down; "Active Cards: 1" and annual-fee KPIs are filler. Use buttons and drawers. | Immediate form entry. |

## C. Required before redesign sign-off
1. Fix the known overview/insights 500 first; no layout survives an error-only page.
2. Publish an IA map: every route, tab and role → new home.
3. Design empty, setup and error states first: a new account is a wall of ₹0.00.
4. No metric, delta or action without a named API field.
