# 14. File Inventory & Engineering Reference Index

## Newly Created Backend Code (`src/main/java/com/financetracker/ai/`)
- **Models**: `ingestion/model/{StatementFormat, StatementKind, CanonicalStatementRow, StatementMetadata, ParsedStatementDocument}.java`
- **Security**: `ingestion/security/FileValidationService.java`
- **Bank Profiles**: `ingestion/profile/{BankProfile, BankProfileRegistry}.java`
- **Normalizers**: `ingestion/normalize/{FinancialDateParser, FinancialAmountParser, TransactionSemanticsClassifier}.java`
- **Parsers**: `ingestion/parser/{ParserContext, StatementParser, TabularStatementMapper, CsvParserAdapter, ExcelStatementParser, OfxQfxStatementParser, Mt940StatementParser, Camt053StatementParser, PdfCoordinateExtractor, PdfColumnMapper, PdfDigitalStatementParser, OcrEngine, TesseractOcrEngine, PdfOcrFallbackParser, AiStatementAssistService, TextStatementParser, StatementParserRegistry}.java`
- **Dedup & Validation**: `ingestion/dedup/StatementDedupService.java`, `ingestion/validation/{ValidationReport, StatementReconciliationService}.java`
- **Staging & API**: `domain/entity/{StatementImport, StatementImportRow}.java`, `repository/jpa/{StatementImportRepository, StatementImportRowRepository}.java`, `ingestion/service/{StatementDtos, StatementMapper, StatementCommitService, StatementImportService, StatementImportController}.java`
- **DB Migration**: `src/main/resources/db/migration/V18__statement_ingestion_engine.sql`

## Modified Backend Code
- `build.gradle.kts`, `Dockerfile`, `src/main/resources/application.yml`
- `domain/entity/{Account, Transaction, ImportBatch}.java`
- `ingestion/{PdfStatementParser, CsvStatementParser}.java`
- `service/{ImportService, TransactionIngestionWriter, AutoReferenceService, EntityCleanupService}.java`
- `controller/api/ApiController.java`

## Frontend & Infra
- `frontend/nginx.conf`
- `frontend/src/services/api/statements.ts`
- `frontend/src/features/transactions/{StatementWizard, StatementWizardParts, SourcesPanel}.tsx`
- `frontend/tests/api.test.ts`

## New & Updated Test Suites
- `src/test/java/com/financetracker/ai/ingestion/{DateAmountNormalizationTest, StructuredParsersTest, PdfCoordinateAndOcrParserTest, StatementAccuracyAndPerfTest}.java`
- `src/test/java/com/financetracker/ai/e2e/ReconciliationAndWorkflowE2eTest.java`

> Index overview of all 14 deliverables in [STATEMENT_ENGINE_DOCS/README.md](file:///home/sanju/Desktop/Fnc-app/STATEMENT_ENGINE_DOCS/README.md).
