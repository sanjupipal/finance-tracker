# 04. Financial Accuracy Benchmark (Before vs After Phase 2 Fixes)

Executed via [FinancialAccuracyBenchmarkTest.java](file:///home/sanju/Desktop/Fnc-app/src/test/java/com/financetracker/ai/validation/FinancialAccuracyBenchmarkTest.java) against the 12-fixture / 22-transaction ground-truth corpus:

| Metric | Baseline (Pre-Phase-2 Fixes) | Post-Fix Verified | Target (>=99.5%) | Status |
|---|---|---|---|---|
| Transaction Recall | `17 / 22` (`77.27%`) | `22 / 22` (`100.00%`) | >= 99.5% | **PASS** |
| Transaction Precision | `17 / 17` (`100.00%` on extracted; 5 missed) | `22 / 22` (`100.00%`, 0 false rows) | >= 99.5% | **PASS** |
| Date Accuracy | `13 / 22` (`59.09%`) | `22 / 22` (`100.00%`) | >= 99.5% | **PASS** |
| Amount Accuracy | `17 / 22` (`77.27%`) | `22 / 22` (`100.00%`) | >= 99.5% | **PASS** |
| Debit/Credit Direction Accuracy | `15 / 22` (`68.18%`) | `22 / 22` (`100.00%`) | >= 99.5% | **PASS** |
| Classification (`txType`) Accuracy | `15 / 22` (`68.18%`) | `22 / 22` (`100.00%`) | >= 99.5% | **PASS** |
| Reference Number Accuracy | `7 / 9` (`77.78%`) | `10 / 10` (`100.00%`) | >= 99.5% | **PASS** |
| Statement Balance Reconciliation | `6 / 12` (`50.00%`) | `12 / 12` (`100.00%`) | >= 99.5% | **PASS** |
| Bank & Card Kind Detection | Failed on `SBI_CC_OCR` & `AXIS_CC_OFX` | `12 / 12` (`100.00%`) | >= 99.5% | **PASS** |

*Note*: Metrics reflect performance strictly on the 12-statement synthetic ground-truth corpus above; scanned OCR accuracy reflects the deterministic OCR-noise simulation (`OcrEngine` stub), whereas real Tesseract accuracy on degraded mobile photos varies with image DPI and contrast (`PARTIAL` for real-world camera scans).
