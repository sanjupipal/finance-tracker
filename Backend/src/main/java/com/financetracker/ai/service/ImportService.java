package com.financetracker.ai.service;

import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.RawMessage;
import com.financetracker.ai.dto.AndroidSmsItem;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.ImportBatchView;
import com.financetracker.ai.ingestion.CsvStatementParser;
import com.financetracker.ai.ingestion.ParsedTransactionCandidate;
import com.financetracker.ai.ingestion.PdfStatementParser;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementImportService;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.ImportBatchRepository;
import com.financetracker.ai.repository.jpa.RawMessageRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Slf4j
@Service
public class ImportService {

    private final JdbcTemplate jdbc;
    private final ImportBatchRepository batches;
    private final RawMessageRepository rawRepo;
    private final TransactionIngestionWriter writer;
    private final RawMessageProcessor rawProcessor;
    private final CsvStatementParser csvParser;
    private final PdfStatementParser pdfParser;
    private final FinancialSourceDocumentRepository docRepo;
    private final DocumentIndexingService indexingService;
    private StatementImportService statementService;

    @Autowired
    public ImportService(
            JdbcTemplate jdbc, ImportBatchRepository batches, RawMessageRepository rawRepo,
            TransactionIngestionWriter writer, RawMessageProcessor rawProcessor,
            CsvStatementParser csvParser, PdfStatementParser pdfParser,
            FinancialSourceDocumentRepository docRepo, DocumentIndexingService indexingService) {
        this.jdbc = jdbc;
        this.batches = batches;
        this.rawRepo = rawRepo;
        this.writer = writer;
        this.rawProcessor = rawProcessor;
        this.csvParser = csvParser;
        this.pdfParser = pdfParser;
        this.docRepo = docRepo;
        this.indexingService = indexingService;
    }

    @Autowired(required = false)
    public void setStatementService(StatementImportService statementService) {
        this.statementService = statementService;
    }

    public record BatchResult(String batchId, int total, int confirmed, int review,
        int ignored, int duplicates, int failed, int accountsCreated, int rulesCreated) {}

    public record SyncStats(
        int totalRawMessages, int processedMessages, int pendingMessages,
        int confirmedTransactions, int reviewTransactions, String lastSyncTime) {}

    public BatchResult importMessages(String source, List<String> messages) {
        return importMessages(source, messages, null, null);
    }

    public BatchResult importMessages(
            String source, List<String> messages, String sourceDocumentId, LocalDateTime fallbackDate) {
        String batchId = startBatch(source, messages.size());
        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0, accs = 0;
        var aiBudget = new RawMessageProcessor.AiBudget();

        for (String text : messages) {
            var res = rawProcessor.processOneRaw(source, text, sourceDocumentId, fallbackDate, aiBudget, null);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) accs++;
        }
        finishBatch(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
        return new BatchResult(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
    }

    public BatchResult importAndroidMessages(String source, List<AndroidSmsItem> messages) {
        String resolvedSource = (source != null && !source.isBlank()) ? source : "ANDROID_SMS";
        String batchId = startBatch(resolvedSource, messages.size());
        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0, accs = 0;
        var aiBudget = new RawMessageProcessor.AiBudget();

        for (AndroidSmsItem item : messages) {
            LocalDateTime itemTs = parseTimestamp(item.timestamp());
            var res = rawProcessor.processOneRaw(resolvedSource, item.body(), null, itemTs, aiBudget, null);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) accs++;
        }
        finishBatch(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
        return new BatchResult(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
    }

    public BatchResult importUploadedFile(MultipartFile file, String password) throws Exception {
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "upload";
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".txt") || lower.endsWith(".eml")) {
            byte[] bytes = file.getBytes();
            for (int i = 0; i < Math.min(bytes.length, 2048); i++) {
                if (bytes[i] == 0) {
                    throw new IllegalArgumentException("Binary payload rejected for text statement upload.");
                }
            }
            String content = new String(bytes, StandardCharsets.UTF_8);
            FinancialSourceDocument doc = persistSourceDoc("FILE_UPLOAD", fileName, "TEXT_IMPORT", content);
            return importMessages("FILE_UPLOAD:" + fileName, splitMessages(content), doc.getId(), LocalDateTime.now());
        }
        if (statementService != null) {
            var detail = statementService.uploadAndStage(file, password, null, null, null, true, false);
            var confirm = statementService.confirm(detail.statement().id(),
                    new ConfirmStatementRequest(detail.statement().targetAccountId(),
                            detail.statement().targetPersonId(), true, false, true));
            return new BatchResult(confirm.batchId(), confirm.totalRows(), confirm.importedConfirmed(),
                    confirm.importedReview(), confirm.skippedExcluded(), confirm.skippedDuplicates(),
                    confirm.failedRows(), detail.statement().targetAccountId() == null && confirm.accountId() != null ? 1 : 0, 0);
        }
        byte[] bytes = file.getBytes();
        if (lower.endsWith(".pdf")) {
            var parsed = pdfParser.parse(bytes, password, fileName);
            FinancialSourceDocument doc = persistSourceDoc("PDF_UPLOAD", fileName, "PDF_STATEMENT", parsed.extractedText());
            return importStructuredCandidates("PDF_IMPORT:" + fileName, parsed.transactions(), doc.getId());
        }
        if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
            String content = new String(bytes, StandardCharsets.UTF_8);
            List<ParsedTransactionCandidate> rows = csvParser.parse(content, fileName);
            FinancialSourceDocument doc = persistSourceDoc("CSV_UPLOAD", fileName, "CSV_STATEMENT", content);
            return importStructuredCandidates("CSV_IMPORT:" + fileName, rows, doc.getId());
        }
        throw new IllegalArgumentException("Unsupported file type. Upload PDF, CSV, XLS, XLSX, OFX, QFX, MT940, CAMT.053, or TXT.");
    }

    public BatchResult importStructuredCandidates(
            String source, List<ParsedTransactionCandidate> candidates, String sourceDocumentId) {
        String batchId = startBatch(source, candidates.size());
        int confirmed = 0, review = 0, duplicates = 0, failed = 0, accs = 0;
        int idx = 0;
        for (ParsedTransactionCandidate c : candidates) {
            String rowKey = TransactionIngestionWriter.sha256(
                    source + "|" + idx++ + "|" + c.txDate() + "|" + c.amount() + "|" + c.merchant());
            var res = writer.persistCandidate(source, c, null, sourceDocumentId, rowKey, LocalDateTime.now(), false);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) accs++;
        }
        finishBatch(batchId, candidates.size(), confirmed, review, 0, duplicates, failed, accs, 0);
        return new BatchResult(batchId, candidates.size(), confirmed, review, 0, duplicates, failed, accs, 0);
    }

    public BatchResult importFromFile(String fileName, String content) {
        String lower = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        if (lower.endsWith(".csv")) {
            List<ParsedTransactionCandidate> rows = csvParser.parse(content, fileName);
            if (!rows.isEmpty()) {
                FinancialSourceDocument doc = persistSourceDoc("CSV_SYNC", fileName, "CSV_STATEMENT", content);
                return importStructuredCandidates("CSV_IMPORT:" + fileName, rows, doc.getId());
            }
        }
        return importMessages("FILE_UPLOAD:" + (fileName != null ? fileName : "unknown"), splitMessages(content));
    }

    /** Re-evaluates REVIEW/FAILED/unlinked raw_messages without hitting self-dedup. */
    public BatchResult resyncRawMessages() {
        List<RawMessage> pending = rawRepo.findAll().stream()
                .filter(rm -> rm.getTransactionId() == null || "FAILED".equals(rm.getProcessingStatus()))
                .toList();
        String batchId = startBatch("RESYNC", pending.size());
        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0, accs = 0;
        var aiBudget = new RawMessageProcessor.AiBudget();

        for (RawMessage rm : pending) {
            String origin = rm.getSource() != null && !rm.getSource().isBlank() ? rm.getSource() : "RESYNC";
            var res = rawProcessor.processOneRaw(origin, rm.getMessageText(),
                    null, LocalDateTime.now(), aiBudget, rm);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) accs++;
        }
        finishBatch(batchId, pending.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
        return new BatchResult(batchId, pending.size(), confirmed, review, ignored, duplicates, failed, accs, 0);
    }

    private FinancialSourceDocument persistSourceDoc(
            String provider, String fileName, String docType, String rawText) {
        String cleanText = DocumentIndexingService.sanitizeUntrustedText(rawText);
        String contentHash = TransactionIngestionWriter.sha256(cleanText);
        String msgKey = fileName + ":" + contentHash.substring(0, 12);
        var existing = docRepo.findBySourceProviderAndProviderMessageId(provider, msgKey);
        if (existing.isPresent()) {
            return existing.get();
        }
        String docId = UUID.randomUUID().toString();
        String meta = "{\"fileName\":\"statement\"}";
        try {
            meta = new com.fasterxml.jackson.databind.ObjectMapper()
                    .writeValueAsString(java.util.Map.of("fileName", fileName));
        } catch (Exception ignored) { /* fallback safe metadata */ }
        FinancialSourceDocument doc = new FinancialSourceDocument(
                docId, provider, msgKey, docType, null, "PROCESSED", meta, null);
        doc.setContentHash(contentHash);
        doc.setExtractedText(cleanText);
        doc.setDocDate(LocalDateTime.now());
        docRepo.save(doc);
        indexingService.indexDocument(docId, cleanText, doc.getDocDate(), null, doc.getExtractionMetadata());
        return doc;
    }

    public SyncStats getSyncStats() {
        Integer totalRaw = jdbc.queryForObject("SELECT COUNT(*) FROM raw_messages", Integer.class);
        Integer processed = jdbc.queryForObject("SELECT COUNT(*) FROM raw_messages WHERE transaction_id IS NOT NULL", Integer.class);
        Integer pending = jdbc.queryForObject("SELECT COUNT(*) FROM raw_messages WHERE transaction_id IS NULL", Integer.class);
        Integer confirmedTx = jdbc.queryForObject("SELECT COUNT(*) FROM transactions WHERE status = 'CONFIRMED'", Integer.class);
        Integer reviewTx = jdbc.queryForObject("SELECT COUNT(*) FROM transactions WHERE status = 'NEEDS_REVIEW'", Integer.class);
        String lastSync = jdbc.queryForObject("SELECT completed_at FROM import_batches WHERE status = 'COMPLETED' ORDER BY completed_at DESC LIMIT 1", String.class);
        return new SyncStats(totalRaw != null ? totalRaw : 0, processed != null ? processed : 0,
                pending != null ? pending : 0, confirmedTx != null ? confirmedTx : 0,
                reviewTx != null ? reviewTx : 0, lastSync != null ? lastSync : "Never");
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public List<ImportBatchView> recentBatches(int limit) {
        return batches.findAll(PageRequest.of(0, Math.max(1, limit),
                Sort.by(Sort.Direction.DESC, "startedAt"))).map(DtoMapper::toView).toList();
    }

    public static List<String> splitMessages(String pasted) {
        List<String> out = new ArrayList<>();
        if (pasted == null) return out;
        for (String line : pasted.split("\\r?\\n")) if (!line.isBlank()) out.add(line.trim());
        return out;
    }

    private String startBatch(String source, int total) {
        String batchId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO import_batches (id, source, total_messages, status, accounts_created, rules_created) VALUES (?,?,?,?,?,?)",
                batchId, source, total, "RUNNING", 0, 0);
        return batchId;
    }

    private void finishBatch(String batchId, int total, int confirmed, int review,
            int ignored, int duplicates, int failed, int accs, int rulesCreated) {
        log.info("Batch {} summary: total={} confirmed={} review={} ignored={} dup={} failed={}",
                batchId, total, confirmed, review, ignored, duplicates, failed);
        jdbc.update("""
            UPDATE import_batches SET processed_messages=?, successful_messages=?, review_messages=?,
            ignored_messages=?, duplicate_messages=?, failed_messages=?, accounts_created=?,
            rules_created=?, status='COMPLETED', completed_at=CURRENT_TIMESTAMP WHERE id=?""",
            total, confirmed, review, ignored, duplicates, failed, accs, rulesCreated, batchId);
    }

    private static LocalDateTime parseTimestamp(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            if (raw.matches("\\d{10,13}")) {
                long val = Long.parseLong(raw);
                return LocalDateTime.ofInstant(Instant.ofEpochMilli(raw.length() == 10 ? val * 1000L : val), ZoneId.systemDefault());
            }
            return LocalDateTime.parse(raw.replace("Z", "").replace(" ", "T").substring(0, Math.min(19, raw.length())));
        } catch (Exception e) { return null; }
    }
}
