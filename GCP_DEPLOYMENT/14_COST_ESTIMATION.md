# 14 Cost Estimation

**Region:** asia-south1 (Mumbai)  
**Currency:** USD  
**Date:** 2026-12-13

---

## 1. Monthly Cost Breakdown (Estimated)

| Service | Tier | Configuration | Monthly Cost (USD) |
|---|---|---|---|
| **Cloud Run Backend** | Dev | 2 vCPU, 1GiB, 100k req, 5M CPU-sec | $0.50 - $5.00 |
| | Prod | 2 vCPU, 1GiB, 1M req, 50M CPU-sec | $15 - $40 |
| **Cloud Run Worker** | Dev | 1 vCPU, 1GiB, 1k req, 1M CPU-sec | $0.05 - $0.50 |
| | Prod | 1 vCPU, 1GiB, 100k req, 10M CPU-sec | $5 - $15 |
| **Cloud SQL PostgreSQL** | Dev | db-f1-micro (1 vCPU, 1.7GB), 10GB SSD | $7.30 |
| | Prod | db-custom-1-3840 (1 vCPU, 3.75GB), 50GB SSD, HA | $45 - $60 |
| **Cloud Storage** | Dev | 1 GB standard | $0.02 |
| | Prod | 10 GB standard + 1 GB Coldline | $0.26 + $0.01 |
| **Secret Manager** | Both | 6 secret versions | $0.36 |
| **Artifact Registry** | Both | 5 GB storage | $0.50 |
| **Cloud Tasks** | Both | 100k operations | $0 - $1.00 |
| **Cloud Scheduler** | Both | 3 jobs | $0.10 |
| **Firebase Hosting** | Dev | Spark (free) | $0.00 |
| | Prod | Blaze (10 GB egress) | $1.00 |
| **Cloud Logging** | Both | 50 GB ingested | $2.50 |
| **Cloud Monitoring** | Both | 100 custom metrics | $0 - $0.60 |

### Totals

| Environment | Estimated Monthly |
|---|---|
| **Development** | **$10 - $15** |
| **Production** | **$70 - $130** |

---

## 2. Cost Drivers

| Driver | Impact | Optimization |
|---|---|---|
| Cloud Run CPU-seconds | High | Use `--concurrency`, reduce CPU, tune timeout |
| Cloud SQL instance class | High | Use `db-f1-micro` for dev; right-size prod |
| Cloud Run min instances | Medium | Keep at 0 for dev; 1 for prod to avoid cold starts |
| Cloud Storage egress | Low | Enable CDN, use signed URLs for downloads |

---

## 3. Cost Optimization Recommendations

1. **Use Cloud Run CPU throttling:** `--cpu-throttling` for background worker
2. **Schedule dev environment shutdown:** Cloud Scheduler to scale to 0 nights/weekends
3. **Use Coldline for backups:** Lifecycle policy moves >90 day backups to Coldline
4. **Monitor with budgets:** Set budget alerts at $50 (dev) and $200 (prod)

---

## 4. Free Tier Availability (Always Free)

| Service | Free Tier |
|---|---|
| Cloud Run | 2M requests/month, 180k vCPU-sec, 360k GiB-sec |
| Cloud Storage | 5 GB standard storage |
| Cloud Logging | 50 GB/month |
| Cloud Monitoring | 150 MB/month metrics |
| Artifact Registry | 0.5 GB |

**Verdict:** Dev environment fits within free tier for low usage.

---

## 5. Cost Tracking

```bash
# Set budget alert
gcloud billing budgets create \
    --billing-account=<BILLING_ACCOUNT_ID> \
    --display-name="Finance Tracker Dev" \
    --budget-amount=20USD \
    --threshold-rules=percent=50,percent=90,percent=100
```