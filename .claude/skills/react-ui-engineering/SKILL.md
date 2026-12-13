---
name: react-ui-engineering
description: Use when developing, refactoring, or styling React 19 / TypeScript components, TanStack Query hooks, Zod forms, API services, or Capacitor UI in frontend/.
---

# React UI Engineering

## Scope
Frontend TypeScript/React SPA and Vitest tests under `frontend/`.

## Prerequisites & Required References
- Read [architecture.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/architecture.md) and [tech-stack.md](file:///home/sanju/Desktop/Fnc-app/.claude/memory/tech-stack.md).
- Inspect `frontend/src/services/http/client.ts`, `frontend/src/types/domain.ts`, and `frontend/src/app/router.tsx`.

## Workflow
1. Add or update TypeScript interfaces in `frontend/src/types/domain.ts` matching backend DTOs.
2. Add typed API methods in `frontend/src/services/api/<feature>.ts` using `client.ts` (`getJson`, `postJson`, `postNoBodyJson`, `postVoid`, `deleteVoid`, `postForm`).
3. Implement feature UI under `frontend/src/features/<feature>/` with TanStack Query (`useQuery`/`useMutation`), React Hook Form + Zod, and `useToast`.
4. Handle `LoadingState`, `ErrorState` (with Retry), and `EmptyState` using shared primitives from `frontend/src/components/common/`.
5. Register routes under `<AppShell />` in `frontend/src/app/router.tsx` (13 current routes) and links in `components/layout/Navigation.tsx`.
6. Add or update Vitest tests in `frontend/tests/`.

## Implementation Standards
- **Stack:** React 19.3.0, TypeScript 5.9.3, Vite 8.3.2, TanStack Query 5.102.8, React Hook Form 7.89.0, Zod 4.6.5, Capacitor 8.5.3 (`@capacitor/core`, `@capacitor/ios` for iOS SMS import via `plugins/sms-import.ts`).
- **Styling:** Use CSS tokens and classes in `frontend/src/styles/index.css` (no Tailwind CSS).
- **HTTP & CORS:** `client.ts` uses `credentials: 'same-origin'` and `VITE_API_BASE_URL || ''`.

## Restrictions
- Never call raw `fetch()` inside components or pages.
- Never use `any` where domain types apply, and never edit `node_modules/`.

## Verification Commands
```bash
cd frontend && npm run lint && npm test && npm run build
```

## Failure Handling
If `tsc -b`, ESLint, or Vitest fails, fix type mismatches against `domain.ts`, resolve lint warnings/errors, and re-run the full three-command frontend gate.

## Expected Deliverables
Updated `frontend/src/` and `frontend/tests/` files plus verified `lint`, `test`, and `build` command outputs.
