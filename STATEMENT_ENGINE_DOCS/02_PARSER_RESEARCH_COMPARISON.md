# 02. Research Comparison of Open-Source & JVM Parsers

## Evaluated Projects & Libraries

| Candidate | Mechanism | Decision & Rationale |
|---|---|---|
| `sebastienrousseau/bankstatementparser` | CAMT.053 & PAIN.001 XML schemas, IBAN/currency extraction | Adopted CAMT.053 DOM + StAX-safe parsing patterns directly in native Java (`Camt053StatementParser`) with XXE protection enabled. |
| `iambalaji-k/bankstatementparser` | Indian HDFC/SBI bank heuristics, date normalization, multi-line narrations | Adopted multi-format Indian `DD/MM/YYYY` + `DD-MMM-YYYY` heuristics and INR comma parsing (`FinancialDateParser`, `FinancialAmountParser`). |
| `chiranjeevic13/Bank_Statements_Extraction_System` | Table-region coordinate extraction + PDF-to-image OCR fallback | Adopted dual digital coordinate extraction + scanned-page rasterization fallback in pure JVM (`PdfCoordinateExtractor` + `PdfOcrFallbackParser`). |
| `lukasz-karolewski/pdf-statement-parser` | Bank profile registry decoupling header/footer patterns from core extractor | Adopted plugin/profile architecture (`BankProfile`, `BankProfileRegistry`) covering 15 Indian banks + 7 international/card issuers. |
| `SaiMouli3/BankStatement_Extraction` | Opening + Credit - Debit = Closing reconciliation & transaction classification | Adopted deterministic `BigDecimal` reconciliation gate (`StatementReconciliationService`). |
| `tabula-java` | PDF table area extraction | **Rejected** — depends on PDFBox `2.0.x`, causing binary classpath conflict with project Apache PDFBox `3.0.3`. Replaced with native PDFBox `3.0.3` `PDFTextStripper` `(x, y, width, height)` band clustering (`PdfColumnMapper`). |
| Apache POI `5.3.0` | `.xls` (HSSF) & `.xlsx` (XSSF) OOXML reading | **Adopted** (`org.apache.poi:poi-ooxml:5.3.0`) with `ZipSecureFile` zip-bomb ratio and entry size limits (`FileValidationService`). |
| Tesseract OCR CLI (`4.1.1`) | Image-only PDF raster OCR | **Adopted** inside Docker runtime image (`tesseract-ocr`, `tesseract-ocr-eng`) behind pluggable `OcrEngine` interface (`TesseractOcrEngine`). Zero Python microservices introduced. |
