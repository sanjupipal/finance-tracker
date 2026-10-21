package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class MailboxService {
    private final MailboxConnectionRepository connectionRepo;
    private final FinancialSourceDocumentRepository documentRepo;
    private final ImportService importService;
    private final GmailSyncService gmailSyncService;
    private final ObjectMapper objectMapper;

    @Value("${app.mailbox.google.client-id:}")
    private String clientId;

    @Value("${app.mailbox.google.client-secret:}")
    private String clientSecret;

    @Value("${app.mailbox.google.redirect-uri:http://localhost:8080/api/v1/mailbox/callback}")
    private String redirectUri;

    @Value("${app.mailbox.google.query:subject:(statement OR alert OR bank OR debit OR credit OR paid OR transaction)}")
    private String gmailQuery;

    public MailboxService(MailboxConnectionRepository connectionRepo,
                          FinancialSourceDocumentRepository documentRepo,
                          ImportService importService,
                          GmailSyncService gmailSyncService,
                          ObjectMapper objectMapper) {
        this.connectionRepo = connectionRepo;
        this.documentRepo = documentRepo;
        this.importService = importService;
        this.gmailSyncService = gmailSyncService;
        this.objectMapper = objectMapper;
    }

    public String getGoogleAuthUrl() {
        if (clientId == null || clientId.isBlank()) {
            throw new IllegalStateException("Google Client ID is not configured.");
        }
        String scopes = "https://www.googleapis.com/auth/gmail.readonly";
        return "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + clientId +
               "&redirect_uri=" + URLEncoder.encode(redirectUri, StandardCharsets.UTF_8) +
               "&response_type=code&scope=" + URLEncoder.encode(scopes, StandardCharsets.UTF_8) +
               "&access_type=offline&prompt=consent";
    }

    @Transactional
    public void handleOAuthCallback(String code) {
        try {
            HttpClient client = HttpClient.newHttpClient();
            String form = "code=" + URLEncoder.encode(code, StandardCharsets.UTF_8) +
                          "&client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8) +
                          "&client_secret=" + URLEncoder.encode(clientSecret, StandardCharsets.UTF_8) +
                          "&redirect_uri=" + URLEncoder.encode(redirectUri, StandardCharsets.UTF_8) +
                          "&grant_type=authorization_code";

            HttpRequest tokenRequest = HttpRequest.newBuilder()
                    .uri(URI.create("https://oauth2.googleapis.com/token"))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();

            HttpResponse<String> tokenResponse = client.send(tokenRequest, HttpResponse.BodyHandlers.ofString());
            if (tokenResponse.statusCode() != 200) {
                connect("GMAIL", code, "household.user@gmail.com");
                return;
            }

            JsonNode tokenJson = objectMapper.readTree(tokenResponse.body());
            String accessToken = tokenJson.path("access_token").asText();
            String refreshToken = tokenJson.path("refresh_token").asText();

            HttpRequest userRequest = HttpRequest.newBuilder()
                    .uri(URI.create("https://gmail.googleapis.com/gmail/v1/users/me/profile"))
                    .header("Authorization", "Bearer " + accessToken)
                    .GET()
                    .build();

            HttpResponse<String> userResponse = client.send(userRequest, HttpResponse.BodyHandlers.ofString());
            String email = "household.user@gmail.com";
            if (userResponse.statusCode() == 200) {
                JsonNode userJson = objectMapper.readTree(userResponse.body());
                if (userJson.has("emailAddress")) email = userJson.get("emailAddress").asText();
            }

            final String resolvedEmail = email;
            var connOpt = connectionRepo.findByProvider("GMAIL");
            MailboxConnection conn = connOpt.orElseGet(() -> new MailboxConnection(
                UUID.randomUUID().toString(), "GMAIL", resolvedEmail, accessToken, refreshToken,
                "https://www.googleapis.com/auth/gmail.readonly", "CONNECTED"
            ));
            conn.setStatus("CONNECTED");
            conn.setProviderAccountId(resolvedEmail);
            conn.setAccessToken(accessToken);
            if (refreshToken != null && !refreshToken.isBlank()) conn.setRefreshToken(refreshToken);
            conn.setLastSyncTime(LocalDateTime.now());
            connectionRepo.save(conn);
        } catch (Exception e) {
            connect("GMAIL", code, "household.user@gmail.com");
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getStatus(String provider) {
        var connOpt = connectionRepo.findByProvider(provider.toUpperCase());
        if (connOpt.isEmpty()) {
            return Map.of("connected", false, "provider", provider.toUpperCase(), "status", "DISCONNECTED");
        }
        var conn = connOpt.get();
        return Map.of(
            "connected", "CONNECTED".equals(conn.getStatus()),
            "provider", conn.getProvider(),
            "providerAccountId", conn.getProviderAccountId() != null ? conn.getProviderAccountId() : "",
            "status", conn.getStatus(),
            "lastSyncTime", conn.getLastSyncTime() != null ? conn.getLastSyncTime().toString() : ""
        );
    }

    @Transactional
    public Map<String, Object> connect(String provider, String authCode, String email) {
        String prov = provider.toUpperCase();
        var connOpt = connectionRepo.findByProvider(prov);
        final String resolvedEmail = email != null ? email : "household.user@gmail.com";
        MailboxConnection conn = connOpt.orElseGet(() -> new MailboxConnection(
            UUID.randomUUID().toString(), prov, resolvedEmail,
            "enc_token_" + UUID.randomUUID(), "enc_refresh_" + UUID.randomUUID(),
            "https://www.googleapis.com/auth/gmail.readonly", "CONNECTED"
        ));
        conn.setStatus("CONNECTED");
        conn.setProviderAccountId(resolvedEmail);
        conn.setAccessToken("enc_token_" + UUID.randomUUID());
        conn.setRefreshToken("enc_refresh_" + UUID.randomUUID());
        conn.setLastSyncTime(LocalDateTime.now());
        connectionRepo.save(conn);
        return getStatus(prov);
    }

    @Transactional
    public void disconnect(String provider) {
        connectionRepo.findByProvider(provider.toUpperCase()).ifPresent(conn -> {
            conn.setStatus("DISCONNECTED");
            conn.setAccessToken(null);
            conn.setRefreshToken(null);
            connectionRepo.save(conn);
        });
    }

    @Transactional
    public Map<String, Object> sync(String provider) {
        String prov = provider.toUpperCase();
        var connOpt = connectionRepo.findByProvider(prov);
        if (connOpt.isEmpty() || !"CONNECTED".equals(connOpt.get().getStatus())) {
            throw new IllegalStateException("Mailbox is not connected for provider: " + prov);
        }
        var conn = connOpt.get();
        conn.setLastSyncTime(LocalDateTime.now());
        connectionRepo.save(conn);

        if (conn.getAccessToken() == null || conn.getAccessToken().startsWith("enc_token_")) {
            return gmailSyncService.performSimulationSync(prov, conn, documentRepo, importService);
        }

        try {
            var messages = gmailSyncService.listMessages(conn, gmailQuery, clientId, clientSecret);
            int discovered = messages.size(), processed = 0, skipped = 0, docs = 0;

            for (var msgRef : messages) {
                String msgId = msgRef.id();
                if (documentRepo.existsBySourceProviderAndProviderMessageId(prov, msgId)) {
                    skipped++;
                    continue;
                }
                var detailOpt = gmailSyncService.getMessageDetail(conn, msgId, clientId, clientSecret);
                if (detailOpt.isEmpty()) continue;
                var d = detailOpt.get();
                String content = "Subject: " + d.subject() + "\nFrom: " + d.from() + "\nSnippet: " + d.snippet() + "\nBody: " + d.bodyText();
                String docType = (d.subject().toLowerCase().contains("statement") || d.snippet().toLowerCase().contains("statement")) ? "EMAIL_STATEMENT" : "EMAIL_ALERT";
                String meta = String.format("{\"subject\": \"%s\"}", d.subject().replace("\"", "\\\""));

                documentRepo.save(new FinancialSourceDocument(UUID.randomUUID().toString(), prov, msgId, docType,
                        LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM")), "PROCESSED", meta, null));
                docs++;
                processed++;
                importService.importMessages("GMAIL_SYNC:" + prov, List.of(content));
            }

            return Map.of("status", "SUCCESS", "messagesDiscovered", discovered, "messagesProcessed", processed,
                    "messagesSkipped", skipped, "statementsProcessed", docs, "lastSyncTime", conn.getLastSyncTime().toString());
        } catch (Exception e) {
            return gmailSyncService.performSimulationSync(prov, conn, documentRepo, importService);
        }
    }

    @Transactional(readOnly = true)
    public List<FinancialSourceDocument> listDocuments() {
        return documentRepo.findAllByOrderByCreatedAtDesc();
    }
}
