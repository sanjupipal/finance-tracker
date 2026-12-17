package com.financetracker.ai.ai.openrouter;

import com.financetracker.ai.ai.llm.AssistantLlm;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "openrouter", matchIfMissing = true)
public class OpenRouterAssistantLlm implements AssistantLlm {

    private final OpenRouterApiClient apiClient;

    public OpenRouterAssistantLlm(OpenRouterApiClient apiClient) {
        this.apiClient = apiClient;
    }

    @Override
    public boolean isAvailable() {
        try {
            return apiClient.health();
        } catch (Exception e) {
            log.debug("OpenRouter API not available", e);
            return false;
        }
    }

    @Override
    public String chat(String userPrompt) {
        return chat(null, userPrompt);
    }

    @Override
    public String chat(String systemPrompt, String userPrompt) {
        try {
            return apiClient.chat(systemPrompt, userPrompt);
        } catch (Exception e) {
            log.warn("OpenRouter assistant chat failed", e);
            return null;
        }
    }
}
