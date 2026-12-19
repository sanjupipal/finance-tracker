# Redesign progress (checkpoint)

## Approval — 2026-12-18
The user approved: design Direction A, plan phases 4–10, Phase 0 items **BD-1, BD-2, BD-3, BD-4, BD-5**, seed cleanup
limited to unused and unchanged rows, default theme **light**, "Add" label at 1024–1279px, and "Select all" covering
visible rows only. **Not approved:** optional BD-6b, BD-8, BD-10, BD-11/12 (UI uses the "without" behaviour).

No commits unless the user asks. Never run tests or captures against ports 3000/8080 (the user's real data).

## Status
| Track | Status | Test results |
|---|---|---|
| Phase 0 backend fixes (BD-1..5 + light default) | DONE | 253 tests, 0 failures, checkstyle PASS (re-run); security review PASS for BD-2 and V27 |
| Phase 4 design system | DONE | lint PASS, Vitest 531/531 PASS, build PASS (re-run by orchestrator) |
| Phase 5 shell and navigation | DONE | lint PASS, Vitest 581/581 PASS, build PASS (re-run); e2e NOT TESTED |
| Phase 6 dashboard | DONE | lint PASS, Vitest 597/597 PASS, build PASS (re-run); real-backend smoke for both roles PASS |
| Phase 7 remaining modules | DONE | lint PASS, Vitest 616/616 PASS, build PASS (combined re-run); mocked-API smoke only |
| Phase 8 responsive and accessibility | DONE (reviews pending) | lint PASS, Vitest 626/626, build PASS (re-run by orchestrator); e2e 14/14 PASS (agent run); axe and screen reader NOT TESTED |
| Phase 9 visual regression and functional tests | DONE for frontend; backend items D6, D8, D16, D17 and restore scope OPEN | lint, build, Vitest 634/634 PASS (re-run); e2e 14/14 PASS (agent run); backend 253/253 PASS |
| Phase 10 production-readiness audit | RUN, acceptance NOT met | gates PASS (backend 254, Vitest 636/636, e2e 14/14); open Critical and High, see `.claude/reports/releases/ui-redesign-2026-12-19.md` |

## Next steps (all need the owner's decision)
1. Default admin password: set the deployment variables, then remove the default from `application.yml`.
2. Cross-account access gaps.
3. Complete backup/restore.
Throwaway test stack torn down on 2026-12-19; `tools/README.md` explains how to recreate it.
