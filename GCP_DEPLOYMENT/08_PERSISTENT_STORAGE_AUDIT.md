# 08 Persistent Storage Audit & Cloud Storage Integration Plan

**Date:** 2026-12-13  
**Audited By:** Storage Engineer

---

## 1. Current Storage Dependencies

### 1.1 Local Filesystem

| Component | Path | Type | Risk |
|---|---|---|---|
| SQLite DB | `/app/data/finance-tracker-ai.db` | Volume (Docker) | **P0** - Not Cloud Run compatible |
| Tesseract OCR temp | `/tmp/stmt-ocr-*.png` | Ephemeral | **P1** - Lost on container death |
| Multipart upload spill | `/tmp/` (default) | Ephemeral | **P1** - Lost on container death |
| PDF extraction text | SQLite `financial_source_documents` | In-DB | Works if DB moved to Cloud SQL |
| Encrypted bank PDFs | `mailbox_connections.encrypted_data` | In-DB (BLOB) | Works if DB moved to Cloud SQL |

### 1.2 No Storage Abstraction Found

**Search Results:**
- `FinancialDocumentStorage` interface: **Not found**
- `GcsClient`, `StorageClient`, `BlobStore`: **Not found**
- `GoogleCloudStorage`, `S3Client`: **Not found**

---

## 2. Required Storage Interface Design

### 2.1 Interface: `FinancialDocumentStorage`

```java
package com.financetracker.ai.storage;

public interface FinancialDocumentStorage {
    
    /**
     * Store a financial document (statement, PDF, OCR output)
     * @param category one of: BANK_STATEMENT, CREDIT_CARD_STATEMENT, GMAIL_ATTACHMENT, OCR_OUTPUT, EXPORT, BACKUP
     * @param originalFilename original filename for metadata
     * @param contentType MIME type
     * @param inputStream document content
     * @return stored object metadata (id, url, size, hash)
     */
    StoredDocument store(DocumentCategory category, String originalFilename, String contentType, InputStream inputStream);
    
    /**
     * Retrieve document as stream (for download/processing)
     */
    InputStream retrieve(String documentId);
    
    /**
     * Generate short-lived signed URL for frontend download
     */
    String generateSignedUrl(String documentId, Duration validity);
    
    /**
     * Delete document and all versions
     */
    void delete(String documentId);
    
    /**
     * List documents by category and date range
     */
    List<StoredDocument> list(DocumentCategory category, Instant from, Instant to);
}

enum DocumentCategory {
    BANK_STATEMENT,
    CREDIT_CARD_STATEMENT,
    GMAIL_ATTACHMENT,
    OCR_OUTPUT,
    EXPORT,
    BACKUP
}

record StoredDocument(
    String id,
    String originalFilename,
    String contentType,
    long sizeBytes,
    String sha256,
    Instant createdAt,
    String storageUrl
) {}
```

---

## 3. Implementation: Local + GCS

### 3.1 Local Implementation (Development)

```java
@Component
@Profile("sqlite")
public class LocalDocumentStorage implements FinancialDocumentStorage {
    
    private final Path baseDir = Paths.get("/app/data/documents");
    
    @Override
    public StoredDocument store(DocumentCategory category, String originalFilename, 
                                String contentType, InputStream inputStream) {
        String id = UUID.randomUUID().toString();
        Path categoryDir = baseDir.resolve(category.name().toLowerCase());
        Files.createDirectories(categoryDir);
        Path file = categoryDir.resolve(id + "_" + originalFilename);
        
        try (OutputStream out = Files.newOutputStream(file)) {
            inputStream.transferTo(out);
        }
        
        String hash = computeSha256(file);
        long size = Files.size(file);
        
        return new StoredDocument(id, originalFilename, contentType, size, hash, 
            Instant.now(), "file://" + file.toAbsolutePath());
    }
    
    @Override
    public InputStream retrieve(String documentId) {
        // Find file by ID prefix
        return Files.newInputStream(findFile(documentId));
    }
    
    @Override
    public String generateSignedUrl(String documentId, Duration validity) {
        // Local: return direct file path or serve via controller
        return "/api/v1/documents/" + documentId;
    }
    
    @Override
    public void delete(String documentId) {
        findFile(documentId).ifPresent(Files::deleteIfExists);
    }
}
```

### 3.2 GCS Implementation (Production)

```java
@Component
@Profile("postgresql")
public class GcpCloudStorageDocumentStorage implements FinancialDocumentStorage {
    
    private final Storage storage;
    private final String bucketName;
    private final String projectId;
    
    @Override
    public StoredDocument store(DocumentCategory category, String originalFilename,
                                String contentType, InputStream inputStream) {
        String id = UUID.randomUUID().toString();
        String objectName = category.name().toLowerCase() + "/" + id + "/" + originalFilename;
        
        BlobId blobId = BlobId.of(bucketName, objectName);
        BlobInfo blobInfo = BlobInfo.newBuilder(blobId)
            .setContentType(contentType)
            .setCustomTime(Instant.now())
            .build();
        
        Blob blob = storage.create(blobInfo, inputStream.readAllBytes());
        
        return new StoredDocument(
            id, originalFilename, contentType, blob.getSize(),
            blob.getMd5(), Instant.now(), "gs://" + bucketName + "/" + objectName
        );
    }
    
    @Override
    public InputStream retrieve(String documentId) {
        // Requires metadata to find object name
        // Could maintain mapping in DB or use prefix search
        throw new UnsupportedOperationException("Use signed URL");
    }
    
    @Override
    public String generateSignedUrl(String documentId, Duration validity) {
        // Generate V4 signed URL
        return storage.signUrl(blobId, validity.toMillis(), TimeUnit.MILLISECONDS, 
            Storage.SignUrlOption.withV4Signature());
    }
    
    @Override
    public void delete(String documentId) {
        // Prefix delete
        storage.delete(bucketName, categoryPrefix + "/" + documentId + "/");
    }
}
```

---

## 4. GCS Bucket Configuration

### 4.1 Bucket Setup

```bash
# Create bucket
gcloud storage buckets create gs://finance-documents-<PROJECT_ID> \
    --location=asia-south1 \
    --uniform-bucket-level-access \
    --public-access-prevention=enforced

# Set lifecycle policy (delete OCR temp after 24h)
gcloud storage buckets update gs://finance-documents-<PROJECT_ID> \
    --lifecycle-file=lifecycle.json
```

**lifecycle.json:**
```json
{
  "rule": [
    {
      "action": {"type": "Delete"},
      "condition": {"age": 1, "matchesPrefix": ["ocr-temp/"]}
    },
    {
      "action": {"type": "SetStorageClass", "storageClass": "COLDLINE"},
      "condition": {"age": 90, "matchesPrefix": ["backup/"]}
    }
  ]
}
```

### 4.2 Security

| Setting | Value | Reason |
|---|---|---|
| Uniform bucket-level access | Enabled | IAM only, no ACLs |
| Public access prevention | Enforced | No public objects |
| Versioning | Enabled (for exports/backups) | Point-in-time recovery |
| CORS | Configured for Firebase domain | Frontend downloads |
| Default encryption | Google-managed key | Or customer-managed (CMEK) |

---

## 5. Integration Points

| Service | Current | With GCS |
|---|---|---|
| `StatementImportService` | Writes to SQLite + temp files | Writes to `bank-statement/` + temp to `ocr-temp/` |
| `GmailAttachmentIngestionService` | In-memory byte[] → SQLite | Streams to `gmail-attachment/` |
| `BackupAndDiagnosticsService` | JSON in HTTP response | Streams to `backup/` with signed URL |
| `ExportService` | JSON in HTTP response | Streams to `export/` with signed URL |
| `TesseractOcrEngine` | `/tmp/stmt-ocr-*.png` | Write to `ocr-temp/`, cleanup after |

---

## 6. Migration Steps

1. **Create interface** `FinancialDocumentStorage`
2. **Implement `LocalDocumentStorage`** (profile `sqlite`)
3. **Implement `GcpCloudStorageDocumentStorage`** (profile `postgresql`)
4. **Add `spring-cloud-gcp-starter-storage`** dependency
5. **Update services** to inject `FinancialDocumentStorage`
6. **Add bucket config** to `application-postgresql.yml`
7. **Create Cloud Storage bucket** with lifecycle policy
8. **Test locally** with GCS emulator or dev bucket

---

## 7. Open Questions

1. **File metadata table:** Store `StoredDocument` fields in new `financial_documents` table?
2. **Chunked upload:** For large PDFs (>50MB), use resumable uploads?
3. **Encryption:** Use CMEK with Cloud KMS for document bucket?
4. **Cost:** Estimate storage costs (statements ~5-20MB each, ~1000/year = 5-20GB)