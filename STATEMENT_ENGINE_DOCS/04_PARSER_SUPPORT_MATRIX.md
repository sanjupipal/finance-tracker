# 04. Parser & Banking Profile Support Matrix

## File Format Matrix

| Format | Magic/Signature Detection | Adapter Class | Versioning | Notes |
|---|---|---|---|---|
| CSV / TSV | `.csv`/`.tsv` + delimiter voting | `CsvParserAdapter` | `csv-2.0.0` | UTF-8/16 BOM, `;`, `,`, `\t`, `\|`, preamble & summary rows |
| XLS / XLSX | OOXML ZIP `50 4B 03 04` / OLE2 `D0 CF 11 E0` | `ExcelStatementParser` | `excel-poi-1.0` | `ZipSecureFile` bomb protection, Excel formula & date evaluation |
| OFX / QFX | `OFXHEADER:` / `<OFX>` | `OfxQfxStatementParser` | `ofx-1.0` | `<FITID>` exact idempotency, SGML & XML tags |
| MT940 | `:20:` + `:60F:`/`:60M:`/`:61:` | `Mt940StatementParser` | `mt940-1.0` | Opening/closing balance tags & `:86:` multi-line narrations |
| CAMT.053 | `<BkToCstmrStmt>` / `camt.053` | `Camt053StatementParser` | `camt053-1.0` | XXE & DTD disabled; `<IBAN>`, `<Bal>`, `<Ntry>` extraction |
| PDF Digital | `%PDF` header | `PdfDigitalStatementParser` | `pdf-coord-2.0.0` | Coordinate `(x, y)` header bands, encrypted PDF password handling |
| PDF Scanned | `%PDF` + `< 15` alphanumeric chars/page | `PdfOcrFallbackParser` | `pdf-coord-2.0.0` | PDFBox `PDFRenderer` -> contrast stretch -> `tesseract` CLI |
| TXT / EML | `.txt` / `.eml` | `TextStatementParser` | `text-2.0.0` | `RuleEngine` line extraction |

## Initial Banking & Credit Card Profiles (`BankProfileRegistry`)

- **Indian Banks (15)**: HDFC Bank, ICICI Bank, State Bank of India, Axis Bank, Kotak Mahindra Bank, Punjab National Bank, Bank of Baroda, Canara Bank, Union Bank, IDFC FIRST Bank, IndusInd Bank, Yes Bank, Federal Bank, AU Small Finance Bank, Indian Bank.
- **Credit Card & International Profiles (7)**: American Express, Citibank, Chase, HSBC, Standard Chartered, Revolut, Wise, plus `CREDIT_CARD` detection heuristics (`total amount due`, `minimum amount due`, `available credit limit`, masked 4-digit card extraction).
