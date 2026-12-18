# Before/after capture harness

Runs the app as a throwaway stack (in-memory PostgreSQL, made-up fixtures) on ports 8180/5199, so real data on
3000/8080 is never touched. Run from the repository root.

1. Create an env file OUTSIDE the repo with `ADMIN_PW`, `USER_PW`, `DB_PW`, `ENC_KEY`, `DOC_KEY` (random values;
   the two keys are `openssl rand -base64 32`; passwords need 8+ characters with letters and digits).
2. `docker compose -p fnc-uiaudit --env-file <env> -f docs/ui-ux/tools/compose.yml up -d`
3. `cd frontend && VITE_API_BASE_URL= VITE_BACKEND_ORIGIN=http://localhost:8180 npx vite --port 5199 --strictPort`
   (`frontend/.env` points at production: the empty override is required.)
4. `set -a; . <env>; set +a; node docs/ui-ux/tools/seed.mjs && node docs/ui-ux/tools/capture.mjs`
   Change `OUT` in `capture.mjs` to `screenshots/after` for the comparison run.
5. `docker compose -p fnc-uiaudit --env-file <env> -f docs/ui-ux/tools/compose.yml down -v`

Notes: the backend image is `fnc-app-backend:latest`. The "before" dashboard, insights and assistant shots were
retaken after raising the fixture budgets (the overrun-budget 500) and navigating to `/assistant` client-side.
The shell selectors in `capture.mjs` match the Phase 5 shell; check the page selectors after Phase 6.
