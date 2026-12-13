# 03. Final Statement Ingestion Architecture Diagram

```mermaid
flowchart TD
    Upload["React 7-Step Wizard<br/>Drag-Drop / Multi-File / Hints"] --> Api["StatementImportController<br/>POST /api/v1/statements/upload"]
    Api --> Sec["FileValidationService<br/>Size Limit · Path Sanitize · Magic Bytes · ZIP-Bomb Guard"]
    Sec --> Reg["StatementParserRegistry"]
    Reg -->|CSV / TSV| Csv["CsvParserAdapter<br/>BOM · Delimiter Vote"]
    Reg -->|XLS / XLSX| Xls["ExcelStatementParser<br/>Apache POI 5.3.0"]
    Reg -->|OFX / QFX| Ofx["OfxQfxStatementParser<br/>FITID + TRNAMT"]
    Reg -->|MT940 / STA| Mt["Mt940StatementParser<br/>SWIFT :60F:/:61:/:86:/:62F:"]
    Reg -->|CAMT.053 XML| Camt["Camt053StatementParser<br/>XXE-Hardened DOM"]
    Reg -->|PDF| Pdf["PdfDigitalStatementParser<br/>PDFCoordinateExtractor + PdfColumnMapper"]
    Reg -->|TXT / EML| Txt["TextStatementParser<br/>RuleEngine"]
    Pdf -->|Scanned low-text page| Ocr["PdfOcrFallbackParser<br/>PDFRenderer + TesseractOcrEngine"]
    Pdf -->|Unresolved w/ opt-in consent| Ai["AiStatementAssistService<br/>AssistantLlm strictly validated"]
    Csv --> Tab["TabularStatementMapper"]
    Xls --> Tab
    Tab & Ofx & Mt & Camt & Pdf & Txt --> Prof["BankProfileRegistry + Normalizers<br/>FinancialDateParser · FinancialAmountParser · TransactionSemanticsClassifier"]
    Prof --> Dedup["StatementDedupService<br/>Level 1 Ref/FITID/UTR · Cross-file Fingerprint · +/-48h Probable/Reversal"]
    Dedup --> Recon["StatementReconciliationService<br/>BigDecimal Bank & Card Balance Checks"]
    Recon --> Stage["SQLite Staging<br/>statement_imports + statement_import_rows (PREVIEW_READY)"]
    Stage -->|PATCH metadata/rows + Confirm| Commit["StatementCommitService (@Transactional)<br/>transactions · import_batches · credit_cards · accounts · FTS5 document_chunks"]
```
