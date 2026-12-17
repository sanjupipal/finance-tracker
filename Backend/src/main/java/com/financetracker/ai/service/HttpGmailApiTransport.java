package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.ThreadLocalRandom;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Resilient HTTP transport for Gmail REST v1 API:
 * bounded connect/read timeouts, exponential backoff + jitter on 429/500/503,
 * Honor Retry-After header, and clean 404 / 401 distinction.
 */
@Slf4j
@Component
public class HttpGmailApiTransport implements GmailApiTransport {

    private static final String GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";
    private static final int MAX_RETRIES = 3;
    private static final long BASE_BACKOFF_MS = 400L;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Override
    public JsonNode getJsonWithRetry(String url, String accessToken) {
        return executeGet(url, accessToken, false);
    }

    @Override
    public JsonNode getJsonAllow404(String url, String accessToken) {
        return executeGet(url, accessToken, true);
    }

    @Override
    public byte[] getAttachmentBytes(String accessToken, String messageId, String attachmentId) {
        String encMsg = URLEncoder.encode(messageId, StandardCharsets.UTF_8);
        String encAtt = URLEncoder.encode(attachmentId, StandardCharsets.UTF_8);
        String url = GMAIL_BASE + "/messages/" + encMsg + "/attachments/" + encAtt;
        JsonNode json = executeGet(url, accessToken, false);
        if (json == null || json.isMissingNode()) {
            return new byte[0];
        }
        return MimeEmailExtractor.decodeBase64Url(json.path("data").asText(""));
    }

    private JsonNode executeGet(String url, String accessToken, boolean staleOn404) {
        int attempt = 0;
        while (true) {
            try {
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .timeout(Duration.ofSeconds(30))
                        .header("Authorization", "Bearer " + accessToken)
                        .GET()
                        .build();
                HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
                int status = resp.statusCode();
                if (status == 401) {
                    throw new UnauthorizedGmailException("Gmail API returned HTTP 401 Unauthorized");
                }
                if (status == 404) {
                    if (staleOn404) {
                        throw new StaleHistoryException("Gmail API returned HTTP 404 stale history cursor");
                    }
                    return null;
                }
                if ((status == 429 || status == 500 || status == 503) && attempt < MAX_RETRIES) {
                    attempt++;
                    long delayMs = computeBackoffMs(attempt, resp.headers().firstValue("Retry-After").orElse(null));
                    log.warn("Gmail API HTTP {} retry {}/{} after {}ms", status, attempt, MAX_RETRIES, delayMs);
                    sleepBackoff(delayMs);
                    continue;
                }
                if (status >= 200 && status < 300) {
                    return mapper.readTree(resp.body());
                }
                throw new IllegalStateException("Gmail API HTTP " + status);
            } catch (UnauthorizedGmailException | StaleHistoryException e) {
                throw e;
            } catch (Exception e) {
                if (attempt < MAX_RETRIES) {
                    attempt++;
                    long delayMs = computeBackoffMs(attempt, null);
                    log.warn("Gmail transport error retry {}/{}: {}", attempt, MAX_RETRIES, e.getMessage());
                    sleepBackoff(delayMs);
                    continue;
                }
                throw new IllegalStateException("Gmail request failed after retries", e);
            }
        }
    }

    static long computeBackoffMs(int attempt, String retryAfterHeader) {
        if (retryAfterHeader != null && !retryAfterHeader.isBlank()) {
            try {
                long secs = Long.parseLong(retryAfterHeader.trim());
                return Math.min(Math.max(secs * 1000L, 250L), 15000L);
            } catch (NumberFormatException ignored) { /* fallback to jitter */ }
        }
        long exp = BASE_BACKOFF_MS * (1L << Math.min(attempt, 5));
        long jitter = ThreadLocalRandom.current().nextLong(50L, 250L);
        return Math.min(exp + jitter, 15000L);
    }

    private static void sleepBackoff(long delayMs) {
        try {
            Thread.sleep(delayMs);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }
}
