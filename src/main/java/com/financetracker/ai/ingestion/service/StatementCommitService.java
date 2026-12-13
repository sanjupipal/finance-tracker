package com.financetracker.ai.ingestion.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.ImportBatch;
import com.financetracker.ai.domain.entity.StatementImport;
import com.financetracker.ai.domain.entity.StatementImportRow;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmResultDto;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.validation.StatementReconciliationService;
import com.financetracker.ai.ingestion.validation.ValidationReport;
import com.financetracker.ai.repository.ReferenceRepository;
import com.financetracker.ai.repository.jpa.AccountRepository;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.ImportBatchRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.repository.jpa.StatementImportRepository;
import com.financetracker.ai.repository.jpa.StatementImportRowRepository;
import com.financetracker.ai.service.AutoReferenceService;
import com.financetracker.ai.service.CanonicalTxHelper;
import com.financetracker.ai.service.TransactionIngestionWriter;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Atomic @Transactional commit of approved staged statement rows into transactions,
 * refund links, import_batches, accounts, credit_cards, and RAG FTS5 document_chunks.
 */
@Service
public class StatementCommitService {

    private final StatementImportRepository importRepo;
    private final StatementImportRowRepository rowRepo;
    private final JpaTransactionRepository txRepo;
    private final AccountRepository accountRepo;
    private final PersonRepository personRepo;
    private final CreditCardRepository cardRepo;
    private final ImportBatchRepository batchRepo;
    private final FinancialSourceDocumentRepository docRepo;
    private final DocumentIndexingService indexingService;
    private final ReferenceRepository refs;
    private final AutoReferenceService autoRefs;
    private final StatementReconciliationService reconcileService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public StatementCommitService(
            StatementImportRepository importRepo,
            StatementImportRowRepository rowRepo,
            JpaTransactionRepository txRepo,
            AccountRepository accountRepo,
            PersonRepository personRepo,
            CreditCardRepository cardRepo,
            ImportBatchRepository batchRepo,
            FinancialSourceDocumentRepository docRepo,
            DocumentIndexingService indexingService,
            ReferenceRepository refs,
            AutoReferenceService autoRefs,
            StatementReconciliationService reconcileService) {
        this.importRepo = importRepo;
        this.rowRepo = rowRepo;
        this.txRepo = txRepo;
        this.accountRepo = accountRepo;
        this.personRepo = personRepo;
        this.cardRepo = cardRepo;
        this.batchRepo = batchRepo;
        this.docRepo = docRepo;
        this.indexingService = indexingService;
        this.refs = refs;
        this.autoRefs = autoRefs;
        this.reconcileService = reconcileService;
    }

    @Transactional
    public ConfirmResultDto commitStaged(String id, ConfirmStatementRequest req) {
        StatementImport imp = importRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Statement upload not found: " + id));
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("This statement batch has already been imported.");
        }
        List<StatementImportRow> rows = rowRepo.findByStatementImportIdOrderByRowIndexAsc(id);
        ValidationReport prev = StatementMapper.deserializeReport(imp);
        StatementMetadata meta = new StatementMetadata();
        meta.setStatementKind("CREDIT_CARD".equalsIgnoreCase(imp.getStatementCategory()) ? StatementKind.CREDIT_CARD : StatementKind.BANK);
        meta.setOpeningBalance(imp.getOpeningBalance());
        meta.setClosingBalance(imp.getClosingBalance());
        meta.setPreviousBalance(imp.getOpeningBalance());
        meta.setTotalAmountDue(imp.getTotalDue());
        if (prev != null && prev.warnings() != null) {
            prev.warnings().stream().filter(w -> !w.startsWith("Excluded ")).forEach(meta.getWarnings()::add);
        }
        ValidationReport report = reconcileService.reconcile(meta, rows.stream().map(r -> StatementMapper.toCanonical(r, imp)).toList());
        imp.setValidationStatus(report.status());
        String summaryText = rows.stream()
                .map(r -> (r.getTxDate() != null ? r.getTxDate() : "") + " " + r.getMerchant() + " " + r.getDirection() + " " + r.getAmount() + " " + r.getDescription())
                .reduce("", (a, b) -> a + "\n" + b);
        return commit(imp, report, summaryText, req);
    }

    @Transactional
    public ConfirmResultDto commit(
            StatementImport imp, ValidationReport report, String sanitizedText, ConfirmStatementRequest req) {
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("This statement batch has already been imported.");
        }
        boolean ack = req != null && req.acknowledgeReconciliationMismatch();
        if ("FAILED".equalsIgnoreCase(imp.getValidationStatus()) && !ack) {
            throw new IllegalStateException(
                    "Reconciliation failed. Review mismatches or explicitly confirm override before importing.");
        }

        String accountId = req != null && req.targetAccountId() != null && !req.targetAccountId().isBlank()
                ? req.targetAccountId() : imp.getTargetAccountId();
        String personId = req != null && req.targetPersonId() != null && !req.targetPersonId().isBlank()
                ? req.targetPersonId() : imp.getTargetPersonId();
        if (accountId == null) {
            var res = autoRefs.resolve(
                    imp.getDetectedBank() != null ? imp.getDetectedBank() : "Bank",
                    imp.getAccountHint(), imp.getStatementCategory(), null);
            accountId = res.accountId();
            if (personId == null) personId = res.personId();
        }
        if (personId == null) personId = personRepo.findAll().stream().findFirst().map(p -> p.getId()).orElse(null);

        String docId = persistSourceDocument(imp, sanitizedText, accountId);
        List<StatementImportRow> rows = rowRepo.findByStatementImportIdOrderByRowIndexAsc(imp.getId());

        String batchId = UUID.randomUUID().toString();
        ImportBatch batch = new ImportBatch(
                batchId, imp.getDetectedFormat() + ":" + imp.getFileName(), rows.size(), "RUNNING");
        batch.setFileName(imp.getFileName());
        batch.setDetectedFormat(imp.getDetectedFormat());
        batch.setDetectedBank(imp.getDetectedBank());
        batch.setParserVersion(imp.getParserVersion());
        batch.setValidationStatus(imp.getValidationStatus());
        batchRepo.save(batch);

        int confirmed = 0, review = 0, skippedDups = 0, skippedExcl = 0, failed = 0;
        for (StatementImportRow r : rows) {
            if (!r.isIncluded()) {
                if ("EXACT_DUPLICATE".equals(r.getDuplicateClass())) skippedDups++;
                else skippedExcl++;
                continue;
            }
            if (r.getAmount() == null || r.getAmount().compareTo(BigDecimal.ZERO) <= 0 || r.getTxDate() == null) {
                failed++;
                continue;
            }
            if (r.getTxFingerprint() != null && txRepo.findByTxHash(r.getTxFingerprint()).isPresent()) {
                r.setDuplicateClass("EXACT_DUPLICATE");
                skippedDups++;
                continue;
            }
            String refId = firstNonBlank(r.getUpiTxId(), r.getUtrNumber(), r.getReferenceId());
            if (refId != null && accountId != null && txRepo.findByAccountIdAndReferenceId(accountId, refId).isPresent()) {
                r.setDuplicateClass("EXACT_DUPLICATE");
                skippedDups++;
                continue;
            }
            LocalDateTime dt = FinancialDateParser.parseDateTime(r.getTxDate(), true, null, null, false);
            if (dt == null) { failed++; continue; }

            boolean validCat = r.getCategoryId() != null && refs.categoryExists(r.getCategoryId());
            boolean highConf = r.getConfidence().compareTo(BigDecimal.valueOf(0.85)) >= 0
                    && validCat && !"NEEDS_REVIEW".equals(r.getRowStatus())
                    && !"PROBABLE_DUPLICATE".equals(r.getDuplicateClass());
            String txStatus = highConf ? "CONFIRMED" : "NEEDS_REVIEW";

            String linkedTxId = null;
            if ("REFUND".equalsIgnoreCase(r.getTxType())) {
                linkedTxId = resolveRefundTarget(r, dt);
            }

            String txId = UUID.randomUUID().toString();
            Transaction tx = new Transaction(
                    txId, dt, r.getAmount().setScale(2, RoundingMode.HALF_UP), r.getTxType(),
                    imp.getDetectedFormat() + "_STATEMENT", txStatus);
            tx.setCurrency(r.getCurrency());
            tx.setSubtype(r.getSubtype());
            tx.setMerchant(r.getMerchant());
            tx.setCategoryId(validCat ? r.getCategoryId() : null);
            tx.setAccountId(accountId);
            tx.setPersonId(personId);
            tx.setPaymentMethod(r.getPaymentMethod());
            tx.setReferenceId(refId);
            tx.setValueDate(r.getValueDate());
            tx.setPostingDate(r.getPostingDate() != null ? r.getPostingDate().atStartOfDay() : null);
            tx.setTxHash(r.getTxFingerprint());
            tx.setSourceDocumentId(docId);
            tx.setImportBatchId(batchId);
            tx.setLinkedTransactionId(linkedTxId);
            tx.setConfidence(r.getConfidence());
            String baseNotes = r.getDescription() != null ? r.getDescription() : "";
            if (r.getCardLast4() != null && !r.getCardLast4().isBlank()) {
                baseNotes = (baseNotes + " [Card •••• " + r.getCardLast4() + "]").trim();
            }
            tx.setNotes(baseNotes.length() > 500 ? baseNotes.substring(0, 500) : baseNotes);
            CanonicalTxHelper.applyStatementRowAxes(tx, r);
            txRepo.save(tx);

            r.setPersistedTxId(txId);
            if ("CONFIRMED".equals(txStatus)) confirmed++;
            else review++;
        }

        if (req != null && req.updateAccountBalance() && imp.getClosingBalance() != null && accountId != null) {
            accountRepo.findById(accountId).ifPresent(acc -> { acc.setCurrentBalance(imp.getClosingBalance()); accountRepo.save(acc); });
        }
        if ((req == null || req.updateCardDues()) && "CREDIT_CARD".equalsIgnoreCase(imp.getStatementCategory())
                && imp.getTotalDue() != null) {
            updateMatchingCreditCardDues(imp, accountId);
            if (accountId != null) {
                accountRepo.findById(accountId).ifPresent(acc -> {
                    if ("CREDIT_CARD".equalsIgnoreCase(acc.getAccountType())) {
                        acc.setCurrentBalance(imp.getTotalDue());
                        accountRepo.save(acc);
                    }
                });
            }
        }

        batch.setProcessedMessages(rows.size()); batch.setSuccessfulMessages(confirmed);
        batch.setReviewMessages(review); batch.setIgnoredMessages(skippedExcl);
        batch.setDuplicateMessages(skippedDups); batch.setFailedMessages(failed);
        batch.setStatus("COMPLETED"); batch.setCompletedAt(LocalDateTime.now());
        batchRepo.save(batch);

        imp.setTargetAccountId(accountId); imp.setTargetPersonId(personId);
        imp.setSourceDocumentId(docId); imp.setImportBatchId(batchId); imp.setStatus("IMPORTED");
        rowRepo.saveAll(rows); importRepo.save(imp);
        return new ConfirmResultDto(
                imp.getId(), batchId, accountId, rows.size(),
                confirmed, review, skippedDups, skippedExcl, failed, imp.getValidationStatus());
    }

    private String resolveRefundTarget(StatementImportRow r, LocalDateTime refundDt) {
        if (r.getDuplicateMatchTxId() != null) return r.getDuplicateMatchTxId();
        String normMerch = r.getMerchant() != null ? r.getMerchant().replace("REFUND", "").trim() : "";
        LocalDateTime since = refundDt.minusDays(45);
        for (Transaction cand : txRepo.findAll()) {
            if (!"EXPENSE".equalsIgnoreCase(cand.getType()) || !"CONFIRMED".equalsIgnoreCase(cand.getStatus())) continue;
            if (cand.getTxDate() == null || cand.getTxDate().isBefore(since)) continue;
            if (cand.getAmount() != null && r.getAmount() != null && cand.getAmount().compareTo(r.getAmount()) == 0) {
                String cm = cand.getMerchant() != null ? cand.getMerchant().toUpperCase() : "";
                if (!normMerch.isBlank() && (cm.contains(normMerch) || normMerch.contains(cm.split("\\s+")[0]))) {
                    return cand.getId();
                }
            }
        }
        return null;
    }

    private String persistSourceDocument(StatementImport imp, String sanitizedText, String accountId) {
        String clean = DocumentIndexingService.sanitizeUntrustedText(sanitizedText != null ? sanitizedText : "");
        String contentHash = TransactionIngestionWriter.sha256(clean + "|" + imp.getFileSha256());
        String key = imp.getFileName() + ":" + imp.getFileSha256().substring(0, 12);
        var existing = docRepo.findBySourceProviderAndProviderMessageId("STATEMENT_ENGINE", key);
        if (existing.isPresent()) return existing.get().getId();
        String meta = "{}";
        try { meta = objectMapper.writeValueAsString(Map.of("fileName", imp.getFileName(), "bank", imp.getDetectedBank() != null ? imp.getDetectedBank() : "", "format", imp.getDetectedFormat(), "category", imp.getStatementCategory())); } catch (Exception ignored) { }
        String docId = UUID.randomUUID().toString();
        FinancialSourceDocument doc = new FinancialSourceDocument(docId, "STATEMENT_ENGINE", key, imp.getStatementCategory() + "_STATEMENT", accountId, "PROCESSED", meta, null);
        doc.setContentHash(contentHash); doc.setExtractedText(clean); doc.setDocDate(LocalDateTime.now());
        docRepo.save(doc); indexingService.indexDocument(docId, clean, doc.getDocDate(), accountId, meta);
        return docId;
    }

    private void updateMatchingCreditCardDues(StatementImport imp, String accountId) {
        String stmtBankKey = BankProfileRegistry.canonicalBankKey(imp.getDetectedBank());
        for (CreditCard card : cardRepo.findAll()) {
            boolean matchesAccount = accountId != null && accountId.equals(card.getAccountId());
            boolean matchesLast4 = imp.getAccountHint() != null && imp.getAccountHint().equals(card.getLast4());
            String cardBankKey = BankProfileRegistry.canonicalBankKey(card.getBankName());
            if (matchesAccount || (matchesLast4 && (stmtBankKey.isEmpty() || cardBankKey.isEmpty() || stmtBankKey.equals(cardBankKey)))) {
                card.setStatementBalance(imp.getTotalDue());
                if (imp.getMinDue() != null) card.setMinDue(imp.getMinDue());
                cardRepo.save(card);
                break;
            }
        }
    }

    private static String firstNonBlank(String... vals) { for (String v : vals) if (v != null && !v.isBlank()) return v; return null; }
}
