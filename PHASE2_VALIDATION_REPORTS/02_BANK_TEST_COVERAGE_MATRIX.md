# 02. Bank-by-Bank & Card Coverage Matrix

Grounded exclusively in synthetic fixtures executed by `FinancialAccuracyBenchmarkTest` and `StructuredParsersTest`:

| Institution / Profile | Category | Tested Formats | Recall | Date & Amt | Direction & Type | Recon | Status |
|---|---|---|---|---|---|---|---|
| HDFC Bank | `BANK` | CSV (Dec->Jan yearless, BOM, preamble) | 3/3 (100%) | 3/3 (100%) | 3/3 (100%) | PASSED | **PASS** |
| ICICI Bank | `BANK` | Multi-page Digital PDF (`Page X of Y` footer) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | PASSED | **PASS** |
| State Bank of India | `BANK` | Digital PDF (same-day omitted dates, `2,000.00-`, single Amount w/ balance delta) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | PASSED | **PASS** |
| Axis Bank | `BANK` | CSV (single signed Amount col w/ unsigned credit) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | PASSED | **PASS** |
| Kotak Mahindra Bank | `BANK` | XLSX multi-sheet workbook | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) | PASSED | **PASS** |
| Punjab National Bank | `BANK` | SWIFT MT940 (`S103` code, `:86:`, `-` trailer) | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) | PASSED | **PASS** |
| Bank of Baroda | `BANK` | CSV + merchant disambiguation vs Federal Bank | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) | PASSED | **PASS** |
| Indian Bank | `BANK` | Namespaced ISO 20022 CAMT.053 (`<DtTm>` UTC, `<AddtlNtryInf>`) | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) | PASSED | **PASS** |
| HDFC Credit Card | `CREDIT_CARD` | Digital PDF (Prev Bal, Autopay CR, EMI Principal DR, Finance Charge + Add-on XX9901) | 3/3 (100%) | 3/3 (100%) | 3/3 (100%) | PASSED | **PASS** |
| ICICI Credit Card | `CREDIT_CARD` | XLS (Fuel purchase `D`, Fuel Surcharge Waiver `C`) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | PASSED | **PASS** |
| SBI Credit Card | `CREDIT_CARD` | Scanned Image PDF (simulated OCR `l2/O8/2O26`, lowercase `dr`/`cr`, Cashback) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | NEEDS_REVIEW (bal matched) | **PASS** (OCR review policy) |
| Axis Credit Card | `CREDIT_CARD` | OFX (`20260810120000.000[-5:EST]`, `<CCACCTFROM>`, BBPS Payment) | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | PASSED | **PASS** |
| Federal Bank | `BANK` | CSV with `"BOB'S BAKERY"` merchant string | 1/1 | 1/1 | 1/1 | N/A | **PASS** (profile detection) |
| Canara, Union, IDFC FIRST, IndusInd, Yes, AU, Citi, Chase, HSBC, SCB, Revolut, Wise, Amex | Profile-only | Keyword/profile rules present in `BankProfileRegistry` | — | — | — | — | **PARTIAL / NOT TESTED** individually with full synthetic layouts (Amex/Citi/Chase/HSBC covered via generic format tests only) |
