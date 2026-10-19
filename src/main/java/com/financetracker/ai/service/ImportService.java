package com.financetracker.ai.service;

import com.financetracker.ai.ai.classifier.AiClassifier;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.dto.Views.ImportBatchView;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.TransactionRepository;
import com.financetracker.ai.repository.jpa.ImportBatchRepository;
import com.financetracker.ai.rules.RuleEngine;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class ImportService {
    private final JdbcTemplate jdbc;
    private final RuleEngine rules;
    private final ReferenceRepository refs;
    private final TransactionRepository txRepo;
    private final AiClassifier aiClassifier;
    private final ImportBatchRepository batches;
    private final AutoReferenceService autoRefs;

    public ImportService(JdbcTemplate jdbc, RuleEngine rules, ReferenceRepository refs,
            TransactionRepository txRepo, AiClassifier aiClassifier, ImportBatchRepository batches,
            AutoReferenceService autoRefs) {
        this.jdbc = jdbc; this.rules = rules; this.refs = refs;
        this.txRepo = txRepo; this.aiClassifier = aiClassifier; this.batches = batches;
        this.autoRefs = autoRefs;
    }

    public record BatchResult(String batchId, int total, int confirmed, int review,
        int ignored, int duplicates, int failed, int accountsCreated, int rulesCreated) {}

    public record SyncStats(
        int totalRawMessages,
        int processedMessages,
        int pendingMessages,
        int confirmedTransactions,
        int reviewTransactions,
        String lastSyncTime
    ) {}

    public BatchResult importMessages(String source, List<String> messages) {
        String batchId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO import_batches (id, source, total_messages, status, accounts_created, rules_created) VALUES (?,?,?,?,?,?)",
            batchId, source, messages.size(), "RUNNING", 0, 0);
        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0;
        int totalAccountsCreated = 0, totalRulesCreated = 0;

        for (String text : messages) {
            ProcessResult res = processOne(source, text);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) totalAccountsCreated++;
            if (res.ruleCreated()) totalRulesCreated++;
        }
        jdbc.update("""
            UPDATE import_batches SET processed_messages=?, successful_messages=?, review_messages=?,
            ignored_messages=?, duplicate_messages=?, failed_messages=?, accounts_created=?, rules_created=?, status='COMPLETED',
            completed_at=CURRENT_TIMESTAMP WHERE id=?""",
            messages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated, batchId);
        return new BatchResult(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated);
    }

    /**
     * Re-processes all raw messages against current rules.
     * Use case: After adding new merchant rules, re-sync to find matching transactions.
     */
    public BatchResult resyncRawMessages() {
        String batchId = UUID.randomUUID().toString();

        // Get all raw messages that haven't been processed or need review
        List<Map<String, Object>> rawMessages = jdbc.queryForList(
            "SELECT id, message_text, source FROM raw_messages WHERE processing_status IN ('REVIEW', 'FAILED') OR transaction_id IS NULL"
        );

        jdbc.update("INSERT INTO import_batches (id, source, total_messages, status, accounts_created, rules_created) VALUES (?,?,?,?,?,?)",
            batchId, "RESYNC", rawMessages.size(), "RUNNING", 0, 0);

        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0;
        int totalAccountsCreated = 0, totalRulesCreated = 0;

        for (Map<String, Object> msg : rawMessages) {
            String rawId = (String) msg.get("id");
            String text = (String) msg.get("message_text");
            String source = (String) msg.get("source");

            // Skip if already confirmed with high confidence
            Integer existingTx = jdbc.queryForObject(
                "SELECT COUNT(*) FROM transactions WHERE raw_message_id = ? AND status = 'CONFIRMED'",
                Integer.class, rawId
            );
            if (existingTx != null && existingTx > 0) {
                confirmed++;
                continue;
            }

            ProcessResult res = processOne("RESYNC:" + source, text);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) totalAccountsCreated++;
            if (res.ruleCreated()) totalRulesCreated++;
        }

        jdbc.update("""
            UPDATE import_batches SET processed_messages=?, successful_messages=?, review_messages=?,
            ignored_messages=?, duplicate_messages=?, failed_messages=?, accounts_created=?, rules_created=?, status='COMPLETED',
            completed_at=CURRENT_TIMESTAMP WHERE id=?""",
            rawMessages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated, batchId);

        log.info("Resync complete: batchId={}, confirmed={}, review={}, failed={}",
            batchId, confirmed, review, failed);

        return new BatchResult(batchId, rawMessages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated);
    }

    /**
     * Gets comprehensive sync statistics for the dashboard.
     */
    public SyncStats getSyncStats() {
        // Total raw messages received
        Integer totalRaw = jdbc.queryForObject("SELECT COUNT(*) FROM raw_messages", Integer.class);

        // Messages that resulted in transactions
        Integer processed = jdbc.queryForObject(
            "SELECT COUNT(*) FROM raw_messages WHERE transaction_id IS NOT NULL", Integer.class);

        // Messages still pending processing
        Integer pending = jdbc.queryForObject(
            "SELECT COUNT(*) FROM raw_messages WHERE transaction_id IS NULL", Integer.class);

        // Confirmed transactions (high confidence)
        Integer confirmedTx = jdbc.queryForObject(
            "SELECT COUNT(*) FROM transactions WHERE status = 'CONFIRMED'", Integer.class);

        // Transactions needing review
        Integer reviewTx = jdbc.queryForObject(
            "SELECT COUNT(*) FROM transactions WHERE status = 'NEEDS_REVIEW'", Integer.class);

        // Last sync time
        String lastSync = jdbc.queryForObject(
            "SELECT completed_at FROM import_batches WHERE status = 'COMPLETED' ORDER BY completed_at DESC LIMIT 1",
            String.class);

        return new SyncStats(
            totalRaw != null ? totalRaw : 0,
            processed != null ? processed : 0,
            pending != null ? pending : 0,
            confirmedTx != null ? confirmedTx : 0,
            reviewTx != null ? reviewTx : 0,
            lastSync != null ? lastSync : "Never"
        );
    }

    /**
     * Imports messages from a file (e.g., iCloud export).
     * Automatically detects format and processes messages.
     */
    public BatchResult importFromFile(String fileName, String content) {
        List<String> messages = splitMessages(content);
        String source = "FILE_UPLOAD:" + (fileName != null ? fileName : "unknown");
        return importMessages(source, messages);
    }

    /**
     * Imports a batch of SMS messages from an Android device.
     */
    public BatchResult importAndroidMessages(String source, List<com.financetracker.ai.dto.AndroidSmsItem> messages) {
        String resolvedSource = (source != null && !source.isBlank()) ? source : "ANDROID_SMS";
        String batchId = UUID.randomUUID().toString();

        jdbc.update("INSERT INTO import_batches (id, source, total_messages, status, accounts_created, rules_created) VALUES (?,?,?,?,?,?)",
            batchId, resolvedSource, messages.size(), "RUNNING", 0, 0);

        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0;
        int totalAccountsCreated = 0, totalRulesCreated = 0;

        for (com.financetracker.ai.dto.AndroidSmsItem item : messages) {
            String text = item.body();
            ProcessResult res = processOne(resolvedSource, text);
            switch (res.outcome()) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
            if (res.accountCreated()) totalAccountsCreated++;
            if (res.ruleCreated()) totalRulesCreated++;
        }

        jdbc.update("""
            UPDATE import_batches SET processed_messages=?, successful_messages=?, review_messages=?,
            ignored_messages=?, duplicate_messages=?, failed_messages=?, accounts_created=?, rules_created=?, status='COMPLETED',
            completed_at=CURRENT_TIMESTAMP WHERE id=?""",
            messages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated, batchId);

        log.info("Android import complete: batchId={}, total={}, confirmed={}, review={}",
            batchId, messages.size(), confirmed, review);

        return new BatchResult(batchId, messages.size(), confirmed, review, ignored, duplicates, failed, totalAccountsCreated, totalRulesCreated);
    }

    private record ProcessResult(String outcome, boolean accountCreated, boolean ruleCreated) {}

    ProcessResult processOne(String source, String text) {
        try {
            String hash = sha256(text);
            Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM raw_messages WHERE message_hash=?", Integer.class, hash);
            if (existing != null && existing > 0) return new ProcessResult("IGNORED", false, false);
            String rawId = UUID.randomUUID().toString();
            if (rules.shouldIgnore(text)) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "IGNORED", "IGNORE");
                return new ProcessResult("IGNORED", false, false);
            }
            var draft = rules.parse(text).orElse(null);
            String merchant = draft != null ? draft.merchant() : aiClassifier.extractMerchant(text);
            BigDecimal amount = draft != null ? draft.amount() : aiClassifier.extractAmount(text);
            String type = draft != null ? draft.type() : aiClassifier.classifyType(text);

            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "FAILED", "UNPARSEABLE");
                return new ProcessResult("FAILED", false, false);
            }

            // Auto-resolve or auto-create account and category
            String institution = draft != null ? draft.institution() : null;
            String accountHint = draft != null ? draft.accountHint() : null;
            String accountType = draft != null ? draft.accountType() : null;

            var resolved = autoRefs.resolve(institution, accountHint, accountType, merchant);
            String accountId = resolved.accountId();
            String categoryId = resolved.categoryId();

            boolean validRefs = categoryId != null && refs.categoryExists(categoryId);
            BigDecimal confidence = BigDecimal.valueOf(draft != null ? 0.9 : 0.6);
            if (categoryId == null) confidence = BigDecimal.valueOf(0.5);

            // fingerprint dedup: same amount+merchant within 2h
            if (!txRepo.findFingerprintDuplicates(amount, merchant, accountId).isEmpty()) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "SAVED", "DUPLICATE");
                return new ProcessResult("DUPLICATE", false, false);
            }

            boolean highConfidence = confidence.compareTo(BigDecimal.valueOf(0.85)) >= 0 && validRefs && categoryId != null;
            String status = highConfidence ? "CONFIRMED" : "NEEDS_REVIEW";
            String txId = UUID.randomUUID().toString();

            Map<String, Object> tx = new HashMap<>();
            tx.put("id", txId);
            tx.put("txDate", LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
            tx.put("amount", amount.setScale(2, RoundingMode.HALF_UP));
            tx.put("currency", "INR");
            tx.put("type", type);
            tx.put("merchant", merchant);
            tx.put("categoryId", categoryId);
            tx.put("personId", null);
            tx.put("accountId", accountId);
            tx.put("source", source);
            tx.put("rawMessageId", rawId);
            tx.put("confidence", confidence);
            tx.put("status", status);
            tx.put("notes", text.length() > 500 ? text.substring(0, 500) : text);
            txRepo.insert(tx);

            jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification, transaction_id) VALUES (?,?,?,?,?,?,?)",
                rawId, source, hash, text, highConfidence ? "SAVED" : "REVIEW", type, txId);

            return new ProcessResult(highConfidence ? "CONFIRMED" : "REVIEW", resolved.accountCreated(), resolved.ruleCreated());
        } catch (Exception e) {
            log.error("Error processing message", e);
            return new ProcessResult("FAILED", false, false);
        }
    }

    public static String sha256(String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public List<ImportBatchView> recentBatches(int limit) {
        return batches.findAll(
                org.springframework.data.domain.PageRequest.of(0, Math.max(1, limit),
                    org.springframework.data.domain.Sort.by(
                        org.springframework.data.domain.Sort.Direction.DESC, "startedAt")))
            .map(DtoMapper::toView)
            .toList();
    }

    public static List<String> splitMessages(String pasted) {
        List<String> out = new ArrayList<>();
        for (String line : pasted.split("\\r?\\n")) {
            String t = line.trim();
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }
}
