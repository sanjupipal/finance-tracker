package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.DuplicateCandidate;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.ingestion.ParsedTransactionCandidate;
import com.financetracker.ai.ingestion.model.EconomicClass;
import com.financetracker.ai.ingestion.model.FlowDirection;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.TransactionRepository;
import com.financetracker.ai.repository.jpa.DuplicateCandidateRepository;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.SourceTransactionEvidenceRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Handles idempotent ledger persistence, cross-source enrichment, refund linking,
 * and ±48h duplicate candidate staging for ingested transactions.
 */
@Slf4j
@Component
public class TransactionIngestionWriter {

    private final JpaTransactionRepository jpaTx;
    private final TransactionRepository legacyRepo;
    private final DuplicateCandidateRepository dupRepo;
    private final AutoReferenceService autoRefs;
    private final ReferenceRepository refs;
    private SourceTransactionEvidenceRepository evidenceRepo;
    private HouseholdPreferenceRepository prefRepo;

    @Autowired(required = false)
    public void setEvidenceRepo(SourceTransactionEvidenceRepository evidenceRepo) {
        this.evidenceRepo = evidenceRepo;
    }

    @Autowired(required = false)
    public void setPrefRepo(HouseholdPreferenceRepository prefRepo) {
        this.prefRepo = prefRepo;
    }

    public record CanonicalProvenance(
            FlowDirection flowDirection,
            EconomicClass economicClass,
            String sourceType,
            String emailMessageId,
            String gmailMessageId,
            String gmailThreadId,
            String emailAttachmentId,
            String statementImportId,
            String evidenceSnippet,
            String originalExtractionValue,
            String parserVersion,
            String classificationVersion,
            String evidenceJson) {}

    public TransactionIngestionWriter(
            JpaTransactionRepository jpaTx,
            TransactionRepository legacyRepo,
            DuplicateCandidateRepository dupRepo,
            AutoReferenceService autoRefs,
            ReferenceRepository refs) {
        this.jpaTx = jpaTx;
        this.legacyRepo = legacyRepo;
        this.dupRepo = dupRepo;
        this.autoRefs = autoRefs;
        this.refs = refs;
    }

    public record WriteResult(
            String outcome,
            String transactionId,
            boolean accountCreated,
            boolean ruleMatched) {}

    @Transactional
    public WriteResult persistCandidate(
            String source,
            ParsedTransactionCandidate c,
            String rawMessageId,
            String sourceDocumentId,
            String txHash,
            LocalDateTime fallbackDate,
            boolean usedAiFallback) {
        return persistCanonicalCandidate(source, c, rawMessageId, sourceDocumentId, txHash,
                fallbackDate, usedAiFallback, null);
    }

    @Transactional
    public WriteResult persistCanonicalCandidate(
            String source,
            ParsedTransactionCandidate c,
            String rawMessageId,
            String sourceDocumentId,
            String txHash,
            LocalDateTime fallbackDate,
            boolean usedAiFallback,
            CanonicalProvenance prov) {

        if (c.amount() == null || c.amount().compareTo(BigDecimal.ZERO) <= 0) {
            return new WriteResult("FAILED", null, false, false);
        }

        LocalDateTime effectiveDate = c.txDate() != null
                ? c.txDate()
                : (fallbackDate != null ? fallbackDate : LocalDateTime.now());

        // 1. Exact tx_hash idempotency
        if (txHash != null && jpaTx.findByTxHashAndOwnerUserId(txHash, CurrentUser.requireUserId()).isPresent()) {
            return new WriteResult("DUPLICATE", null, false, false);
        }

        // 2. Resolve account, person, and category
        var resolved = autoRefs.resolve(c.institution(), c.accountHint(), c.accountType(), c.merchant());
        String accountId = resolved.accountId();
        String personId = resolved.personId();
        String categoryId = resolved.categoryId();

        HouseholdPreference hp = prefRepo != null ? prefRepo.findById("DEFAULT").orElse(null) : null;
        boolean refDedup = hp == null || hp.isReferenceDedupEnabled();
        boolean keepEvidence = hp == null || hp.isKeepSourceEvidence();

        // 3. Cross-source reference enrichment (SMS + Email/Statement with same UTR/RRN)
        if (refDedup && accountId != null && c.referenceId() != null && !c.referenceId().isBlank()) {
            Optional<Transaction> existingByRef =
                    jpaTx.findByAccountIdAndReferenceIdAndOwnerUserId(accountId, c.referenceId(), CurrentUser.requireUserId());
            if (existingByRef.isPresent()) {
                Transaction existing = existingByRef.get();
                if (existing.getSourceDocumentId() == null && sourceDocumentId != null) {
                    existing.setSourceDocumentId(sourceDocumentId);
                }
                if ((existing.getMerchant() == null || "UNKNOWN".equals(existing.getMerchant()))
                        && c.merchant() != null && !"UNKNOWN".equals(c.merchant())) {
                    existing.setMerchant(c.merchant());
                }
                jpaTx.save(existing);
                if (keepEvidence) {
                    CanonicalTxHelper.recordEvidence(evidenceRepo, existing.getId(), c, sourceDocumentId, prov);
                }
                return new WriteResult("DUPLICATE", existing.getId(), false, false);
            }
        }
        if (refDedup && c.referenceId() != null && !c.referenceId().isBlank()) {
            Optional<Transaction> existingGlobalRef = jpaTx.findFirstByReferenceIdAndAmount(
                    c.referenceId(), c.amount().setScale(2, RoundingMode.HALF_UP));
            if (existingGlobalRef.isPresent()) {
                Transaction existing = existingGlobalRef.get();
                if (keepEvidence) {
                    CanonicalTxHelper.recordEvidence(evidenceRepo, existing.getId(), c, sourceDocumentId, prov);
                }
                return new WriteResult("DUPLICATE", existing.getId(), false, false);
            }
        }

        // 4. Compute composite 3-tier confidence
        boolean validCat = categoryId != null && refs.categoryExists(categoryId);
        BigDecimal conf = c.confidence() != null ? c.confidence() : BigDecimal.valueOf(0.85);
        if ("SOURCE_FALLBACK".equals(c.datePrecision()) || "NONE".equals(c.datePrecision())) {
            conf = conf.min(BigDecimal.valueOf(0.80));
        }
        if (usedAiFallback || !validCat || "UNKNOWN".equalsIgnoreCase(c.merchant())) {
            conf = conf.min(BigDecimal.valueOf(0.75));
        }

        // 5. Fuzzy ±48h duplicate candidate detection around parsed effectiveDate
        boolean checkFuzzy = hp == null || hp.isProbableDedupEnabled();
        List<Map<String, Object>> fuzzyMatches = checkFuzzy ? legacyRepo.findFingerprintDuplicates(
                c.amount().setScale(2, RoundingMode.HALF_UP), c.merchant(), accountId, effectiveDate)
                : List.of();
        boolean hasFuzzyDuplicate = !fuzzyMatches.isEmpty();

        BigDecimal autoThresh = hp != null && hp.getAutoApproveThreshold() != null
                ? hp.getAutoApproveThreshold() : BigDecimal.valueOf(0.85);
        BigDecimal reviewFloor = hp != null && hp.getReviewLowConfidenceThreshold() != null
                ? hp.getReviewLowConfidenceThreshold() : BigDecimal.valueOf(0.75);
        boolean belowReviewFloor = hp != null && conf.compareTo(reviewFloor) < 0;
        boolean highConfidence = conf.compareTo(autoThresh) >= 0
                && !belowReviewFloor && validCat && !hasFuzzyDuplicate;
        String status = highConfidence ? "CONFIRMED" : "NEEDS_REVIEW";

        // 6. Auto-link REFUND to matching prior EXPENSE (within 45 days)
        String linkedTxId = null;
        if ("REFUND".equalsIgnoreCase(c.type()) && c.merchant() != null && !"UNKNOWN".equals(c.merchant())) {
            linkedTxId = findRefundTarget(c.merchant(), c.amount(), effectiveDate);
        }

        String txId = UUID.randomUUID().toString();
        Transaction tx = new Transaction(
                txId, effectiveDate, c.amount().setScale(2, RoundingMode.HALF_UP),
                c.type() != null ? c.type() : "EXPENSE", source, status);
        tx.setCurrency(c.currency() != null && !c.currency().isBlank() ? c.currency() : "INR");
        tx.setSubtype(c.subtype());
        tx.setMerchant(c.merchant());
        tx.setCategoryId(categoryId);
        tx.setPersonId(personId);
        tx.setAccountId(accountId);
        tx.setPaymentMethod(c.paymentMethod());
        tx.setReferenceId(c.referenceId());
        tx.setTxHash(txHash);
        tx.setRawMessageId(rawMessageId);
        tx.setSourceDocumentId(sourceDocumentId);
        tx.setLinkedTransactionId(linkedTxId);
        tx.setConfidence(conf.setScale(4, RoundingMode.HALF_UP));
        CanonicalTxHelper.applyAxes(tx, c.amount().setScale(2, RoundingMode.HALF_UP), prov);
        String notes = c.notes() != null ? c.notes() : c.rawText();
        tx.setNotes(notes != null && notes.length() > 500 ? notes.substring(0, 500) : notes);
        jpaTx.save(tx);
        if (keepEvidence) {
            CanonicalTxHelper.recordEvidence(evidenceRepo, txId, c, sourceDocumentId, prov);
        }

        if (hasFuzzyDuplicate) {
            String primaryId = String.valueOf(fuzzyMatches.get(0).get("id"));
            dupRepo.save(new DuplicateCandidate(
                    UUID.randomUUID().toString(), primaryId, txId,
                    rawMessageId, sourceDocumentId, BigDecimal.valueOf(0.8500),
                    "Same amount (" + c.amount() + ") and merchant within ±48h of tx date"));
        }

        return new WriteResult(
                highConfidence ? "CONFIRMED" : "REVIEW",
                txId, resolved.accountCreated(), resolved.matchedExistingRule());
    }

    private String findRefundTarget(String merchant, BigDecimal amount, LocalDateTime refundDate) {
        LocalDateTime since = refundDate.minusDays(45);
        List<Transaction> candidates = jpaTx.findByAmountAndMerchantAndTxDateAfter(
                amount.setScale(2, RoundingMode.HALF_UP), merchant, since);
        return candidates.stream()
                .filter(t -> "EXPENSE".equalsIgnoreCase(t.getType()) && "CONFIRMED".equalsIgnoreCase(t.getStatus()))
                .map(Transaction::getId)
                .findFirst()
                .orElse(null);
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
}
