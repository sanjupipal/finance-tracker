# 10. Remaining Defects, Gaps & Limitations

1. **Real Headless Browser Verification (`NOT TESTED`)**: Automated `jsdom` DOM workflow tests and live `:3000` Nginx API tests passed cleanly, but visual CSS responsiveness and drag-drop UX inside an actual Chromium/Firefox browser engine remain untested due to absence of host browser binaries.
2. **Untested Bank Profile Layouts (`PARTIAL`)**: Full synthetic end-to-end statements were validated for **12 institutions/layouts** (HDFC, ICICI, SBI, Axis, Kotak, PNB, Bob/Federal, Indian Bank + HDFC/ICICI/SBI/Axis Credit Cards). The remaining profiles in `BankProfileRegistry` (`Canara`, `Union Bank`, `IDFC FIRST`, `IndusInd`, `Yes`, `AU`, `Citi`, `Chase`, `HSBC`, `SCB`, `Revolut`, `Wise`, `Amex`) rely on generic tabular/PDF/OFX/MT940/CAMT rules and lack individual synthetic corpus fixtures.
3. **Real-World OCR Calibration (`PARTIAL`)**: End-to-end scanned image PDF routing and subprocess timeout/stderr deadlock fixes are verified, and container `tesseract 4.1.1` is installed, but accuracy on noisy smartphone camera photographs vs synthetic crisp scans has not been empirically benchmarked.
4. **Credit Card vs Manual Payment Dedup (`PARTIAL`)**: `CreditCardService.recordPayment` creates a `MANUAL` `TRANSFER` without a UTR/reference ID; while statement imports match existing bank-statement bill payments cleanly via ref ID/bank key, importing a manual record AND an unreferenced bank row (`Merchant="Credit Card Payment"`) still relies on `±48h` review if merchant names diverge.
5. **Pre-existing Technical Debt (`LOW`)**:
   - `DashboardServiceTest.java` emits 1 compile warning for Spring Boot deprecated `@MockBean`.
   - `FinanceEngine` sums transaction amounts without live multi-currency FX conversion (reconciliation safely warns on mixed currencies).
   - `StatementWizard` mobile card view allows row include/exclude toggling, whereas inline merchant/date/category editing inputs render on desktop table mode.
