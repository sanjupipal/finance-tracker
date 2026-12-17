package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.SourceTransactionEvidence;
import com.financetracker.ai.domain.entity.StatementImportRow;
import com.financetracker.ai.domain.entity.Transaction;
import com.financetracker.ai.ingestion.ParsedTransactionCandidate;
import com.financetracker.ai.ingestion.model.EconomicClass;
import com.financetracker.ai.ingestion.model.FlowDirection;
import com.financetracker.ai.repository.jpa.SourceTransactionEvidenceRepository;
import com.financetracker.ai.service.TransactionIngestionWriter.CanonicalProvenance;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

/** Helper applying separated FlowDirection + EconomicClass and recording multi-source evidence links. */
public final class CanonicalTxHelper {

    private CanonicalTxHelper() {}

    public static void applyStatementRowAxes(Transaction tx, StatementImportRow r) {
        FlowDirection dir = "INFLOW".equalsIgnoreCase(r.getDirection())
                ? FlowDirection.INFLOW
                : ("OUTFLOW".equalsIgnoreCase(r.getDirection())
                        ? FlowDirection.OUTFLOW : inferDirectionFromType(tx.getType()));
        EconomicClass ec = inferEconomicFromRow(r, tx.getType());
        tx.setFlowDirection(dir.name());
        tx.setEconomicClass(ec.name());
        tx.setDebitAmount(r.getDebitAmount());
        tx.setCreditAmount(r.getCreditAmount());
        tx.setClassificationVersion("stmt-2.0.0");
    }

    private static EconomicClass inferEconomicFromRow(StatementImportRow r, String type) {
        String sub = r.getSubtype() != null ? r.getSubtype().toUpperCase() : "";
        if (sub.contains("CREDIT_CARD_PAYMENT") || "CC_PAYMENT".equalsIgnoreCase(type)) {
            return EconomicClass.CREDIT_CARD_PAYMENT;
        }
        if (sub.contains("SALARY")) return EconomicClass.INCOME;
        if (sub.contains("INTEREST_RECEIVED")) return EconomicClass.INTEREST_RECEIVED;
        if (sub.contains("CASHBACK")) return EconomicClass.CASHBACK;
        if (sub.contains("REVERSAL")) return EconomicClass.REVERSAL;
        if (sub.contains("BANK_CHARGE") || sub.contains("FEE")) return EconomicClass.BANK_CHARGE;
        if (sub.contains("TAX") || sub.contains("GST") || sub.contains("TDS")) return EconomicClass.TAX;
        if ("CASH_WITHDRAWAL".equalsIgnoreCase(type)) return EconomicClass.CASH_WITHDRAWAL;
        if ("CASH_DEPOSIT".equalsIgnoreCase(type)) return EconomicClass.CASH_DEPOSIT;
        if ("LOAN_REPAYMENT".equalsIgnoreCase(type)) return EconomicClass.LOAN_PRINCIPAL;
        return inferEconomicFromType(type);
    }

    static void applyAxes(Transaction tx, BigDecimal amt, CanonicalProvenance prov) {
        FlowDirection dir = prov != null && prov.flowDirection() != null
                ? prov.flowDirection() : inferDirectionFromType(tx.getType());
        EconomicClass ec = prov != null && prov.economicClass() != null
                ? prov.economicClass() : inferEconomicFromType(tx.getType());
        tx.setFlowDirection(dir.name());
        tx.setEconomicClass(ec.name());
        if (dir == FlowDirection.INFLOW) {
            tx.setCreditAmount(amt);
            tx.setDebitAmount(null);
        } else if (dir == FlowDirection.OUTFLOW) {
            tx.setDebitAmount(amt);
            tx.setCreditAmount(null);
        }
        if (prov != null) {
            tx.setGmailMessageId(prov.gmailMessageId());
            tx.setGmailThreadId(prov.gmailThreadId());
            tx.setAttachmentId(prov.emailAttachmentId());
            tx.setOriginalExtractionValue(prov.originalExtractionValue());
            tx.setParserVersion(prov.parserVersion());
            tx.setClassificationVersion(prov.classificationVersion());
            tx.setSourceEvidenceJson(prov.evidenceJson());
        }
    }

    static void recordEvidence(
            SourceTransactionEvidenceRepository repo,
            String txId,
            ParsedTransactionCandidate c,
            String sourceDocumentId,
            CanonicalProvenance prov) {
        if (repo == null || txId == null) return;
        SourceTransactionEvidence ev = new SourceTransactionEvidence(
                UUID.randomUUID().toString(),
                txId,
                prov != null && prov.sourceType() != null ? prov.sourceType() : "EMAIL_OR_IMPORT");
        ev.setExternalRef(c.referenceId());
        ev.setExtractedAmount(c.amount() != null ? c.amount().setScale(2, RoundingMode.HALF_UP) : null);
        ev.setSourceDocumentId(sourceDocumentId);
        ev.setConfidence(c.confidence());
        if (prov != null) {
            ev.setEmailMessageId(prov.emailMessageId());
            ev.setEmailAttachmentId(prov.emailAttachmentId());
            ev.setStatementImportId(prov.statementImportId());
            ev.setFlowDirection(prov.flowDirection() != null ? prov.flowDirection().name() : null);
            ev.setEconomicClass(prov.economicClass() != null ? prov.economicClass().name() : null);
            ev.setEvidenceSnippet(prov.evidenceSnippet());
        }
        repo.save(ev);
    }

    static FlowDirection inferDirectionFromType(String type) {
        if (type == null) return FlowDirection.UNKNOWN;
        String up = type.toUpperCase();
        if ("INCOME".equals(up) || "REFUND".equals(up)) return FlowDirection.INFLOW;
        if ("EXPENSE".equals(up) || "INVESTMENT".equals(up) || "TRANSFER".equals(up)) {
            return FlowDirection.OUTFLOW;
        }
        return FlowDirection.UNKNOWN;
    }

    static EconomicClass inferEconomicFromType(String type) {
        if (type == null) return EconomicClass.UNKNOWN;
        return switch (type.toUpperCase()) {
            case "INCOME" -> EconomicClass.INCOME;
            case "REFUND" -> EconomicClass.REFUND;
            case "INVESTMENT" -> EconomicClass.INVESTMENT;
            case "TRANSFER" -> EconomicClass.INTERNAL_TRANSFER;
            case "EXPENSE" -> EconomicClass.EXPENSE;
            default -> EconomicClass.UNKNOWN;
        };
    }
}
