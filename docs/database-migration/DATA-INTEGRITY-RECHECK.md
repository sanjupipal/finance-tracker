# Data Integrity Recheck

Date: 2026-12-19 (UTC). Read-only queries only. No schema changes, no test writes, no production writes.

## Neon trial: `finance_tracker_trial`

| Check | Expected (production baseline) | Trial result | Match |
|---|---|---|---|
| Base tables | 40 | 40 | Yes |
| Indexes | 135 | 135 | Yes |
| Constraints | 456 | 456 | Yes |
| Triggers | 2 | 2 | Yes |
| Functions | 1 | 1 | Yes |
| Flyway successful rows | 28 | 28 | Yes |
| Flyway failed rows | 0 | 0 | Yes |
| `transactions` rows | 0 | 0 | Yes |
| `statement_import_rows` | 143 | 143 | Yes |
| `users` | 2 | 2 | Yes |

Per-table row counts for all 40 tables matched the production baseline in the restore validation (`NEON-TRIAL-RESULTS.md`). This recheck covered the key tables only. The full per-table list was not re-run.

## Synthetic benchmark database: `ft_bench_synthetic`

| Check | Result |
|---|---|
| Base tables | 40 |
| Indexes | 135 |
| Constraints | 456 |
| Triggers | 2 |
| Transactions, total | 10,000 |
| Transactions with `source = 'SYNTHETIC'` | 10,000 |
| Transactions with any other source | 0 |
| Users, total | 1 |
| Users with `@synthetic.invalid` email | 1 |

The synthetic database holds only labeled test data.

## Production

Production (`finance_tracker` on Cloud SQL) was read by the encrypted backup run (read-only) and the restore comparisons. No production writes were made in this session, and no production records changed. The earlier production checks showed the same `transactions` = 0 and `statement_import_rows` = 143 values.

## Conclusion

Integrity verified on the trial copy: schema matches, Flyway history is intact, and the restored data matches the baseline on the key tables. The synthetic data is isolated and labeled. No production records were modified.
