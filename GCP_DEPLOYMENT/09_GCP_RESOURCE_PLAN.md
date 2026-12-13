# 09 GCP Resource Plan

**Date:** 2026-12-13  
**Region:** asia-south1 (Mumbai)  
**Project:** TBD (user to provide)

---

## 1. Required GCP Services

| Service | Enable Command | Purpose |
|---|---|---|
| Cloud Run | `gcloud services enable run.googleapis.com` | Backend + Worker hosting |
| Cloud SQL | `gcloud services enable sqladmin.googleapis.com` | PostgreSQL database |
| Cloud Storage | `gcloud services enable storage.googleapis.com` | Document storage |
| Secret Manager | `gcloud services enable secretmanager.googleapis.com` | Secrets |
| Artifact Registry | `gcloud services enable artifactregistry.googleapis.com` | Docker images |
| Cloud Build | `gcloud services enable cloudbuild.googleapis.com` | CI/CD |
| Firebase Hosting | `gcloud services enable firebasehosting.googleapis.com` | Frontend hosting |
| Cloud Tasks | `gcloud services enable cloudtasks.googleapis.com` | Background jobs |
| Cloud Scheduler | `gcloud services enable cloudscheduler.googleapis.com` | Scheduled jobs |
| Cloud Logging | `gcloud services enable logging.googleapis.com` | Logs |
| Cloud Monitoring | `gcloud services enable monitoring.googleapis.com` | Metrics/alerts |
| Gmail API | `gcloud services enable gmail.googleapis.com` | Gmail sync |

---

## 2. Resource Specifications

### 2.1 Cloud Run - Backend Service

| Parameter | Value | Rationale |
|---|---|---|
| Service name | `finance-tracker-backend` | Clear naming |
| Region | `asia-south1` | Mumbai region |
| CPU | 2 vCPU | Tesseract OCR + concurrent requests |
| Memory | 1024 MiB | Java heap + Tesseract native memory |
| Concurrency | 80 | Per-instance request limit |
| Min instances | 0 (dev) / 1 (prod) | Cold start vs cost |
| Max instances | 10 | Cost control |
| Request timeout | 300s | Long imports/OCR |
| Health check | `/api/v1/health` | DB connectivity |
| VPC connector | Optional | If Cloud SQL private IP |

### 2.2 Cloud Run - Worker Service

| Parameter | Value | Rationale |
|---|---|---|
| Service name | `finance-tracker-worker` | Background processing |
| CPU | 1 vCPU | Batch processing |
| Memory | 1024 MiB | OCR + parsing |
| Concurrency | 1 | Single-threaded jobs |
| Min/Max instances | 0 / 5 | Scale on queue depth |
| Request timeout | 1800s | Long-running jobs |
| No public ingress | Internal only | Security |

### 2.3 Cloud SQL - PostgreSQL

| Parameter | Value | Rationale |
|---|---|---|
| Instance name | `finance-tracker-db` | |
| Version | PostgreSQL 16 | Latest LTS |
| Tier | `db-f1-micro` (dev) / `db-custom-1-3840` (prod) | 1 vCPU, 3.75GB RAM |
| Region | `asia-south1` | Same as Cloud Run |
| Storage | 20 GB SSD, auto-resize | |
| Backup | Daily, 7-day retention | Point-in-time recovery |
| High availability | Yes (prod) | Regional failover |
| Auth | IAM + password | Cloud Run IAM auth |

### 2.4 Cloud Storage

| Parameter | Value |
|---|---|
| Bucket name | `finance-documents-<PROJECT_ID>` |
| Location | `asia-south1` |
| Storage class | Standard (hot), Coldline (archive) |
| Lifecycle | OCR temp: 1 day, Backup: 90 days → Coldline |
| Public access | Prevented |
| Uniform bucket-level access | Enabled |
| Versioning | Enabled (for exports/backups) |

### 2.5 Secret Manager

| Secret | Description | Rotation |
|---|---|---|
| `app-token-encryption-key` | AES-256-GCM key | Annual |
| `app-document-password-key` | PDF vault encryption | Annual |
| `google-client-id` | OAuth client ID | On compromise |
| `google-client-secret` | OAuth client secret | Annual |
| `openrouter-api-key` | LLM API key | On rotation |
| `app-api-token` | Optional auth token | On compromise |

### 2.6 Firebase Hosting

| Parameter | Value |
|---|---|
| Project | Same as GCP project |
| Hosting site | `<PROJECT_ID>.web.app` |
| Custom domain | Optional (user provided) |
| Rewrites | `/api/**` → Cloud Run, `/assistant/**` → Cloud Run |

### 2.7 Artifact Registry

| Parameter | Value |
|---|---|
| Repository | `finance-tracker-docker` |
| Format | Docker |
| Region | `asia-south1` |
| Cleanup policy | Keep last 10 images per service |

### 2.8 Cloud Tasks

| Queue | Target Service | Max Rate |
|---|---|---|
| `import-tasks` | `finance-tracker-worker` | 10/s |
| `gmail-sync-tasks` | `finance-tracker-worker` | 5/s |
| `maintenance-tasks` | `finance-tracker-worker` | 1/s |

### 2.9 Cloud Scheduler

| Job | Schedule | Target |
|---|---|---|
| `daily-backup` | `0 2 * * *` (2 AM IST) | HTTP → worker/backup |
| `weekly-reconciliation` | `0 3 * * 0` (Sunday 3 AM) | HTTP → worker/reconcile |
| `monthly-subscription-scan` | `0 4 1 * *` (1st of month) | HTTP → worker/subscriptions |

---

## 3. IAM & Service Accounts

### 3.1 Service Accounts

| Account | Roles |
|---|---|
| `finance-tracker-backend@<PROJECT>.iam.gserviceaccount.com` | Cloud SQL Client, Secret Manager Accessor, Storage Object Admin (documents bucket), Cloud Tasks Enqueuer |
| `finance-tracker-worker@<PROJECT>.iam.gserviceaccount.com` | Cloud SQL Client, Secret Manager Accessor, Storage Object Admin, Gmail API (user impersonation) |

### 3.2 Least Privilege

- No `Owner` or `Editor` roles on project
- Only required IAM roles per service account
- Use workload identity for Cloud Run → Secret Manager/Cloud SQL

---

## 4. Networking

| Component | Configuration |
|---|---|
| Cloud Run Ingress | All (public) for backend, Internal for worker |
| Cloud SQL | Private IP only (via VPC connector or Cloud SQL Proxy) |
| Cloud Storage | Public access prevention enforced |
| VPC | Default VPC with Serverless VPC Access connector |

---

## 5. Cost Estimation (Monthly, USD)

| Resource | Dev | Prod (estimated) |
|---|---|---|
| Cloud Run Backend | $0-5 | $15-40 |
| Cloud Run Worker | $0-2 | $5-15 |
| Cloud SQL (db-f1-micro) | $7 | $7 |
| Cloud SQL (prod, 1 vCPU 3.75GB) | - | $40-60 |
| Cloud Storage (10 GB) | $0.20 | $1-5 |
| Secret Manager (6 secrets) | $0.36 | $0.36 |
| Artifact Registry (5 GB) | $0.50 | $0.50 |
| Cloud Tasks | $0 | $0-2 |
| Cloud Scheduler | $0 | $0 |
| Firebase Hosting | Free | Free (Spark) / $0.10/GB (Blaze) |
| **Total Estimate** | **~$8-15** | **~$70-130** |

*Note: Costs vary by usage. Cloud Run billing is per-request + CPU/memory-seconds.*

---

## 6. Deployment Order

1. Enable APIs
2. Create Artifact Registry repository
3. Create Cloud SQL instance + database + user
4. Create Cloud Storage bucket + lifecycle
5. Create Secret Manager secrets
6. Create service accounts + IAM bindings
7. Build & push Docker images via Cloud Build
8. Deploy worker service (no public ingress)
9. Deploy backend service (public)
10. Configure Cloud Tasks queues
11. Configure Cloud Scheduler jobs
12. Configure Firebase Hosting + rewrites
13. Run migration utility (SQLite → PostgreSQL)
14. Smoke test all endpoints

---

## 7. Terraform / Infrastructure as Code (Future)

Recommended: Manage resources via Terraform for reproducibility.