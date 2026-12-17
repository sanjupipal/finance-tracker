package com.financetracker.ai.ai.llm;

/**
 * Abstraction over the LLM used by the assistant, the import
 * classifier and the chat widget. Implementations are selected by
 * {@code app.ai.provider} (ollama | opencode | none).
 */
public interface AssistantLlm {

    /**
     * Cheap reachability probe. Called before every chat call so the
     * assistant degrades to deterministic answers when the backing
     * model server is down.
     */
    boolean isAvailable();

    /**
     * Single-prompt chat call (no system prompt).
     *
     * @return the model answer, or {@code null} when the call failed
     */
    String chat(String userPrompt);

    /**
     * Chat call with a system prompt.
     *
     * @return the model answer, or {@code null} when the call failed
     */
    String chat(String systemPrompt, String userPrompt);
}
