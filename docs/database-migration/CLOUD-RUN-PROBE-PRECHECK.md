# Cloud Run Probe Pre-Check

Date: 2026-12-19. Read-only audit done before any resource was created.

## Existing GCP state (before the probe)

| Item | Found |
|---|---|
| Project / region | `trackapp-267319`, `asia-south1` |
| Cloud Run services | `finance-tracker-backend` (SA `finance-backend-runner`), `finance-frontend` (SA `finance-frontend-runner`) |
| Secret Manager | `finance-db-password` (Cloud SQL), `neon-finance-trial-direct-url` (Neon trial owner URL) |
| Service accounts | 6, none created for benchmarking |
| Artifact Registry | `finance-tracker-docker` (repo for images) |
| VPC connectors / NAT | None. No networking changes were made |

Production services were not modified. Their env vars, secrets and Cloud SQL bindings were not touched.

## Credentials

- The Neon trial owner password was rotated earlier. The current owner credential is in Secret Manager as version 2 of `neon-finance-trial-direct-url`. The previous version is disabled.
- **Not met:** "not exposed in previous sessions". Every Neon credential tool returns the password into the conversation. The rotated value and the benchmark role's password were both returned this way. Rotate again after the benchmark if a credential that was never shown here is required.
- The probe does **not** use the owner credential. It uses a dedicated read-only role, `bench_reader`, created on `ft_bench_synthetic` only, with SELECT-only access on `public`. Its URL lives in its own secret, `neon-bench-reader-url`, readable only by the probe's service account.
- No production Cloud SQL credential was used or copied.

## Database choice (deviation)

The brief says the probe connects only to `finance_tracker_trial`. The workload section asks for the synthetic dataset, which lives in `ft_bench_synthetic`. Both are non-production Neon databases. The probe uses `ft_bench_synthetic` for all tests. It never connects to Cloud SQL.

## Resources to create (temporary) and their cost

| Resource | Cost | Free allowance / note |
|---|---|---|
| Cloud Run service `bench-neon-probe` (min 0, max 1, 1 vCPU, 512 MiB, timeout 120 s, private) | ₹0 expected | Request-based billing. Free tier per month: 180,000 vCPU-s, 360,000 GiB-s, 2M requests (verified cloud.google.com/run/pricing). Billing account usage not readable from here |
| Artifact Registry image `bench-probe:v1` | ~₹0 | Small image; deleted after the test. Repo storage shares the 0.5 GiB free allowance per billing account |
| Service account `bench-probe` | ₹0 | No project roles. Read access to one secret only |
| Secret `neon-bench-reader-url` | ₹0 | Within 6 free active versions |
| Neon role `bench_reader` | ₹0 | Free plan |

Maximum possible Cloud Run cost in this test is ₹0 under the free tier. Anything beyond that needs approval before the test ends.

## Controls

- Cloud Run: `--no-allow-unauthenticated`, `--min-instances 0`, `--max-instances 1`. Verified unauthenticated calls return 403.
- Every probe endpoint caps its work per request (`n` ≤ 100, pool requests ≤ 100, concurrency ≤ 20).
- No health-check loop; each measurement is a single request.
- Pool: HikariCP maximum 3, minimum idle 0. Pooled runs use the Neon pooler host with `prepareThreshold=0`.

## Cleanup plan

Delete the Cloud Run service, the image package `bench-probe`, the secret `neon-bench-reader-url` with its IAM binding, the service account `bench-probe`, and the Neon role `bench_reader`. Keep the Neon trial project, `finance_tracker_trial`, `ft_bench_synthetic`, and `neon-finance-trial-direct-url`.

## Pre-check result

**PASS** to proceed within the free allowances. The credential-exposure item is **not met** and is documented as a risk.
