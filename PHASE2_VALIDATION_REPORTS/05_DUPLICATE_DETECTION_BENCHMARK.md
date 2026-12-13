# 05. Adversarial Duplicate & Concurrency Benchmark

Executed via [AdversarialDuplicateAndConcurrencyTest.java](file:///home/sanju/Desktop/Fnc-app/src/test/java/com/financetracker/ai/validation/AdversarialDuplicateAndConcurrencyTest.java) and [ReconciliationAndWorkflowE2eTest.java](file:///home/sanju/Desktop/Fnc-app/src/test/java/com/financetracker/ai/e2e/ReconciliationAndWorkflowE2eTest.java):

| Scenario | Before Fix | After Fix | Status |
|---|---|---|---|
| Same file / renamed copy re-upload (`hdfc_m1.csv` -> `hdfc_overlap_renamed.csv`) | `EXACT_DUPLICATE` matched only if account already existed; failed recon (`FAILED`) | `EXACT_DUPLICATE` matched `4/4`, skipped `4/4`, new row (`AIRTEL POSTPAID`) imported cleanly (`1/1`), recon `PASSED` | **PASS** |
| Overlapping statement reconciliation gate | Excluded duplicate rows zeroed statement totals -> false `FAILED` | Statement totals retain valid `EXACT_DUPLICATE` rows for opening/closing balance match -> `PASSED` | **PASS** |
| Multiple legitimate identical txns same day (`UPI/SWIGGY 250.00` x2) | `4/4` staged, `4/4` committed (verified intra-statement `#0`, `#1` occurrence counter) | **PASS** | **PASS** |
| Cross-source SMS (`"HDFC"`) -> Statement (`"HDFC Bank"`) dedup | **FAILED**: different institution strings created 2 accounts & missed UTR `77665544` dedup | Unified via `BankProfileRegistry.canonicalBankKey`; matched `EXACT_DUPLICATE` cleanly | **PASS** |
| Same-period Refund netting (`AMAZON PURCHASE 1000` + `AMAZON REFUND 1000`) | **FAILED**: `StatementCommitService` never set `linkedTransactionId` (`samePeriodRefunds = 0.00`) | Linked automatically; `FinanceEngine`: `grossExpense = 1500.00`, `samePeriodRefunds = 1000.00`, `expense = 500.00` | **PASS** |
| Concurrent double `confirm()` race (`ExecutorService` + `CountDownLatch`) | Potential SQLite `SQLITE_BUSY` lock upgrade / duplicate batch risk | Per-ID non-transactional lock (`commitLocks`) serialized threads cleanly: `1` succeeded (`OK:1`), `1` rejected (`ERR:IllegalStateException`), 0 duplicate writes | **PASS** |
