package com.financetracker.ai.ai.openrouter;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Duration;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "openrouter", matchIfMissing = true)
public class OpenRouterApiClient {

    private final RestClient restClient;
    private final String model;
    private final String apiKey;

    @Autowired
    public OpenRouterApiClient(
            @Value("${app.ai.openrouter.base-url:https://openrouter.ai/api/v1}") String baseUrl,
            @Value("${app.ai.openrouter.model:google/gemini-2.5-flash-lite}") String model,
            @Value("${app.ai.openrouter.api-key:}") String apiKey,
            @Value("${app.ai.openrouter.connect-timeout-seconds:5}") int connectTimeoutSeconds,
            @Value("${app.ai.openrouter.read-timeout-seconds:60}") int readTimeoutSeconds) {
        this(baseUrl, model, apiKey, connectTimeoutSeconds, readTimeoutSeconds, null);
    }

    OpenRouterApiClient(
            String baseUrl,
            String model,
            String apiKey,
            int connectTimeoutSeconds,
            int readTimeoutSeconds,
            ClientHttpRequestFactory requestFactory) {
        this.model = model;
        this.apiKey = apiKey;

        ClientHttpRequestFactory factory = requestFactory;
        if (factory == null) {
            SimpleClientHttpRequestFactory simpleFactory = new SimpleClientHttpRequestFactory();
            simpleFactory.setConnectTimeout(Duration.ofSeconds(connectTimeoutSeconds));
            simpleFactory.setReadTimeout(Duration.ofSeconds(readTimeoutSeconds));
            factory = simpleFactory;
        }

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader("Authorization", "Bearer " + (apiKey != null ? apiKey : ""))
                .defaultHeader("HTTP-Referer", "https://financetracker.ai")
                .defaultHeader("X-Title", "Finance Tracker AI")
                .build();
    }

    public boolean health() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String chat(String systemPrompt, String userPrompt) {
        if (apiKey == null || apiKey.isBlank()) {
            log.debug("OpenRouter API key is not configured");
            return null;
        }

        List<Message> messages = new java.util.ArrayList<>();
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            messages.add(new Message("system", systemPrompt));
        }
        messages.add(new Message("user", userPrompt));

        ChatCompletionRequest request = new ChatCompletionRequest(model, messages);

        try {
            ChatCompletionResponse response = restClient.post()
                    .uri("/chat/completions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(ChatCompletionResponse.class);

            if (response != null && response.choices() != null && !response.choices().isEmpty()) {
                Choice choice = response.choices().get(0);
                if (choice != null && choice.message() != null) {
                    return choice.message().content();
                }
            }
        } catch (Exception e) {
            log.warn("OpenRouter API chat call failed", e);
        }
        return null;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record ChatCompletionRequest(
            @JsonProperty("model") String model,
            @JsonProperty("messages") List<Message> messages) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Message(
            @JsonProperty("role") String role,
            @JsonProperty("content") String content) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ChatCompletionResponse(
            @JsonProperty("choices") List<Choice> choices) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Choice(
            @JsonProperty("message") Message message) {}
}
