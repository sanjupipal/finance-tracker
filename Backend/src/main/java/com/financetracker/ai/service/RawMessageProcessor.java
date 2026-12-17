package com.financetracker.ai.service;

import com.financetracker.ai.ai.classifier.AiClassifier;
import com.financetracker.ai.domain.entity.RawMessage;
import com.financetracker.ai.ingestion.ParsedTransactionCandidate;
import com.financetracker.ai.repository.jpa.RawMessageRepository;
import com.financetracker.ai.rules.ParsedDraft;
import com.financetracker.ai.rules.RuleEngine;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Processes individual raw messages through RuleEngine, bounded AI fallback,
 * 3-tier confidence scoring, and idempotent TransactionIngestionWriter persistence.
 */
@Slf4j
@Component
public class RawMessageProcessor {

    private static final int MAX_AI_CALLS_PER_BATCH = 25;
    private static final int MAX_AI_FAILURES_PER_BATCH = 2;
    private static final Set<String> VALID_AI_TYPES =
            Set.of("INCOME", "EXPENSE", "INVESTMENT", "TRANSFER", "REFUND");

    private final JdbcTemplate jdbc;
    private final RuleEngine rules;
    private final AiClassifier aiClassifier;
    private final RawMessageRepository rawRepo;
    private final TransactionIngestionWriter writer;

    public RawMessageProcessor(
            JdbcTemplate jdbc, RuleEngine rules, AiClassifier aiClassifier,
            RawMessageRepository rawRepo, TransactionIngestionWriter writer) {
        this.jdbc = jdbc;
        this.rules = rules;
        this.aiClassifier = aiClassifier;
        this.rawRepo = rawRepo;
        this.writer = writer;
    }

    public static final class AiBudget {
        private int calls;
        private int consecutiveFailures;

        boolean canCall() {
            return calls < MAX_AI_CALLS_PER_BATCH && consecutiveFailures < MAX_AI_FAILURES_PER_BATCH;
        }

        void recordSuccess() { calls++; consecutiveFailures = 0; }
        void recordFailure() { calls++; consecutiveFailures++; }
    }

    public TransactionIngestionWriter.WriteResult processOneRaw(
            String source, String text, String sourceDocumentId, LocalDateTime fallbackDate,
            AiBudget aiBudget, RawMessage existingRaw) {
        try {
            String hash = TransactionIngestionWriter.sha256(text);
            if (existingRaw == null) {
                Integer existing = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM raw_messages WHERE message_hash=?", Integer.class, hash);
                if (existing != null && existing > 0) {
                    return new TransactionIngestionWriter.WriteResult("DUPLICATE", null, false, false);
                }
            }

            RawMessage raw = existingRaw != null ? existingRaw : new RawMessage(
                    UUID.randomUUID().toString(), source, hash, text, "PENDING");
            if (rules.shouldIgnore(text)) {
                raw.setProcessingStatus("IGNORED");
                raw.setClassification("IGNORE");
                rawRepo.save(raw);
                return new TransactionIngestionWriter.WriteResult("IGNORED", null, false, false);
            }

            ParsedDraft draft = rules.parse(text).orElse(null);
            boolean usedAi = false;
            String merchant = draft != null ? draft.merchant() : null;
            BigDecimal amount = draft != null ? draft.amount() : aiClassifier.extractAmount(text);
            String type = draft != null ? draft.type() : null;

            if ((merchant == null || "UNKNOWN".equals(merchant) || type == null) && aiBudget.canCall()) {
                try {
                    if (merchant == null || "UNKNOWN".equals(merchant)) {
                        merchant = aiClassifier.extractMerchant(text);
                    }
                    if (type == null) {
                        String aiType = aiClassifier.classifyType(text);
                        type = VALID_AI_TYPES.contains(aiType) ? aiType : "EXPENSE";
                    }
                    usedAi = true;
                    aiBudget.recordSuccess();
                } catch (Exception ex) {
                    aiBudget.recordFailure();
                }
            }
            if (merchant == null) merchant = "UNKNOWN";
            if (type == null) type = "EXPENSE";

            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                raw.setProcessingStatus("FAILED");
                raw.setClassification("UNPARSEABLE");
                rawRepo.save(raw);
                return new TransactionIngestionWriter.WriteResult("FAILED", null, false, false);
            }

            raw.setProcessingStatus("PENDING");
            raw.setClassification(type);
            rawRepo.save(raw);

            ParsedTransactionCandidate candidate = new ParsedTransactionCandidate(
                    draft != null ? draft.txDate() : null,
                    draft != null ? draft.datePrecision() : "SOURCE_FALLBACK",
                    amount, "INR", type,
                    draft != null ? draft.subtype() : null,
                    merchant,
                    draft != null ? draft.paymentMethod() : null,
                    draft != null ? draft.referenceId() : null,
                    draft != null ? draft.accountHint() : null,
                    draft != null ? draft.institution() : null,
                    draft != null ? draft.accountType() : "BANK",
                    BigDecimal.valueOf(draft != null ? 0.90 : 0.65),
                    text, text);

            String txHash = TransactionIngestionWriter.sha256(
                    source + "|" + hash + "|" + (draft != null && draft.referenceId() != null
                            ? draft.referenceId() : "0"));
            var writeRes = writer.persistCandidate(
                    source, candidate, raw.getId(), sourceDocumentId, txHash, fallbackDate, usedAi);

            if ("CONFIRMED".equals(writeRes.outcome())) {
                raw.setProcessingStatus("SAVED");
                raw.setTransactionId(writeRes.transactionId());
            } else if ("REVIEW".equals(writeRes.outcome())) {
                raw.setProcessingStatus("REVIEW");
                raw.setTransactionId(writeRes.transactionId());
            } else if ("DUPLICATE".equals(writeRes.outcome())) {
                raw.setProcessingStatus("SAVED");
                raw.setClassification("DUPLICATE");
                if (writeRes.transactionId() != null) raw.setTransactionId(writeRes.transactionId());
            } else {
                raw.setProcessingStatus("FAILED");
            }
            rawRepo.save(raw);
            return writeRes;
        } catch (Exception e) {
            log.error("Error processing message", e);
            return new TransactionIngestionWriter.WriteResult("FAILED", null, false, false);
        }
    }
}
