package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Handles Google OAuth2 authorization URLs, single-use state validation,
 * code-for-token exchange, and token revocation outside DB transactions.
 */
@Slf4j
@Component
public class GoogleOAuthClient {

    private static final long STATE_TTL_SECONDS = 600;

    private final ObjectMapper objectMapper;
    private final Map<String, StateEntry> pendingStates = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private record StateEntry(String personId, Instant expiresAt) {}

    public record TokenExchangeResult(String email, String accessToken, String refreshToken) {}

    public GoogleOAuthClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public String buildAuthUrl(String clientId, String redirectUri, String personId) {
        Instant now = Instant.now();
        pendingStates.entrySet().removeIf(e -> now.isAfter(e.getValue().expiresAt()));
        if (pendingStates.size() >= 500) {
            pendingStates.clear();
        }
        byte[] buf = new byte[24];
        random.nextBytes(buf);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
        pendingStates.put(state, new StateEntry(personId, now.plusSeconds(STATE_TTL_SECONDS)));

        String scopes = "https://www.googleapis.com/auth/gmail.readonly";
        return "https://accounts.google.com/o/oauth2/v2/auth?client_id="
                + URLEncoder.encode(clientId, StandardCharsets.UTF_8)
                + "&redirect_uri=" + URLEncoder.encode(redirectUri, StandardCharsets.UTF_8)
                + "&response_type=code&scope=" + URLEncoder.encode(scopes, StandardCharsets.UTF_8)
                + "&state=" + URLEncoder.encode(state, StandardCharsets.UTF_8)
                + "&access_type=offline&prompt=consent";
    }

    public String validateAndConsumeState(String state) {
        if (state == null || state.isBlank()) {
            throw new IllegalArgumentException("Missing OAuth state parameter");
        }
        StateEntry entry = pendingStates.remove(state);
        if (entry == null || Instant.now().isAfter(entry.expiresAt())) {
            throw new IllegalStateException("Invalid or expired OAuth state parameter");
        }
        return entry.personId();
    }

    public TokenExchangeResult exchangeCode(
            String code, String clientId, String clientSecret, String redirectUri) {
        try {
            String form = "code=" + URLEncoder.encode(code, StandardCharsets.UTF_8)
                    + "&client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8)
                    + "&client_secret=" + URLEncoder.encode(clientSecret, StandardCharsets.UTF_8)
                    + "&redirect_uri=" + URLEncoder.encode(redirectUri, StandardCharsets.UTF_8)
                    + "&grant_type=authorization_code";

            HttpRequest tokenRequest = HttpRequest.newBuilder()
                    .uri(URI.create("https://oauth2.googleapis.com/token"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();

            HttpResponse<String> tokenResponse =
                    httpClient.send(tokenRequest, HttpResponse.BodyHandlers.ofString());
            if (tokenResponse.statusCode() != 200) {
                throw new IllegalStateException(
                        "Google OAuth token exchange failed (HTTP " + tokenResponse.statusCode() + ")");
            }

            JsonNode tokenJson = objectMapper.readTree(tokenResponse.body());
            String accessToken = tokenJson.path("access_token").asText();
            String refreshToken = tokenJson.path("refresh_token").asText();

            HttpRequest userRequest = HttpRequest.newBuilder()
                    .uri(URI.create("https://gmail.googleapis.com/gmail/v1/users/me/profile"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Authorization", "Bearer " + accessToken)
                    .GET()
                    .build();
            HttpResponse<String> userResponse =
                    httpClient.send(userRequest, HttpResponse.BodyHandlers.ofString());
            if (userResponse.statusCode() != 200) {
                throw new IllegalStateException(
                        "Failed to fetch Gmail profile (HTTP " + userResponse.statusCode() + ")");
            }
            String email = objectMapper.readTree(userResponse.body()).path("emailAddress").asText("");
            if (email.isBlank()) {
                throw new IllegalStateException("Gmail profile missing emailAddress");
            }
            return new TokenExchangeResult(email, accessToken, refreshToken);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Gmail OAuth exchange error: " + e.getMessage(), e);
        }
    }

    public void revokeBestEffort(String token) {
        if (token == null || token.isBlank()) return;
        try {
            String body = "token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
            httpClient.send(
                    HttpRequest.newBuilder()
                            .uri(URI.create("https://oauth2.googleapis.com/revoke"))
                            .timeout(Duration.ofSeconds(10))
                            .header("Content-Type", "application/x-www-form-urlencoded")
                            .POST(HttpRequest.BodyPublishers.ofString(body))
                            .build(),
                    HttpResponse.BodyHandlers.discarding());
        } catch (Exception ignored) {
            log.debug("Google token revocation skipped or failed during disconnect");
        }
    }
}
