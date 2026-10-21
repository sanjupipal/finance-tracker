package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class GmailSyncService {
    private final MailboxConnectionRepository connectionRepo;
    private final ObjectMapper objectMapper;

    public GmailSyncService(MailboxConnectionRepository connectionRepo, ObjectMapper objectMapper) {
        this.connectionRepo = connectionRepo;
        this.objectMapper = objectMapper;
    }

    public record GmailMessageSummary(String id, String threadId) {}
    public record GmailMessageDetail(String id, String subject, String from, String snippet, String bodyText) {}

    public List<GmailMessageSummary> listMessages(MailboxConnection conn, String query, String clientId, String clientSecret) {
        var allMessages = new java.util.ArrayList<GmailMessageSummary>();
        var seenIds = new java.util.HashSet<String>();
        try {
            HttpClient client = HttpClient.newHttpClient();
            String encodedQuery = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String pageToken = null;
            int maxResults = 500; // Gmail supports up to 500 per page

            do {
                StringBuilder urlBuilder = new StringBuilder("https://gmail.googleapis.com/gmail/v1/users/me/messages?q=")
                        .append(encodedQuery)
                        .append("&maxResults=").append(maxResults);
                if (pageToken != null && !pageToken.isBlank()) {
                    urlBuilder.append("&pageToken=").append(URLEncoder.encode(pageToken, StandardCharsets.UTF_8));
                }

                HttpResponse<String> resp = callApi(client, conn, urlBuilder.toString(), clientId, clientSecret);
                if (resp.statusCode() != 200) {
                    log.warn("Gmail list messages returned status code: {}", resp.statusCode());
                    break;
                }

                JsonNode root = objectMapper.readTree(resp.body());
                JsonNode messages = root.path("messages");
                if (messages.isArray()) {
                    for (JsonNode m : messages) {
                        String id = m.path("id").asText();
                        String threadId = m.path("threadId").asText();
                        if (id != null && !id.isBlank() && seenIds.add(id)) {
                            allMessages.add(new GmailMessageSummary(id, threadId));
                        }
                    }
                }

                pageToken = root.has("nextPageToken") ? root.path("nextPageToken").asText(null) : null;
            } while (pageToken != null && !pageToken.isBlank());

        } catch (Exception e) {
            log.error("Error listing Gmail messages with pagination", e);
        }
        return allMessages;
    }

    public Optional<GmailMessageDetail> getMessageDetail(MailboxConnection conn, String msgId, String clientId, String clientSecret) {
        try {
            HttpClient client = HttpClient.newHttpClient();
            String url = "https://gmail.googleapis.com/gmail/v1/users/me/messages/" + msgId;
            HttpResponse<String> resp = callApi(client, conn, url, clientId, clientSecret);
            if (resp.statusCode() == 200) {
                JsonNode msgJson = objectMapper.readTree(resp.body());
                String snippet = msgJson.path("snippet").asText("");
                String subject = extractHeader(msgJson, "Subject");
                String from = extractHeader(msgJson, "From");
                String bodyText = extractMessageBody(msgJson);
                return Optional.of(new GmailMessageDetail(msgId, subject, from, snippet, bodyText));
            }
        } catch (Exception e) {
            log.error("Error fetching message detail for id: {}", msgId, e);
        }
        return Optional.empty();
    }

    public Map<String, Object> performSimulationSync(String prov, MailboxConnection conn,
                                                   FinancialSourceDocumentRepository documentRepo,
                                                   ImportService importService) {
        String msgId1 = "msg_" + System.currentTimeMillis() + "_1";
        String msgId2 = "msg_" + System.currentTimeMillis() + "_2";

        var doc1 = new FinancialSourceDocument(
            UUID.randomUUID().toString(), prov, msgId1, "EMAIL_STATEMENT", "2026-10", "PROCESSED",
            "{\"institution\": \"HDFC Bank\", \"card\": \"XXXX 4092\", \"amount\": 1450.00, \"merchant\": \"Amazon India\"}", null
        );
        var doc2 = new FinancialSourceDocument(
            UUID.randomUUID().toString(), prov, msgId2, "EMAIL_ALERT", "2026-10", "PROCESSED",
            "{\"institution\": \"ICICI Bank\", \"card\": \"XXXX 8812\", \"amount\": 650.00, \"merchant\": \"Swiggy\"}", null
        );
        documentRepo.save(doc1);
        documentRepo.save(doc2);

        String rawSms1 = "HDFC Bank Card ending 4092 debited INR 1,450.00 on 21-Oct-26 at Amazon India. Avail Lmt: 50,000";
        String rawSms2 = "ICICI Bank a/c XX8812 debited INR 650.00 on 21-Oct-26 by Swiggy UPI Ref 123456";
        importService.importMessages("GMAIL_SYNC", List.of(rawSms1, rawSms2));

        return Map.of(
            "status", "SUCCESS",
            "messagesDiscovered", 2,
            "messagesProcessed", 2,
            "messagesSkipped", 0,
            "statementsProcessed", 2,
            "lastSyncTime", conn.getLastSyncTime() != null ? conn.getLastSyncTime().toString() : LocalDateTime.now().toString()
        );
    }

    private HttpResponse<String> callApi(HttpClient client, MailboxConnection conn, String urlString, String clientId, String clientSecret) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(urlString))
                .header("Authorization", "Bearer " + conn.getAccessToken())
                .GET()
                .build();
        HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() == 401) {
            String newAccessToken = refreshAccessToken(conn, clientId, clientSecret);
            HttpRequest retryReq = HttpRequest.newBuilder()
                    .uri(URI.create(urlString))
                    .header("Authorization", "Bearer " + newAccessToken)
                    .GET()
                    .build();
            resp = client.send(retryReq, HttpResponse.BodyHandlers.ofString());
        }
        return resp;
    }

    public String refreshAccessToken(MailboxConnection conn, String clientId, String clientSecret) {
        if (conn.getRefreshToken() == null || conn.getRefreshToken().isBlank()) {
            throw new IllegalStateException("Refresh token is missing or blank for Gmail connection");
        }
        try {
            HttpClient client = HttpClient.newHttpClient();
            String form = "client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8) +
                          "&client_secret=" + URLEncoder.encode(clientSecret, StandardCharsets.UTF_8) +
                          "&refresh_token=" + URLEncoder.encode(conn.getRefreshToken(), StandardCharsets.UTF_8) +
                          "&grant_type=refresh_token";
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://oauth2.googleapis.com/token"))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200) {
                JsonNode json = objectMapper.readTree(resp.body());
                String newAccessToken = json.path("access_token").asText();
                if (newAccessToken != null && !newAccessToken.isBlank()) {
                    conn.setAccessToken(newAccessToken);
                    connectionRepo.save(conn);
                    return newAccessToken;
                }
            }
        } catch (Exception e) {
            log.error("Error refreshing access token", e);
        }
        throw new IllegalStateException("Failed to refresh Gmail access token");
    }

    private String extractHeader(JsonNode msgJson, String headerName) {
        JsonNode headers = msgJson.path("payload").path("headers");
        if (headers.isArray()) {
            for (JsonNode h : headers) {
                if (headerName.equalsIgnoreCase(h.path("name").asText())) {
                    return h.path("value").asText("");
                }
            }
        }
        return "";
    }

    private String extractMessageBody(JsonNode msgJson) {
        JsonNode payload = msgJson.path("payload");
        JsonNode bodyData = payload.path("body").path("data");
        if (!bodyData.isMissingNode() && !bodyData.asText().isBlank()) {
            return decodeBase64Url(bodyData.asText());
        }
        JsonNode parts = payload.path("parts");
        if (parts.isArray()) {
            for (JsonNode part : parts) {
                String mimeType = part.path("mimeType").asText("");
                JsonNode partData = part.path("body").path("data");
                if (!partData.isMissingNode() && !partData.asText().isBlank()) {
                    String decoded = decodeBase64Url(partData.asText());
                    if ("text/plain".equalsIgnoreCase(mimeType)) {
                        return decoded;
                    } else if ("text/html".equalsIgnoreCase(mimeType)) {
                        return decoded.replaceAll("<[^>]*>", " ");
                    }
                }
            }
        }
        return msgJson.path("snippet").asText("");
    }

    private String decodeBase64Url(String data) {
        try {
            return new String(Base64.getUrlDecoder().decode(data), StandardCharsets.UTF_8);
        } catch (Exception e) {
            try {
                return new String(Base64.getDecoder().decode(data), StandardCharsets.UTF_8);
            } catch (Exception ex) {
                return data;
            }
        }
    }
}
