package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor.ExtractedEmailContent;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor.GmailAttachmentRef;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Gmail REST synchronization client supporting full unbounded nextPageToken pagination (maxResults=500),
 * historyId incremental change feeds with HTTP 404 stale cursor detection, recursive MIME extraction,
 * and raw attachment downloads via users.messages.attachments.get.
 */
@Slf4j
@Service
public class GmailSyncService {

    private static final String GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";
    private static final String TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
    private static final int PAGE_SIZE = 500;
    public static final int SAFE_BATCH_SIZE = 50;
    private static final String DEFAULT_QUERY =
            "newer_than:30d (debited OR credited OR spent OR payment OR transaction "
                    + "OR bank OR card OR UPI OR IMPS OR NEFT OR RTGS OR ATM OR EMI OR NACH "
                    + "OR salary OR interest OR refund OR reversal OR statement OR invoice OR bill OR e-statement)";

    private final FinancialSourceDocumentRepository docRepo;
    private final ImportService importService;
    private final ObjectMapper objectMapper;
    private final GmailApiTransport transport;
    private final HttpClient tokenHttp = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    @Autowired
    public GmailSyncService(
            FinancialSourceDocumentRepository docRepo,
            ImportService importService,
            ObjectMapper objectMapper,
            GmailApiTransport transport) {
        this.docRepo = docRepo;
        this.importService = importService;
        this.objectMapper = objectMapper;
        this.transport = transport;
    }

    public GmailSyncService(
            FinancialSourceDocumentRepository docRepo,
            ImportService importService,
            ObjectMapper objectMapper) {
        this(docRepo, importService, objectMapper, new HttpGmailApiTransport());
    }

    public record GmailMessageData(
            String id,
            String threadId,
            String historyId,
            String subject,
            String from,
            String snippet,
            String body,
            String htmlBody,
            LocalDateTime internalDate,
            List<GmailAttachmentRef> attachmentRefs,
            List<String> attachments) {}

    public record MessageListPage(List<String> messageIds, String nextPageToken) {}

    public record FullListResult(List<String> messageIds, int pagesFetched, String baselineHistoryId) {}

    public record HistorySyncResult(
            Set<String> addedMessageIds,
            Set<String> deletedMessageIds,
            Set<String> labelChangedMessageIds,
            String latestHistoryId,
            int pagesFetched) {}

    public String fetchProfileHistoryId(String accessToken) {
        JsonNode profile = transport.getJsonWithRetry(GMAIL_API_BASE + "/profile", accessToken);
        return profile != null ? profile.path("historyId").asText(null) : null;
    }

    public MessageListPage listMessagesPage(String accessToken, String query, String pageToken) {
        String q = (query == null || query.isBlank()) ? DEFAULT_QUERY : query;
        StringBuilder url = new StringBuilder(GMAIL_API_BASE)
                .append("/messages?q=")
                .append(URLEncoder.encode(q, StandardCharsets.UTF_8))
                .append("&maxResults=").append(PAGE_SIZE);
        if (pageToken != null && !pageToken.isBlank()) {
            url.append("&pageToken=").append(URLEncoder.encode(pageToken, StandardCharsets.UTF_8));
        }
        JsonNode root = transport.getJsonWithRetry(url.toString(), accessToken);
        List<String> ids = new ArrayList<>();
        if (root != null && root.has("messages")) {
            for (JsonNode m : root.get("messages")) {
                String id = m.path("id").asText("");
                if (!id.isBlank()) ids.add(id);
            }
        }
        String next = root != null && root.hasNonNull("nextPageToken")
                ? root.get("nextPageToken").asText() : null;
        return new MessageListPage(ids, next);
    }

    /** Traverses every nextPageToken page without any arbitrary 500-message truncation. */
    public FullListResult listAllMessages(String accessToken, String query) {
        List<String> allIds = new ArrayList<>();
        String pageToken = null;
        int pages = 0;
        do {
            MessageListPage page = listMessagesPage(accessToken, query, pageToken);
            allIds.addAll(page.messageIds());
            pageToken = page.nextPageToken();
            pages++;
        } while (pageToken != null && !pageToken.isBlank());
        String baselineHistoryId = fetchProfileHistoryId(accessToken);
        return new FullListResult(allIds, pages, baselineHistoryId);
    }

    /** Backwards-compatible list helper using full unbounded pagination. */
    public List<String> listMessages(String accessToken, String query) {
        return listAllMessages(accessToken, query).messageIds();
    }

    /** Incremental synchronization using Gmail history.list. Throws StaleHistoryException on HTTP 404. */
    public HistorySyncResult listHistoryChanges(String accessToken, String startHistoryId) {
        Set<String> added = new LinkedHashSet<>();
        Set<String> deleted = new LinkedHashSet<>();
        Set<String> labelChanged = new LinkedHashSet<>();
        String latestHistoryId = startHistoryId;
        String pageToken = null;
        int pages = 0;
        do {
            StringBuilder url = new StringBuilder(GMAIL_API_BASE)
                    .append("/history?startHistoryId=")
                    .append(URLEncoder.encode(startHistoryId, StandardCharsets.UTF_8))
                    .append("&maxResults=").append(PAGE_SIZE);
            if (pageToken != null && !pageToken.isBlank()) {
                url.append("&pageToken=").append(URLEncoder.encode(pageToken, StandardCharsets.UTF_8));
            }
            JsonNode root = transport.getJsonAllow404(url.toString(), accessToken);
            if (root != null) {
                if (root.hasNonNull("historyId")) {
                    latestHistoryId = root.get("historyId").asText();
                }
                JsonNode history = root.path("history");
                if (history.isArray()) {
                    for (JsonNode entry : history) {
                        collectHistoryMessageIds(entry.path("messagesAdded"), added);
                        collectHistoryMessageIds(entry.path("messagesDeleted"), deleted);
                        collectHistoryMessageIds(entry.path("labelsAdded"), labelChanged);
                        collectHistoryMessageIds(entry.path("labelsRemoved"), labelChanged);
                    }
                }
                pageToken = root.hasNonNull("nextPageToken") ? root.get("nextPageToken").asText() : null;
            } else {
                pageToken = null;
            }
            pages++;
        } while (pageToken != null && !pageToken.isBlank());
        added.removeAll(deleted);
        return new HistorySyncResult(added, deleted, labelChanged, latestHistoryId, pages);
    }

    private static void collectHistoryMessageIds(JsonNode arr, Set<String> target) {
        if (!arr.isArray()) return;
        for (JsonNode item : arr) {
            String id = item.path("message").path("id").asText("");
            if (!id.isBlank()) target.add(id);
        }
    }

    public GmailMessageData getMessageDetail(String accessToken, String messageId) {
        String url = GMAIL_API_BASE + "/messages/" + URLEncoder.encode(messageId, StandardCharsets.UTF_8)
                + "?format=full";
        JsonNode root = transport.getJsonWithRetry(url, accessToken);
        if (root == null || root.isMissingNode()) {
            return null;
        }
        String threadId = root.path("threadId").asText("");
        String historyId = root.path("historyId").asText("");
        String snippet = root.path("snippet").asText("");
        long internalDateMs = root.path("internalDate").asLong(System.currentTimeMillis());
        LocalDateTime internalDate = LocalDateTime.ofInstant(
                Instant.ofEpochMilli(internalDateMs), ZoneId.systemDefault());

        JsonNode headers = root.path("payload").path("headers");
        String subject = extractHeader(headers, "Subject");
        String from = extractHeader(headers, "From");
        ExtractedEmailContent mime = MimeEmailExtractor.extract(root.path("payload"));
        List<String> attNames = mime.attachments().stream().map(GmailAttachmentRef::fileName).toList();
        return new GmailMessageData(
                messageId, threadId, historyId, subject, from, snippet,
                mime.combinedCleanBody(), mime.htmlText(), internalDate, mime.attachments(), attNames);
    }

    public byte[] fetchAttachmentBytes(String accessToken, String messageId, GmailAttachmentRef ref) {
        if (ref.inlineBytes() != null && ref.inlineBytes().length > 0) {
            return ref.inlineBytes();
        }
        if (ref.attachmentId() == null || ref.attachmentId().isBlank()) {
            return new byte[0];
        }
        return transport.getAttachmentBytes(accessToken, messageId, ref.attachmentId());
    }

    public String refreshAccessToken(String refreshToken, String clientId, String clientSecret) {
        try {
            String form = "client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8)
                    + "&client_secret=" + URLEncoder.encode(clientSecret, StandardCharsets.UTF_8)
                    + "&refresh_token=" + URLEncoder.encode(refreshToken, StandardCharsets.UTF_8)
                    + "&grant_type=refresh_token";
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(TOKEN_ENDPOINT))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            HttpResponse<String> resp = tokenHttp.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() != 200) {
                log.warn("Token refresh rejected with HTTP {}", resp.statusCode());
                return null;
            }
            return objectMapper.readTree(resp.body()).path("access_token").asText(null);
        } catch (Exception e) {
            log.warn("Failed refreshing access token: {}", e.getMessage());
            return null;
        }
    }

    public Map<String, Object> performSimulationSync(String connectionId) {
        FinancialSourceDocument doc1 = new FinancialSourceDocument(
                UUID.randomUUID().toString(), "GMAIL", "sim-msg-" + UUID.randomUUID(),
                "EMAIL_ALERT", "CURRENT", "PROCESSED", "{\"mode\":\"demo\"}", null);
        doc1.setConnectionId(connectionId);
        docRepo.save(doc1);

        FinancialSourceDocument doc2 = new FinancialSourceDocument(
                UUID.randomUUID().toString(), "GMAIL", "sim-msg-" + UUID.randomUUID(),
                "EMAIL_ALERT", "CURRENT", "PROCESSED", "{\"mode\":\"demo\"}", null);
        doc2.setConnectionId(connectionId);
        docRepo.save(doc2);

        String rawSms1 = "HDFC Bank: Rs 450.00 debited from A/c XX4123 on today for VPA swiggy@axisbank";
        String rawSms2 = "ICICI Bank: Your account credited with Rs 85000.00 towards Salary for Month";
        importService.importMessages("GMAIL_DEMO", List.of(rawSms1), doc1.getId(), LocalDateTime.now());
        importService.importMessages("GMAIL_DEMO", List.of(rawSms2), doc2.getId(), LocalDateTime.now());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "SUCCESS");
        res.put("demo", true);
        res.put("messagesDiscovered", 2);
        res.put("messagesProcessed", 2);
        res.put("statementsProcessed", 2);
        res.put("fetched", 2);
        res.put("imported", 2);
        res.put("lastSyncTime", LocalDateTime.now().toString());
        return res;
    }

    private String extractHeader(JsonNode headers, String name) {
        if (!headers.isArray()) return "";
        for (JsonNode h : headers) {
            if (name.equalsIgnoreCase(h.path("name").asText(""))) {
                return h.path("value").asText("");
            }
        }
        return "";
    }
}
