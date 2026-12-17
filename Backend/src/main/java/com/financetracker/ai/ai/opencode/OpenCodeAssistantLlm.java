package com.financetracker.ai.ai.opencode;

import com.financetracker.ai.ai.llm.AssistantLlm;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Assistant LLM backed by the OpenCode server API
 * (opencode serve). Selected when
 * {@code app.ai.provider=opencode}.
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "opencode")
public class OpenCodeAssistantLlm implements AssistantLlm {

    private final OpenCodeApiClient apiClient;

    public OpenCodeAssistantLlm(OpenCodeApiClient apiClient) {
        this.apiClient = apiClient;
    }

    @Override
    public boolean isAvailable() {
        try {
            return apiClient.health();
        } catch (Exception exception) {
            log.debug("OpenCode server is not reachable", exception);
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
        } catch (Exception exception) {
            log.warn("OpenCode API chat call failed", exception);
            return null;
        }
    }
}
