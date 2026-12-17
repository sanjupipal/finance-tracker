package com.financetracker.ai.ai.opencode;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/**
 * Client for the OpenCode server API (opencode serve, default
 * port 4096). Sends each assistant prompt as a message on a
 * short-lived session and extracts the assistant text parts.
 * Selected when {@code app.ai.provider=opencode}.
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "app.ai.provider", havingValue = "opencode")
public class OpenCodeApiClient {

    private final RestClient restClient;
    private final String model;
    private final boolean toolsEnabled;
    private volatile Map<String, Boolean> disabledTools;

    @Autowired
    public OpenCodeApiClient(
            @Value("${app.ai.opencode.base-url}") String baseUrl,
            @Value("${app.ai.opencode.model:}") String model,
            @Value("${app.ai.opencode.username:opencode}") String username,
            @Value("${app.ai.opencode.password:}") String password,
            @Value("${app.ai.opencode.connect-timeout-seconds:5}") int connectTimeoutSeconds,
            @Value("${app.ai.opencode.read-timeout-seconds:120}") int readTimeoutSeconds,
            @Value("${app.ai.opencode.tools-enabled:false}") boolean toolsEnabled) {
        this(baseUrl, model, username, password,
                connectTimeoutSeconds, readTimeoutSeconds,
                toolsEnabled, null);
    }

    OpenCodeApiClient(
            String baseUrl,
            String model,
            String username,
            String password,
            int connectTimeoutSeconds,
            int readTimeoutSeconds,
            boolean toolsEnabled,
            ClientHttpRequestFactory requestFactory) {

        this.model = model;
        this.toolsEnabled = toolsEnabled;
        ClientHttpRequestFactory factory = requestFactory;
        if (factory == null) {
            SimpleClientHttpRequestFactory simpleFactory =
                    new SimpleClientHttpRequestFactory();
            simpleFactory.setConnectTimeout(
                    Duration.ofSeconds(connectTimeoutSeconds));
            simpleFactory.setReadTimeout(
                    Duration.ofSeconds(readTimeoutSeconds));
            factory = simpleFactory;
        }
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .requestInterceptor((request, body, execution) -> {
                    if (password != null && !password.isBlank()) {
                        request.getHeaders().setBasicAuth(username, password);
                    }
                    return execution.execute(request, body);
                })
                .build();
    }

    public boolean health() {
        HealthResponse response = restClient.get()
                .uri("/global/health")
                .retrieve()
                .body(HealthResponse.class);
        return response != null && response.healthy();
    }

    /**
     * Runs one prompt through the OpenCode server and returns the
     * assistant text. A fresh session is created per call and
     * deleted afterwards, so no state leaks between calls.
     *
     * @return the assistant text, or {@code null} when the server
     *         reports an error or returns no text parts
     */
    public String chat(String systemPrompt, String userPrompt) {
        String sessionId = createSession();
        try {
            return sendMessage(sessionId, systemPrompt, userPrompt);
        } finally {
            deleteSession(sessionId);
        }
    }

    private String createSession() {
        SessionResponse response = restClient.post()
                .uri("/session")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of())
                .retrieve()
                .body(SessionResponse.class);
        if (response == null || response.id() == null) {
            throw new IllegalStateException("OpenCode server returned no session id");
        }
        return response.id();
    }

    private String sendMessage(String sessionId, String systemPrompt, String userPrompt) {
        MessageRequest request = new MessageRequest(
                systemPrompt,
                parseModel(),
                toolsEnabled ? null : disabledTools(),
                List.of(new MessagePart("text", userPrompt)));

        MessageResponse response = restClient.post()
                .uri("/session/{id}/message", sessionId)
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(MessageResponse.class);

        if (response == null) {
            return null;
        }
        if (response.info() != null && response.info().error() != null) {
            log.warn("OpenCode server error: {}", response.info().error().message());
            return null;
        }
        StringBuilder text = new StringBuilder();
        if (response.parts() != null) {
            for (MessagePart part : response.parts()) {
                if ("text".equals(part.type()) && part.text() != null) {
                    text.append(part.text());
                }
            }
        }
        return text.isEmpty() ? null : text.toString();
    }

    private void deleteSession(String sessionId) {
        try {
            restClient.delete()
                    .uri("/session/{id}", sessionId)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception exception) {
            log.debug("Failed to delete OpenCode session {}", sessionId, exception);
        }
    }

    /**
     * The finance assistant is read-only, so every tool the
     * OpenCode server exposes (bash, edit, write, ...) is
     * disabled per request. The tool list is fetched once
     * from the server; older servers fall back to a static
     * list.
     */
    private Map<String, Boolean> disabledTools() {
        Map<String, Boolean> cached = disabledTools;
        if (cached == null) {
            synchronized (this) {
                cached = disabledTools;
                if (cached == null) {
                    cached = resolveDisabledTools();
                    disabledTools = cached;
                }
            }
        }
        return cached;
    }

    private Map<String, Boolean> resolveDisabledTools() {
        try {
            String[] ids = restClient.get()
                    .uri("/experimental/tool/ids")
                    .retrieve()
                    .body(String[].class);
            if (ids != null) {
                Map<String, Boolean> map = new LinkedHashMap<>();
                for (String id : ids) {
                    if (id != null && !id.isBlank()
                            && !"invalid".equals(id)) {
                        map.put(id, Boolean.FALSE);
                    }
                }
                if (!map.isEmpty()) {
                    return map;
                }
            }
        } catch (Exception exception) {
            log.debug("Could not list OpenCode tool ids", exception);
        }
        return Map.of(
                "bash", Boolean.FALSE,
                "read", Boolean.FALSE,
                "glob", Boolean.FALSE,
                "grep", Boolean.FALSE,
                "edit", Boolean.FALSE,
                "write", Boolean.FALSE,
                "task", Boolean.FALSE,
                "webfetch", Boolean.FALSE,
                "websearch", Boolean.FALSE,
                "apply_patch", Boolean.FALSE
        );
    }

    /**
     * The configured model is in OpenCode's
     * {@code provider/model} form (for example
     * {@code ollama/qwen:latest}).
     */
    private ModelRef parseModel() {
        if (model == null || model.isBlank()) {
            return null;
        }
        int slash = model.indexOf('/');
        if (slash <= 0 || slash == model.length() - 1) {
            log.warn(
                    "OpenCode model must be in 'provider/model' form,"
                            + " ignoring: {}", model);
            return null;
        }
        return new ModelRef(
                model.substring(0, slash),
                model.substring(slash + 1));
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record HealthResponse(boolean healthy) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record SessionResponse(String id) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record MessageRequest(
            String system,
            ModelRef model,
            Map<String, Boolean> tools,
            List<MessagePart> parts) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record MessagePart(@JsonProperty("type") String type, @JsonProperty("text") String text) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record MessageResponse(MessageInfo info, List<MessagePart> parts) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record MessageInfo(ErrorCode error) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ModelRef(String providerID, String modelID) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ErrorCode(String name, ErrorData data) {

        String message() {
            return data == null ? name : name + ": " + data.message();
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ErrorData(String message) {
    }
}
