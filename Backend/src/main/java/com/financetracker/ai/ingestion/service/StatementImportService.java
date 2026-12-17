package com.financetracker.ai.ingestion.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.domain.entity.Account;
import com.financetracker.ai.domain.entity.HouseholdPreference;
import com.financetracker.ai.domain.entity.StatementImport;
import com.financetracker.ai.domain.entity.StatementImportRow;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.ingestion.dedup.StatementDedupService;
import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.StatementParserRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmResultDto;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementDetailDto;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementSummaryDto;
import com.financetracker.ai.ingestion.service.StatementDtos.UpdateMetadataRequest;
import com.financetracker.ai.ingestion.service.StatementDtos.UpdateRowRequest;
import com.financetracker.ai.ingestion.validation.StatementReconciliationService;
import com.financetracker.ai.ingestion.validation.ValidationReport;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.repository.jpa.PersonRepository;
import com.financetracker.ai.repository.jpa.StatementImportRepository;
import com.financetracker.ai.repository.jpa.StatementImportRowRepository;
import com.financetracker.ai.service.AutoReferenceService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Orchestrates multi-step Bank & Credit Card statement ingestion:
 * Validate -> Detect -> Parse (Structured/PDF/OCR/AI) -> Dedup -> Reconcile -> Stage Preview -> Confirm.
 */
@Service
public class StatementImportService {

    private final FileValidationService validationService;
    private final StatementParserRegistry parserRegistry;
    private final StatementDedupService dedupService;
    private final StatementReconciliationService reconcileService;
    private final StatementCommitService commitService;
    private final StatementImportRepository importRepo;
    private final StatementImportRowRepository rowRepo;
    private final AutoReferenceService autoRefs;
    private final PersonRepository personRepo;
    private final ConcurrentHashMap<String, Object> commitLocks = new ConcurrentHashMap<>();
    private HouseholdPreferenceRepository prefRepo;

    @Autowired(required = false)
    public void setPrefRepo(HouseholdPreferenceRepository prefRepo) {
        this.prefRepo = prefRepo;
    }

    public StatementImportService(
            FileValidationService validationService,
            StatementParserRegistry parserRegistry,
            StatementDedupService dedupService,
            StatementReconciliationService reconcileService,
            StatementCommitService commitService,
            StatementImportRepository importRepo,
            StatementImportRowRepository rowRepo,
            AutoReferenceService autoRefs,
            PersonRepository personRepo) {
        this.validationService = validationService;
        this.parserRegistry = parserRegistry;
        this.dedupService = dedupService;
        this.reconcileService = reconcileService;
        this.commitService = commitService;
        this.importRepo = importRepo;
        this.rowRepo = rowRepo;
        this.autoRefs = autoRefs;
        this.personRepo = personRepo;
    }

    @Transactional
    public StatementDetailDto uploadAndStage(
            MultipartFile file,
            String password,
            String bankHint,
            String kindHint,
            String accountId,
            boolean allowOcr,
            boolean allowAiFallback) throws Exception {
        byte[] bytes = file != null ? file.getBytes() : new byte[0];
        String name = file != null ? file.getOriginalFilename() : "statement";
        return stageBytes(name, bytes, password, bankHint, kindHint, accountId, allowOcr, allowAiFallback);
    }

    @Transactional
    public StatementDetailDto stageBytes(
            String name,
            byte[] bytes,
            String password,
            String bankHint,
            String kindHint,
            String accountId,
            boolean allowOcr,
            boolean allowAiFallback) {
        var valid = validationService.validate(name, bytes != null ? bytes : new byte[0]);
        HouseholdPreference hp = prefRepo != null ? prefRepo.findById("DEFAULT").orElse(null) : null;
        boolean effectiveOcr = allowOcr && (hp == null || hp.isStmtOcrFallbackEnabled());
        boolean effectiveAi = allowAiFallback && (hp == null || hp.isStmtAiAssistEnabled());

        ParsedStatementDocument doc = parserRegistry.parse(new ParserContext(
                valid.safeFileName(), valid.format(), valid.bytes(), valid.sha256(),
                password, bankHint, kindHint, effectiveOcr, effectiveAi));

        StatementMetadata meta = doc.metadata();
        Account suggestedAcc = accountId == null || accountId.isBlank()
                ? autoRefs.findMatchingAccount(meta.getBankName(), meta.getAccountHint(), meta.getStatementKind().name())
                : null;
        String resolvedAccId = accountId != null && !accountId.isBlank()
                ? accountId : (suggestedAcc != null ? suggestedAcc.getId() : null);
        String resolvedPersonId = suggestedAcc != null ? suggestedAcc.getPersonId()
                : personRepo.findByOwnerUserId(CurrentUser.requireUserId()).stream().findFirst().map(p -> p.getId()).orElse(null);

        for (CanonicalStatementRow r : doc.rows()) {
            if (r.getCategoryId() == null) {
                String cat = autoRefs.suggestCategoryId(r.getMerchant());
                if (cat == null) cat = defaultCategoryForType(r);
                r.setCategoryId(cat);
            }
        }
        dedupService.classifyDuplicates(resolvedAccId, meta.getBankName(), doc.rows());
        ValidationReport report = reconcileService.reconcile(meta, doc.rows());

        String impId = UUID.randomUUID().toString();
        StatementImport imp = StatementMapper.toImportEntity(impId, meta, resolvedAccId, resolvedPersonId, report);
        importRepo.save(imp);

        List<StatementImportRow> stagedRows = new ArrayList<>(doc.rows().size());
        for (CanonicalStatementRow r : doc.rows()) {
            stagedRows.add(StatementMapper.toRowEntity(impId, r));
        }
        rowRepo.saveAll(stagedRows);
        return StatementMapper.toDetailDto(imp, stagedRows, report);
    }

    @Transactional(readOnly = true)
    public List<StatementSummaryDto> listRecent() {
        return importRepo.findAllByOrderByCreatedAtDesc().stream()
                .map(imp -> StatementMapper.toSummaryDto(imp, StatementMapper.deserializeReport(imp)))
                .toList();
    }

    @Transactional(readOnly = true)
    public StatementDetailDto getDetail(String id) {
        StatementImport imp = importRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Statement upload not found: " + id));
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("Imported statement cannot be modified.");
        }
        List<StatementImportRow> rows = rowRepo.findByStatementImportIdOrderByRowIndexAsc(id);
        return StatementMapper.toDetailDto(imp, rows, StatementMapper.deserializeReport(imp));
    }

    @Transactional
    public StatementDetailDto updateMetadata(String id, UpdateMetadataRequest req) {
        StatementImport imp = importRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Statement upload not found: " + id));
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("Imported statement cannot be modified.");
        }
        if (req.detectedBank() != null) imp.setDetectedBank(req.detectedBank().trim());
        if (req.statementCategory() != null) imp.setStatementCategory(req.statementCategory().trim());
        if (req.accountHint() != null) imp.setAccountHint(req.accountHint().trim());
        if (req.currency() != null && req.currency().length() == 3) imp.setCurrency(req.currency().toUpperCase());
        if (req.targetAccountId() != null) imp.setTargetAccountId(req.targetAccountId().isBlank() ? null : req.targetAccountId());
        if (req.targetPersonId() != null) imp.setTargetPersonId(req.targetPersonId().isBlank() ? null : req.targetPersonId());

        List<StatementImportRow> rows = rowRepo.findByStatementImportIdOrderByRowIndexAsc(id);
        List<CanonicalStatementRow> canonical = rows.stream().map(r -> StatementMapper.toCanonical(r, imp)).toList();
        dedupService.classifyDuplicates(imp.getTargetAccountId(), imp.getDetectedBank(), canonical);
        for (int i = 0; i < rows.size(); i++) StatementMapper.applyCanonicalValidation(rows.get(i), canonical.get(i));
        ValidationReport report = reReconcile(imp, canonical);
        rowRepo.saveAll(rows);
        importRepo.save(imp);
        return StatementMapper.toDetailDto(imp, rows, report);
    }

    @Transactional
    public StatementDetailDto updateRow(String id, String rowId, UpdateRowRequest req) {
        StatementImport imp = importRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Statement upload not found: " + id));
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("Imported statement cannot be modified.");
        }
        StatementImportRow row = rowRepo.findById(rowId)
                .filter(r -> r.getStatementImportId().equals(id))
                .orElseThrow(() -> new ResourceNotFoundException("Statement row not found: " + rowId));

        if (req.txDate() != null) {
            LocalDateTime dt = FinancialDateParser.parseDateTime(req.txDate(), true, imp.getPeriodStart(), imp.getPeriodEnd(), false);
            if (dt == null) throw new IllegalArgumentException("Unrecognized date format: " + req.txDate());
            row.setTxDate(dt.format(FinancialDateParser.SQLITE_TS));
        }
        if (req.description() != null) row.setDescription(TransactionSemanticsClassifier.sanitizeField(req.description(), 500));
        if (req.merchant() != null) row.setMerchant(TransactionSemanticsClassifier.sanitizeField(req.merchant(), 140));
        if (req.amount() != null) {
            BigDecimal scaled = req.amount().setScale(2, RoundingMode.HALF_UP);
            row.setAmount(scaled);
            if ("CREDIT".equalsIgnoreCase(row.getDirection())) { row.setCreditAmount(scaled); row.setDebitAmount(null); }
            else { row.setDebitAmount(scaled); row.setCreditAmount(null); }
        }
        if (req.direction() != null) {
            String dir = "CREDIT".equalsIgnoreCase(req.direction()) ? "CREDIT" : "DEBIT";
            row.setDirection(dir);
            row.setCreditAmount("CREDIT".equals(dir) ? row.getAmount() : null);
            row.setDebitAmount("DEBIT".equals(dir) ? row.getAmount() : null);
        }
        if (req.txType() != null) row.setTxType(req.txType().trim().toUpperCase());
        if (req.categoryId() != null) row.setCategoryId(req.categoryId().isBlank() ? null : req.categoryId());
        if (req.included() != null) row.setIncluded(req.included());
        if (row.getTxDate() != null && row.getAmount() != null && row.getAmount().compareTo(BigDecimal.ZERO) > 0) {
            row.setRowStatus("READY");
            row.setConfidence(BigDecimal.valueOf(0.95));
            row.setValidationNotes(null);
        }
        rowRepo.save(row);

        List<StatementImportRow> rows = rowRepo.findByStatementImportIdOrderByRowIndexAsc(id);
        ValidationReport report = reReconcile(imp, rows.stream().map(r -> StatementMapper.toCanonical(r, imp)).toList());
        importRepo.save(imp);
        return StatementMapper.toDetailDto(imp, rows, report);
    }

    public ConfirmResultDto confirm(String id, ConfirmStatementRequest req) {
        Object lock = commitLocks.computeIfAbsent(id, k -> new Object());
        synchronized (lock) {
            return commitService.commitStaged(id, req);
        }
    }

    @Transactional
    public void deleteImport(String id) {
        StatementImport imp = importRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Statement upload not found: " + id));
        if ("IMPORTED".equalsIgnoreCase(imp.getStatus())) {
            throw new IllegalStateException("Cannot delete an already committed statement audit record.");
        }
        importRepo.deleteById(id);
    }

    private ValidationReport reReconcile(StatementImport imp, List<CanonicalStatementRow> rows) {
        ValidationReport prev = StatementMapper.deserializeReport(imp);
        StatementMetadata meta = new StatementMetadata();
        meta.setStatementKind("CREDIT_CARD".equalsIgnoreCase(imp.getStatementCategory()) ? StatementKind.CREDIT_CARD : StatementKind.BANK);
        meta.setOpeningBalance(imp.getOpeningBalance());
        meta.setClosingBalance(imp.getClosingBalance());
        meta.setPreviousBalance(imp.getOpeningBalance());
        meta.setTotalAmountDue(imp.getTotalDue());
        if (prev != null && prev.warnings() != null) {
            for (String w : prev.warnings()) {
                if (!w.startsWith("Excluded ")) meta.getWarnings().add(w);
            }
        }
        ValidationReport report = reconcileService.reconcile(meta, rows);
        imp.setValidationStatus(report.status());
        imp.setTotalDebits(report.computedDebits());
        imp.setTotalCredits(report.computedCredits());
        imp.setValidationJson(StatementMapper.serializeReport(report));
        return report;
    }

    private static String defaultCategoryForType(CanonicalStatementRow r) {
        if ("TRANSFER".equalsIgnoreCase(r.getTxType())) return "TRF01";
        if ("INCOME".equalsIgnoreCase(r.getTxType()) && "SALARY".equalsIgnoreCase(r.getSubtype())) return "INC01";
        if ("INVESTMENT".equalsIgnoreCase(r.getTxType())) return "SIP".equalsIgnoreCase(r.getSubtype()) ? "I02" : "I01";
        return null;
    }
}
