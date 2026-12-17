package com.financetracker.ai.ingestion.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.domain.entity.StatementImport;
import com.financetracker.ai.domain.entity.StatementImportRow;
import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementDetailDto;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementRowDto;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementSummaryDto;
import com.financetracker.ai.ingestion.validation.ValidationReport;
import java.util.List;
import java.util.UUID;

/** Pure entity <-> canonical <-> DTO mapper for staged statement ingestion. */
final class StatementMapper {

    private static final ObjectMapper JSON = new ObjectMapper();

    private StatementMapper() {}

    static StatementImport toImportEntity(
            String id, StatementMetadata m, String accId, String pId, ValidationReport rep) {
        StatementImport e = new StatementImport();
        e.setId(id); e.setFileName(m.getFileName()); e.setFileSize(m.getFileSize()); e.setFileSha256(m.getFileSha256());
        e.setDetectedFormat(m.getFormat().name()); e.setStatementCategory(m.getStatementKind().name());
        e.setDetectedBank(m.getBankName()); e.setAccountHint(m.getAccountHint()); e.setCurrency(m.getCurrency());
        e.setPeriodStart(m.getPeriodStart()); e.setPeriodEnd(m.getPeriodEnd()); e.setPageCount(m.getPageCount());
        e.setValidationStatus(rep.status()); e.setParserVersion(m.getParserVersion());
        e.setTargetAccountId(accId); e.setTargetPersonId(pId);
        e.setOpeningBalance(m.getOpeningBalance() != null ? m.getOpeningBalance() : m.getPreviousBalance());
        e.setClosingBalance(m.getClosingBalance()); e.setTotalDebits(rep.computedDebits()); e.setTotalCredits(rep.computedCredits());
        e.setTotalDue(m.getTotalAmountDue()); e.setMinDue(m.getMinimumAmountDue()); e.setDueDate(m.getPaymentDueDate());
        e.setValidationJson(serializeReport(rep));
        return e;
    }

    static StatementImportRow toRowEntity(String impId, CanonicalStatementRow r) {
        StatementImportRow e = new StatementImportRow();
        e.setId(UUID.randomUUID().toString()); e.setStatementImportId(impId); e.setRowIndex(r.getRowIndex());
        e.setSourcePage(r.getSourcePage()); e.setSourceRow(r.getSourceRow()); e.setExtractionMethod(r.getExtractionMethod());
        e.setRawLine(r.getRawLine()); e.setTxDate(r.getTxDateIso()); e.setValueDate(r.getValueDate()); e.setPostingDate(r.getPostingDate());
        e.setDescription(r.getDescription()); e.setMerchant(r.getMerchant()); e.setReferenceId(r.getReferenceNumber());
        e.setUtrNumber(r.getUtrNumber()); e.setUpiTxId(r.getUpiTransactionId()); e.setChequeNumber(r.getChequeNumber());
        e.setDebitAmount(r.getDebitAmount()); e.setCreditAmount(r.getCreditAmount()); e.setAmount(r.getAmount());
        e.setCurrency(r.getCurrency()); e.setDirection(r.getDirection()); e.setRunningBalance(r.getRunningBalance());
        e.setTxType(r.getTxType()); e.setSubtype(r.getSubtype()); e.setPaymentMethod(r.getPaymentChannel());
        e.setCategoryId(r.getCategoryId()); e.setCardLast4(r.getCardIdentifier()); e.setConfidence(r.getConfidence());
        e.setDuplicateClass(r.getDuplicateClass()); e.setDuplicateMatchTxId(r.getDuplicateMatchTxId());
        e.setRowStatus(r.getValidationStatus()); e.setValidationNotes(r.getValidationNotes());
        e.setIncluded(r.isIncluded()); e.setTxFingerprint(r.getTxFingerprint());
        return e;
    }

    static CanonicalStatementRow toCanonical(StatementImportRow e, StatementImport imp) {
        CanonicalStatementRow r = new CanonicalStatementRow();
        r.setRowIndex(e.getRowIndex()); r.setTxDateIso(e.getTxDate());
        r.setTxDate(FinancialDateParser.parseDateTime(e.getTxDate(), true, imp.getPeriodStart(), imp.getPeriodEnd(), false));
        r.setDescription(e.getDescription()); r.setMerchant(e.getMerchant()); r.setReferenceNumber(e.getReferenceId());
        r.setUtrNumber(e.getUtrNumber()); r.setUpiTransactionId(e.getUpiTxId());
        r.setAmount(e.getAmount()); r.setCurrency(e.getCurrency()); r.setDirection(e.getDirection());
        r.setRunningBalance(e.getRunningBalance()); r.setTxType(e.getTxType()); r.setSubtype(e.getSubtype());
        r.setConfidence(e.getConfidence()); r.setValidationStatus(e.getRowStatus());
        r.setValidationNotes(e.getValidationNotes()); r.setDuplicateClass(e.getDuplicateClass());
        r.setDuplicateMatchTxId(e.getDuplicateMatchTxId()); r.setIncluded(e.isIncluded()); r.setTxFingerprint(e.getTxFingerprint());
        return r;
    }

    static void applyCanonicalValidation(StatementImportRow e, CanonicalStatementRow r) {
        e.setDuplicateClass(r.getDuplicateClass()); e.setDuplicateMatchTxId(r.getDuplicateMatchTxId());
        e.setTxFingerprint(r.getTxFingerprint()); e.setRowStatus(r.getValidationStatus());
        e.setValidationNotes(r.getValidationNotes()); e.setIncluded(r.isIncluded());
    }

    static String serializeReport(ValidationReport rep) {
        try { return JSON.writeValueAsString(rep); } catch (Exception e) { return "{}"; }
    }

    static ValidationReport deserializeReport(StatementImport imp) {
        try {
            if (imp.getValidationJson() != null && !imp.getValidationJson().isBlank()) {
                return JSON.readValue(imp.getValidationJson(), ValidationReport.class);
            }
        } catch (Exception ignored) { /* fallback */ }
        return null;
    }

    static StatementSummaryDto toSummaryDto(StatementImport e, ValidationReport rep) {
        return new StatementSummaryDto(e.getId(), e.getFileName(), e.getFileSize(), e.getDetectedFormat(),
                e.getStatementCategory(), e.getDetectedBank(), e.getAccountHint(), e.getCurrency(),
                e.getPeriodStart(), e.getPeriodEnd(), e.getPageCount(), e.getStatus(), e.getValidationStatus(),
                e.getParserVersion(), e.getTargetAccountId(), e.getTargetPersonId(), e.getImportBatchId(), e.getCreatedAt(), rep);
    }

    static StatementDetailDto toDetailDto(StatementImport e, List<StatementImportRow> rows, ValidationReport rep) {
        List<StatementRowDto> dtoRows = rows.stream().map(r -> new StatementRowDto(
                r.getId(), r.getRowIndex(), r.getSourcePage(), r.getSourceRow(), r.getExtractionMethod(),
                r.getRawLine(), r.getTxDate(), r.getValueDate(), r.getPostingDate(), r.getDescription(),
                r.getMerchant(), r.getReferenceId(), r.getUtrNumber(), r.getUpiTxId(), r.getChequeNumber(),
                r.getDebitAmount(), r.getCreditAmount(), r.getAmount(), r.getCurrency(), r.getDirection(),
                r.getRunningBalance(), r.getTxType(), r.getSubtype(), r.getPaymentMethod(), r.getCategoryId(),
                r.getCardLast4(), r.getConfidence(), r.getDuplicateClass(), r.getDuplicateMatchTxId(),
                r.getRowStatus(), r.getValidationNotes(), r.isIncluded(), r.getPersistedTxId())).toList();
        return new StatementDetailDto(toSummaryDto(e, rep), dtoRows);
    }
}
