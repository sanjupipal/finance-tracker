package com.financetracker.ai.ingestion.email;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ingestion.email.EmailAmountDisambiguator.AmountSelection;
import com.financetracker.ai.ingestion.email.EmailNotificationClassifier.SemanticsDecision;
import com.financetracker.ai.ingestion.email.EmailSenderClassifier.SenderInfo;
import com.financetracker.ai.ingestion.model.EconomicClass;
import com.financetracker.ai.ingestion.model.FlowDirection;
import com.financetracker.ai.rules.SmsPatterns;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Multi-stage Financial Email Intelligence Engine combining sender verification, 28-type email
 * taxonomy, context-aware multi-amount disambiguation, direction/economic separation, and
 * composite confidence gating with auditable evidence JSON.
 */
@Service
public class FinancialEmailIntelligenceEngine {

    public static final String CLASSIFICATION_VERSION = "email-intel-2.0.0";

    public record AnalyzedEmail(
            EmailNotificationType notificationType,
            FlowDirection flowDirection,
            EconomicClass economicClass,
            BigDecimal amount,
            String currency,
            String merchant,
            String institution,
            String accountHint,
            String accountType,
            String paymentMethod,
            String referenceId,
            LocalDateTime txDate,
            String datePrecision,
            String senderEmail,
            String senderDomain,
            boolean verifiedSender,
            String confidenceTier,
            BigDecimal confidenceScore,
            boolean ledgerEligible,
            String evidenceJson) {}

    private final ObjectMapper objectMapper;

    public FinancialEmailIntelligenceEngine(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public AnalyzedEmail analyze(String from, String subject, String cleanBody, LocalDateTime internalDate) {
        SenderInfo sender = EmailSenderClassifier.classify(from, subject, cleanBody);
        SemanticsDecision sem = EmailNotificationClassifier.classify(subject, cleanBody);
        AmountSelection amtSel = EmailAmountDisambiguator.disambiguate(subject, cleanBody, sem.notificationType());

        String textForPatterns = (subject != null ? subject + "\n" : "") + (cleanBody != null ? cleanBody : "");
        String merchant = SmsPatterns.extractMerchant(textForPatterns);
        if ("UNKNOWN".equalsIgnoreCase(merchant) && sem.notificationType() == EmailNotificationType.SALARY_CREDIT) {
            merchant = "Salary Credit";
        }

        Optional<String> cardHint = SmsPatterns.extractCardHint(textForPatterns);
        Optional<String> acctHint = SmsPatterns.extractAccountHint(textForPatterns);
        String accountHint = cardHint.orElseGet(() -> acctHint.orElse(null));
        String accountType = cardHint.isPresent() || sem.notificationType() == EmailNotificationType.CREDIT_CARD_PURCHASE
                ? "CREDIT_CARD" : "BANK";
        String inst = sender.institution() != null ? sender.institution() : SmsPatterns.detectInstitution(textForPatterns);
        LocalDateTime txDate = SmsPatterns.extractTxDate(textForPatterns).orElse(internalDate);
        String datePrecision = SmsPatterns.extractTxDate(textForPatterns).isPresent()
                ? "DATE_ONLY" : "SOURCE_FALLBACK";
        String refId = SmsPatterns.extractReferenceId(textForPatterns).orElse(null);
        String method = SmsPatterns.detectPaymentMethod(textForPatterns);

        boolean eligible = sem.notificationType().isLedgerTransactionEligible()
                && amtSel.selectedAmount() != null
                && amtSel.selectedAmount().compareTo(BigDecimal.ZERO) > 0
                && sem.flowDirection() != FlowDirection.UNKNOWN;

        double composite = computeComposite(sender, sem, amtSel, merchant, accountHint, eligible);
        String tier;
        if (!sem.notificationType().isLedgerTransactionEligible()) {
            tier = "IGNORED";
        } else if (eligible && composite >= 0.84) {
            tier = "HIGH";
        } else if (amtSel.selectedAmount() != null && composite >= 0.58) {
            tier = "MEDIUM";
        } else {
            tier = "LOW";
        }

        BigDecimal scoreBd = BigDecimal.valueOf(composite).setScale(4, RoundingMode.HALF_UP);
        String evidenceJson = buildEvidenceJson(sender, sem, amtSel, eligible, tier);
        return new AnalyzedEmail(
                sem.notificationType(), sem.flowDirection(), sem.economicClass(),
                amtSel.selectedAmount(), amtSel.currency(), merchant, inst,
                accountHint, accountType, method, refId, txDate, datePrecision,
                sender.emailAddress(), sender.domain(), sender.verifiedFinancialSender(),
                tier, scoreBd, eligible, evidenceJson);
    }

    private double computeComposite(
            SenderInfo sender,
            SemanticsDecision sem,
            AmountSelection amtSel,
            String merchant,
            String accountHint,
            boolean eligible) {
        if (!eligible && !sem.notificationType().isLedgerTransactionEligible()) {
            return sem.confidence();
        }
        double score = (sender.confidence() * 0.20)
                + (sem.confidence() * 0.35)
                + (amtSel.confidence() * 0.35)
                + (accountHint != null ? 0.05 : 0.0)
                + (merchant != null && !"UNKNOWN".equalsIgnoreCase(merchant) ? 0.05 : 0.0);
        if (sem.flowDirection() == FlowDirection.UNKNOWN) {
            score = Math.min(score, 0.55);
        }
        if (amtSel.selectedAmount() == null) {
            score = Math.min(score, 0.35);
        }
        return Math.min(0.99, Math.max(0.05, score));
    }

    private String buildEvidenceJson(
            SenderInfo sender,
            SemanticsDecision sem,
            AmountSelection amtSel,
            boolean eligible,
            String tier) {
        try {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("version", CLASSIFICATION_VERSION);
            map.put("notificationType", sem.notificationType().name());
            map.put("flowDirection", sem.flowDirection().name());
            map.put("economicClass", sem.economicClass().name());
            map.put("senderDomain", sender.domain());
            map.put("verifiedSender", sender.verifiedFinancialSender());
            map.put("selectedSpan", amtSel.rawSpan());
            map.put("evidenceWindow", amtSel.contextWindow());
            map.put("candidateCount", amtSel.candidates().size());
            map.put("confidenceTier", tier);
            map.put("ledgerEligible", eligible);
            return objectMapper.writeValueAsString(map);
        } catch (Exception e) {
            return "{}";
        }
    }
}
