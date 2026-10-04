package com.financetracker.ai.service.assistant;

import com.financetracker.ai.ai.assistant.AssistantService;
import com.financetracker.ai.ai.llm.AssistantLlm;
import com.financetracker.ai.ai.prompt.ConversationService;
import com.financetracker.ai.domain.entity.ChatMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
public class FinancialAssistantService {

    private static final String OUT_OF_SCOPE_RESPONSE =
            "I can only help with your household finances or financial advice.";

    private static final String INSUFFICIENT_DATA_RESPONSE =
            "I don't have enough financial data to answer that.";

    private final AssistantService deterministic;
    private final ObjectProvider<AssistantLlm> llm;
    private final ConversationService conversationService;

    public FinancialAssistantService(
            AssistantService deterministic,
            ObjectProvider<AssistantLlm> llm,
            ConversationService conversationService) {

        this.deterministic = deterministic;
        this.llm = llm;
        this.conversationService = conversationService;
    }

    public AssistantResponse processUserQuery(
            String prompt,
            String conversationId) {

        if (prompt == null || prompt.isBlank()) {
            return new AssistantResponse(
                    null,
                    OUT_OF_SCOPE_RESPONSE
            );
        }

        String userQuestion = prompt.trim();

        UUID conversationUuid =
                conversationService.getOrCreateConversation(conversationId);

        conversationService.addUserMessage(
                conversationUuid,
                userQuestion
        );

        String financialContext;

        try {
            financialContext = deterministic.ask(userQuestion);
        } catch (Exception exception) {

            log.error(
                    "Failed to retrieve financial data. conversationId={}",
                    conversationUuid,
                    exception
            );

            return new AssistantResponse(
                    conversationUuid.toString(),
                    INSUFFICIENT_DATA_RESPONSE
            );
        }

        if (financialContext == null || financialContext.isBlank()) {
            return new AssistantResponse(
                    conversationUuid.toString(),
                    INSUFFICIENT_DATA_RESPONSE
            );
        }

        AssistantLlm assistantLlm = llm.getIfAvailable();

        if (assistantLlm == null || !assistantLlm.isAvailable()) {

            conversationService.addAssistantMessage(
                    conversationUuid,
                    financialContext
            );

            return new AssistantResponse(
                    conversationUuid.toString(),
                    financialContext
            );
        }

        try {

            List<ChatMessage> history =
                    conversationService.getRecentMessages(
                            conversationUuid
                    );

            String conversationContext =
                    buildConversationContext(history);

            String userPrompt = """
                    CONVERSATION HISTORY:
                    %s

                    CURRENT FINANCIAL DATA:
                    %s

                    CURRENT USER QUESTION:
                    %s

                    IMPORTANT:
                    Use conversation history only to understand context.
                    Use CURRENT FINANCIAL DATA as the source of truth
                    for household financial figures.

                    Answer only the current financial question.
                    """.formatted(
                            conversationContext,
                            financialContext,
                            userQuestion
                    );

            String content = assistantLlm.chat(
                    AssistantPrompts.SYSTEM, userPrompt);

            String answer =
                    sanitizeAiResponse(content, financialContext);

            conversationService.addAssistantMessage(
                    conversationUuid,
                    answer
            );

            return new AssistantResponse(
                    conversationUuid.toString(),
                    answer
            );

        } catch (Exception exception) {

            log.warn(
                    "AI enhancement failed. conversationId={}",
                    conversationUuid,
                    exception
            );

            conversationService.addAssistantMessage(
                    conversationUuid,
                    financialContext
            );

            return new AssistantResponse(
                    conversationUuid.toString(),
                    financialContext
            );
        }
    }

    private String buildConversationContext(
            List<ChatMessage> messages) {

        if (messages == null || messages.isEmpty()) {
            return "No previous conversation.";
        }

        StringBuilder context = new StringBuilder();

        for (ChatMessage message : messages) {

            context
                    .append(message.getRole().name())
                    .append(": ")
                    .append(message.getContent())
                    .append("\n");
        }

        return context.toString();
    }

    private boolean isFinancialQuery(String question) {

        String normalized =
                question.toLowerCase(Locale.ROOT);

        for (String term : AssistantPrompts.FINANCIAL_TERMS) {
            if (normalized.contains(term)) {
                return true;
            }
        }

        return false;
    }

    private String sanitizeAiResponse(
            String response,
            String fallback) {

        if (response == null || response.isBlank()) {
            return fallback;
        }

        String content = response.trim();

        if (containsCode(content)) {
            log.warn(
                    "AI returned code-like content. Using deterministic response."
            );

            return fallback;
        }

        return content;
    }

    private boolean containsCode(String content) {

        return content.contains("```")
                || content.contains("public class ")
                || content.contains("private static ")
                || content.contains("import java.")
                || content.contains("import org.springframework")
                || content.contains("System.out.println(")
                || content.contains("def main(")
                || content.contains("function ")
                || content.contains("SELECT ")
                || content.contains("<html");
    }

    public record AssistantResponse(
            String conversationId,
            String answer
    ) {
    }
}