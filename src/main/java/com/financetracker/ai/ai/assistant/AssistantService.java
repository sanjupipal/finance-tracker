package com.financetracker.ai.ai.assistant;

import com.financetracker.ai.domain.engine.FinanceEngine;
import com.financetracker.ai.dto.TransactionSearchRequest;
import com.financetracker.ai.service.TransactionService;
import java.math.BigDecimal;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class AssistantService {
    private final FinanceEngine engine;
    private final TransactionService txService;
    private final ObjectProvider<ChatModel> chatModel;

    public AssistantService(FinanceEngine engine, TransactionService txService, ObjectProvider<ChatModel> chatModel) {
        this.engine = engine; this.txService = txService; this.chatModel = chatModel;
    }

    public String ask(String question) {
        String q = question.toLowerCase();
        // Intent routing: deterministic tool path first
        Matcher ym = Pattern.compile("(20\\d{2})-(\\d{2})").matcher(question);
        String yearMonth = ym.find() ? ym.group(0) : java.time.LocalDate.now().toString().substring(0, 7);
        try {
            if (q.contains("categor") || q.contains("breakdown") || q.contains("spend")) {
                var rows = engine.categoryBreakdown(yearMonth);
                return "Category spend for " + yearMonth + ": " + rows;
            }
            if (q.contains("summar") || q.contains("saving") || q.contains("income") || q.contains("expense") || q.contains("total")) {
                Map<String, BigDecimal> s = engine.monthlySummary(yearMonth);
                return "Summary for " + yearMonth + ": income=" + s.get("income")
                        + ", expense=" + s.get("expense") + ", savings=" + s.get("savings")
                        + ", savingsRate=" + s.get("savingsRate") + "%";
            }
            if (q.contains("transaction") || q.contains("payment") || q.contains("zomato") || q.contains("swiggy") || q.contains("merchant")) {
                Matcher merch = Pattern.compile("(?:on|at|to|from|for)\\s+([a-zA-Z ]{3,20})").matcher(question);
                String merchant = merch.find() ? merch.group(1).trim() : null;
                var rows = txService.search(new TransactionSearchRequest(merchant, null, null, null, null, null, null, 10));
                if (rows.isEmpty()) return "No matching transactions found.";
                return "Found " + rows.size() + " transactions: " + rows;
            }
            // AI fallback for open questions
            ChatModel model = chatModel.getIfAvailable();
            if (model != null) {
                return model.call("You are a household finance assistant. Answer briefly: " + question);
            }
            return "I can answer questions about monthly summaries, category spending, and transactions. Try: 'What is my summary for 2026-09?'";
        } catch (Exception e) {
            return "Sorry, I could not process that: " + e.getMessage();
        }
    }
}
