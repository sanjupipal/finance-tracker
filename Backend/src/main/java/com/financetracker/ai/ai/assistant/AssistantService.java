package com.financetracker.ai.ai.assistant;

import com.financetracker.ai.service.assistant.FinancialAssistantService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** Facade delegating to the unified Hybrid RAG orchestrator for /assistant/ask callers. */
@Service
public class AssistantService {
    private final FinancialAssistantService assistantService;

    @Autowired
    public AssistantService(FinancialAssistantService assistantService) {
        this.assistantService = assistantService;
    }

    public FinancialAssistantService.AssistantResponse askDetailed(String question, String conversationId) {
        return assistantService.processUserQuery(question, conversationId);
    }
}
