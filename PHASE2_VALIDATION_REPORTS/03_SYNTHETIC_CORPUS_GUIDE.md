# 03. Synthetic Statement Corpus Guide

All fixtures use synthetic data modeled on Indian & international statement conventions — **zero** private financial records.

- **Bank Fixtures** ([SyntheticStatementCorpus.java](file:///home/sanju/Desktop/Fnc-app/src/test/java/com/financetracker/ai/validation/SyntheticStatementCorpus.java)):
  - `HDFC_BANK_CSV`: UTF-8 BOM CSV with `15 Dec 2025 to 14 Jan 2026` yearless dates, Swiggy UPI debit, Acme salary credit, and ICICI Card Autopay transfer.
  - `ICICI_BANK_PDF`: 2-page coordinate PDF with continuation page missing table headers and `Closing Balance: 19,500.00 Page 2 of 2`.
  - `SBI_BANK_PDF`: Digital PDF with trailing minus `2,000.00-`, same-day omitted date row, and single signed/unsigned `Amount` + running balance.
  - `AXIS_BANK_CSV`: Single signed `Amount` CSV combining negative debit `-350.00` and unsigned positive credit `1500.00`.
  - `KOTAK_BANK_XLSX`: Multi-sheet `.xlsx` (`Transactions` + `Summary` sheets).
  - `PNB_BANK_MT940`: SWIFT `:20:/:25:/:60F:/:61:S103.../86:/:62F:` + `-` trailer.
  - `BOB_BANK_CSV`: Bank of Baroda CSV + Federal Bank header vs `"BOB'S BAKERY"` disambiguation test in `StructuredParsersTest`.
  - `INDIAN_BANK_CAMT053`: Namespaced `<ns2:Document>` ISO 20022 XML with `<DtTm>2026-08-18T10:15:00Z</DtTm>` and `<AddtlNtryInf>`.

- **Credit Card & OCR/OFX Fixtures** ([SyntheticCardCorpus.java](file:///home/sanju/Desktop/Fnc-app/src/test/java/com/financetracker/ai/validation/SyntheticCardCorpus.java)):
  - `HDFC_CC_PDF`: Digital PDF with masked `4321XXXXXXXX7712`, single-line multi-label summary (`Previous Balance: 10000.00   Total Amount Due: 5390.00   Minimum Amount Due: 500.00`), Autopay `CR`, EMI Principal `DR`, Finance Charge & Add-On Card `XXXX9901`.
  - `ICICI_CC_XLS`: Legacy `.xls` with `Type` = `D`/`C`, HPCL purchase, and `FUEL SURCHARGE WAIVER`.
  - `SBI_CC_OCR`: Image-only PDF routed to `OcrEngine` with simulated OCR noise (`l2/O8/2O26`, `l,25O.OO dr`, `cr`), verifying OCR repair & post-OCR card detection.
  - `AXIS_CC_OFX`: `.ofx` with timezone timestamps (`[-5:EST]`, `[+5:30:IST]`), `<CCACCTFROM>`, `<FITID>`, and `BBPS BILL PAYMENT`.
