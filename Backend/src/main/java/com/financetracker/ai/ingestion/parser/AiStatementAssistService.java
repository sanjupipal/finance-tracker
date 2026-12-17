package com.financetracker.ai.ingestion.parser;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.llm.AssistantLlm;
import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialAmountParser;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Local opt-in LLM fallback for unresolved ambiguous statement lines.
 * Strictly validates every extracted date & BigDecimal amount against deterministic parsers
 * and marks AI-rescued rows as NEEDS_REVIEW (never silently auto-confirmed).
 */
@Service
public class AiStatementAssistService {

    private static final Logger log = LoggerFactory.getLogger(AiStatementAssistService.class);
    private final AssistantLlm llm;
    private final TransactionSemanticsClassifier classifier;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public AiStatementAssistService(
            ObjectProvider<AssistantLlm> llmProvider,
            TransactionSemanticsClassifier classifier) {
        this.llm = llmProvider != null ? llmProvider.getIfAvailable() : null;
        this.classifier = classifier;
    }

    public AiStatementAssistService(AssistantLlm llm, TransactionSemanticsClassifier classifier) {
        this.llm = llm;
        this.classifier = classifier;
    }

    public List<CanonicalStatementRow> rescueUnresolvedLines(
            List<String> unresolvedLines, StatementMetadata meta, boolean dayFirst) {
        if (unresolvedLines == null || unresolvedLines.isEmpty() || llm == null || !llm.isAvailable()) {
            return List.of();
        }
        StringBuilder prompt = new StringBuilder();
        prompt.append("Extract transactions as JSON array [{\"date\":\"\",\"description\":\"\",\"amount\":\"\",\"direction\":\"DEBIT|CREDIT\"}]. ")
                .append("Return [] if lines are headers/footers. Do NOT invent values.\n");
        int limit = Math.min(25, unresolvedLines.size());
        for (int i = 0; i < limit; i++) {
            prompt.append(FileValidationService.maskSensitiveText(unresolvedLines.get(i))).append('\n');
        }
        try {
            String raw = llm.chat("Financial statement line parser. Output strict JSON array only.", prompt.toString());
            if (raw == null || raw.isBlank()) return List.of();
            int start = raw.indexOf('[');
            int end = raw.lastIndexOf(']');
            if (start < 0 || end <= start) return List.of();
            JsonNode arr = objectMapper.readTree(raw.substring(start, end + 1));
            if (!arr.isArray()) return List.of();

            List<CanonicalStatementRow> rescued = new ArrayList<>();
            for (JsonNode n : arr) {
                String dateStr = n.path("date").asText("");
                String desc = n.path("description").asText("").trim();
                String amtStr = n.path("amount").asText("");
                String dir = "CREDIT".equalsIgnoreCase(n.path("direction").asText("DEBIT")) ? "CREDIT" : "DEBIT";
                var parsedAmt = FinancialAmountParser.parse(amtStr, meta.getCurrency(), false);
                LocalDateTime dt = FinancialDateParser.parseDateTime(dateStr, dayFirst, meta.getPeriodStart(), meta.getPeriodEnd(), false);
                if (!parsedAmt.valid() || desc.isBlank()) continue;

                CanonicalStatementRow row = new CanonicalStatementRow();
                row.setExtractionMethod("AI_RESCUE");
                row.setDescription(desc);
                row.setTxDate(dt);
                row.setTxDateIso(dt != null ? dt.format(FinancialDateParser.SQLITE_TS) : null);
                row.setAmount(parsedAmt.absAmount());
                row.setCurrency(parsedAmt.currency());
                row.setDirection(dir);
                if ("CREDIT".equals(dir)) row.setCreditAmount(parsedAmt.absAmount());
                else row.setDebitAmount(parsedAmt.absAmount());
                row.setBankName(meta.getBankName());
                row.setAccountIdentifier(meta.getAccountHint());
                row.setCardIdentifier(meta.getCardLast4());
                row.setAccountType(meta.getStatementKind().name());
                row.setConfidence(BigDecimal.valueOf(0.65));
                row.setValidationStatus("NEEDS_REVIEW");
                row.setValidationNotes("Extracted via local AI fallback; verify before importing.");
                classifier.classify(row, meta.getStatementKind());
                rescued.add(row);
            }
            return rescued;
        } catch (Exception ex) {
            log.debug("AI statement rescue skipped: {}", ex.getMessage());
            return List.of();
        }
    }
}
