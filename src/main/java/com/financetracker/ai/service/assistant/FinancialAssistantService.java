package com.financetracker.ai.service.assistant;

import com.financetracker.ai.ai.assistant.AssistantService;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

/**
 * Server-side financial assistant behind the floating widget.
 * Deterministic path first (AssistantService -> FinanceEngine BigDecimal tools);
 * Spring AI ChatClient with registered tools is used opportunistically when
 * a live model is configured, otherwise the deterministic answer is returned.
 * Credentials never leave the server.
 */
@Slf4j
@Service
public class FinancialAssistantService {

    private static final String SYSTEM = """
        You are the Finance Tracker AI Assistant.
        You help households track spending, investments, down-payment goals, and income.
        Always use registered tools to fetch actual financial figures.
        Never calculate spending, balances, or totals yourself.
        Keep floating widget answers concise, clear, and action-oriented.
        """;

    private final AssistantService deterministic;
    private final ObjectProvider<ChatClient.Builder> chatClientBuilder;
    private final Map<String, String> conversations = new ConcurrentHashMap<>();

    public FinancialAssistantService(AssistantService deterministic,
            ObjectProvider<ChatClient.Builder> chatClientBuilder) {
        this.deterministic = deterministic;
        this.chatClientBuilder = chatClientBuilder;
    }

    public String processUserQuery(String prompt, String conversationId) {
        String cid = (conversationId == null || conversationId.isBlank())
            ? UUID.randomUUID().toString() : conversationId;
        conversations.putIfAbsent(cid, cid);
        // Deterministic tool-backed answer (never lets the model do arithmetic)
        String base = deterministic.ask(prompt);
        // Opportunistic AI enhancement when a real key is configured
        ChatClient.Builder builder = chatClientBuilder.getIfAvailable();
        if (builder == null) return base;
        try {
            String content = builder.build().prompt()
                .system(SYSTEM)
                .user("Context from finance tools: " + base + "\nUser question: " + prompt)
                .call().content();
            return (content == null || content.isBlank()) ? base : content;
        } catch (Exception e) {
            return base;
        }
    }
}
