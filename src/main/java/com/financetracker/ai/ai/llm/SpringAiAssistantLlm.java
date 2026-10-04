package com.financetracker.ai.ai.llm;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Default assistant LLM: the local model served by Ollama and reached
 * through Spring AI (spring.ai.ollama.*). Selected when
 * {@code app.ai.provider=ollama} (the default).
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "ollama", matchIfMissing = true)
public class SpringAiAssistantLlm implements AssistantLlm {

    private final ObjectProvider<ChatClient.Builder> chatClientBuilder;

    public SpringAiAssistantLlm(ObjectProvider<ChatClient.Builder> chatClientBuilder) {
        this.chatClientBuilder = chatClientBuilder;
    }

    @Override
    public boolean isAvailable() {
        return chatClientBuilder.getIfAvailable() != null;
    }

    @Override
    public String chat(String userPrompt) {
        return chat(null, userPrompt);
    }

    @Override
    public String chat(String systemPrompt, String userPrompt) {
        ChatClient.Builder builder = chatClientBuilder.getIfAvailable();
        if (builder == null) {
            return null;
        }
        try {
            ChatClient.ChatClientRequestSpec request = builder.build().prompt().user(userPrompt);
            if (systemPrompt != null && !systemPrompt.isBlank()) {
                request = request.system(systemPrompt);
            }
            return request.call().content();
        } catch (Exception exception) {
            log.warn("Spring AI chat call failed", exception);
            return null;
        }
    }
}
