---
name: react-ui-engineering
description: Engineering guidelines for the React 19 SPA, TypeScript, Vite, TanStack Query, React Hook Form + Zod, centralized HTTP client, and CSS design tokens.
---

# React UI Engineering

Use this skill when developing, refactoring, or styling frontend components and feature pages in the Finance Tracker AI React SPA (`frontend/`).

## Engineering Rules & Conventions

1. **Stack & Tooling**:
   - React 19.3.0, TypeScript 5.9.3, Vite 8.3.2, React Router DOM 7.18.4, TanStack Query 5.102.8, React Hook Form 7.89.0, Zod 4.6.5.
   - Vitest + JSDOM for unit testing (`npm test`), ESLint (`npm run lint`), Prettier (`npm run format:check`).

2. **Centralized HTTP Client**:
   - All API calls must go through `frontend/src/services/http/client.ts` (`getJson`, `postJson`, `postNoBodyJson`, `postVoid`, `deleteVoid`, `postForm`).
   - Never call raw `fetch()` directly inside reusable components or feature pages.
   - Use feature API service modules under `frontend/src/services/api/` targeting `/api/v1` JSON endpoints.

3. **State Management & Forms**:
   - Use TanStack Query (`useQuery` / `useMutation`) for server state. Invalidate relevant query keys upon successful mutations.
   - Use React Hook Form + Zod schema validation for forms, reporting errors via `useToast`.

4. **UI States & Primitives**:
   - Every data-fetching page must handle three distinct states: `LoadingState`, `ErrorState` (with a Retry button), and `EmptyState`.
   - Use shared UI components from `frontend/src/components/common/` (`Card`, `Button`, `Badge`, `Toast`, `ConfirmDialog`, `Input`, `Select`, etc.).

5. **Styling & Routing**:
   - Use design tokens and CSS classes defined in `frontend/src/styles/index.css` (yellow brand `#eab308`/`#ca8a04`, slate text, ivory background `#fefce8`). No Tailwind CSS in the React SPA.
   - Register routes in `frontend/src/app/router.tsx` nested under `<AppShell/>`.

6. **Build Verification**:
   - Run `cd frontend && npm run lint && npm test && npm run build` (`tsc -b && vite build`) to verify frontend integrity.
