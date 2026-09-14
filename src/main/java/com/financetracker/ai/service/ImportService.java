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

    public ImportService(JdbcTemplate jdbc, RuleEngine rules, ReferenceRepository refs,
            TransactionRepository txRepo, AiClassifier aiClassifier, ImportBatchRepository batches) {
        this.jdbc = jdbc; this.rules = rules; this.refs = refs;
        this.txRepo = txRepo; this.aiClassifier = aiClassifier; this.batches = batches;
    }

    public record BatchResult(String batchId, int total, int confirmed, int review,
        int ignored, int duplicates, int failed) {}

    public BatchResult importMessages(String source, List<String> messages) {
        String batchId = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO import_batches (id, source, total_messages, status) VALUES (?,?,?,?)",
            batchId, source, messages.size(), "RUNNING");
        int confirmed = 0, review = 0, ignored = 0, duplicates = 0, failed = 0;
        for (String text : messages) {
            String outcome = processOne(source, text);
            switch (outcome) {
                case "CONFIRMED" -> confirmed++;
                case "REVIEW" -> review++;
                case "IGNORED" -> ignored++;
                case "DUPLICATE" -> duplicates++;
                default -> failed++;
            }
        }
        jdbc.update("""
            UPDATE import_batches SET processed_messages=?, successful_messages=?, review_messages=?,
            ignored_messages=?, duplicate_messages=?, failed_messages=?, status='COMPLETED',
            completed_at=CURRENT_TIMESTAMP WHERE id=?""",
            messages.size(), confirmed, review, ignored, duplicates, failed, batchId);
        return new BatchResult(batchId, messages.size(), confirmed, review, ignored, duplicates, failed);
    }

    String processOne(String source, String text) {
        try {
            String hash = sha256(text);
            Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM raw_messages WHERE message_hash=?", Integer.class, hash);
            if (existing != null && existing > 0) return "IGNORED";
            String rawId = UUID.randomUUID().toString();
            if (rules.shouldIgnore(text)) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "IGNORED", "IGNORE");
                return "IGNORED";
            }
            var draft = rules.parse(text).orElse(null);
            String merchant = draft != null ? draft.merchant() : aiClassifier.extractMerchant(text);
            BigDecimal amount = draft != null ? draft.amount() : aiClassifier.extractAmount(text);
            String type = draft != null ? draft.type() : aiClassifier.classifyType(text);
            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "FAILED", "UNPARSEABLE");
                return "FAILED";
            }
            String categoryId = refs.categoryForMerchant(text);
            boolean validRefs = categoryId == null || refs.categoryExists(categoryId);
            BigDecimal confidence = BigDecimal.valueOf(draft != null ? 0.9 : 0.6);
            if (categoryId == null) confidence = BigDecimal.valueOf(0.5);
            // fingerprint dedup: same amount+merchant within 2h
            if (!txRepo.findFingerprintDuplicates(amount, merchant, null).isEmpty()) {
                jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification) VALUES (?,?,?,?,?,?)",
                    rawId, source, hash, text, "SAVED", "DUPLICATE");
                return "DUPLICATE";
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
            tx.put("accountId", null);
            tx.put("source", source);
            tx.put("rawMessageId", rawId);
            tx.put("confidence", confidence);
            tx.put("status", status);
            tx.put("notes", text.length() > 500 ? text.substring(0, 500) : text);
            txRepo.insert(tx);
            jdbc.update("INSERT INTO raw_messages (id, source, message_hash, message_text, processing_status, classification, transaction_id) VALUES (?,?,?,?,?,?,?)",
                rawId, source, hash, text, highConfidence ? "SAVED" : "REVIEW", type, txId);
            return highConfidence ? "CONFIRMED" : "REVIEW";
        } catch (Exception e) {
            return "FAILED";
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
