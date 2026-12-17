package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.config.TokenCryptoService;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.ingestion.EmailAlertAndBillParser;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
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
    private final DocumentIndexingService indexingService;
    private final EmailAlertAndBillParser emailParser;
    private final BillService billService;
    private final TokenCryptoService tokenCrypto;
    private final GoogleOAuthClient oauthClient;
    private EntityCleanupService cleanup;
    private GmailSyncCoordinator syncCoordinator;

    @Autowired(required = false)
    public void setCleanup(EntityCleanupService cleanup) { this.cleanup = cleanup; }

    @Autowired(required = false)
    public void setSyncCoordinator(GmailSyncCoordinator syncCoordinator) {
        this.syncCoordinator = syncCoordinator;
    }

    @Value("${app.mailbox.google.client-id:}")
    private String clientId;

    @Value("${app.mailbox.google.client-secret:}")
    private String clientSecret;

    @Value("${app.mailbox.google.redirect-uri:http://localhost:8080/api/v1/mailbox/callback}")
    private String redirectUri;

    @Value("${app.mailbox.google.query:subject:(statement OR alert OR bank OR debit OR credit OR paid OR transaction OR bill OR invoice OR receipt)}")
    private String gmailQuery;

    @Autowired
    public MailboxService(
            MailboxConnectionRepository connectionRepo,
            FinancialSourceDocumentRepository documentRepo,
            ImportService importService,
            GmailSyncService gmailSyncService,
            ObjectMapper objectMapper,
            DocumentIndexingService indexingService,
            EmailAlertAndBillParser emailParser,
            BillService billService,
            TokenCryptoService tokenCrypto,
            GoogleOAuthClient oauthClient) {
        this.connectionRepo = connectionRepo;
        this.documentRepo = documentRepo;
        this.importService = importService;
        this.gmailSyncService = gmailSyncService;
        this.objectMapper = objectMapper;
        this.indexingService = indexingService;
        this.emailParser = emailParser;
        this.billService = billService;
        this.tokenCrypto = tokenCrypto;
        this.oauthClient = oauthClient;
    }

    public String getGoogleAuthUrl() { return getGoogleAuthUrl(null); }

    public String getGoogleAuthUrl(String personId) {
        if (clientId == null || clientId.isBlank() || clientSecret == null || clientSecret.isBlank()) {
            throw new IllegalStateException(
                    "Google OAuth client credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.");
        }
        if (!tokenCrypto.isConfigured()) {
            throw new IllegalStateException("APP_TOKEN_ENCRYPTION_KEY must be configured before connecting Gmail.");
        }
        return oauthClient.buildAuthUrl(clientId, redirectUri, personId);
    }

    public String validateAndConsumeState(String state) {
        return oauthClient.validateAndConsumeState(state);
    }

    public void handleOAuthCallback(String code, String personId) {
        if (clientId == null || clientId.isBlank() || clientSecret == null || clientSecret.isBlank()) {
            throw new IllegalStateException("Google OAuth credentials are not configured.");
        }
        if (!tokenCrypto.isConfigured()) {
            throw new IllegalStateException("APP_TOKEN_ENCRYPTION_KEY is required to store OAuth tokens.");
        }
        var tokens = oauthClient.exchangeCode(code, clientId, clientSecret, redirectUri);
        saveOAuthConnection(tokens.email(), personId, tokens.accessToken(), tokens.refreshToken());
    }

    @Transactional
    protected void saveOAuthConnection(String email, String personId, String accessToken, String refreshToken) {
        MailboxConnection conn = connectionRepo.findByProviderAndProviderAccountId("GMAIL", email)
                .orElseGet(() -> new MailboxConnection(
                        UUID.randomUUID().toString(), "GMAIL", email, null, null,
                        "https://www.googleapis.com/auth/gmail.readonly", "CONNECTED"));
        conn.setPersonId(personId);
        conn.setStatus("CONNECTED");
        conn.setLastErrorCode(null);
        conn.setLastErrorMessage(null);
        conn.setAccessToken(accessToken);
        if (refreshToken != null && !refreshToken.isBlank()) conn.setRefreshToken(refreshToken);
        conn.setLastSyncTime(LocalDateTime.now());
        connectionRepo.save(conn);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getStatus(String provider) {
        List<MailboxConnection> all = connectionRepo.findAllByProviderOrderByCreatedAtDesc(
                provider.toUpperCase(Locale.ROOT));
        if (all.isEmpty()) {
            return Map.of("connected", false, "provider", provider.toUpperCase(Locale.ROOT),
                    "status", "DISCONNECTED", "connections", List.of());
        }
        Map<String, Object> top = new LinkedHashMap<>(toStatusMap(all.get(0)));
        top.put("connections", all.stream().map(this::toStatusMap).toList());
        return top;
    }

    @Transactional
    public Map<String, Object> connect(String provider, String authCode, String email) {
        String prov = provider.toUpperCase(Locale.ROOT);
        String resolvedEmail = (email != null && !email.isBlank()) ? email.trim() : "household.user@gmail.com";
        MailboxConnection conn = connectionRepo.findByProviderAndProviderAccountId(prov, resolvedEmail)
                .orElseGet(() -> new MailboxConnection(
                        UUID.randomUUID().toString(), prov, resolvedEmail,
                        null, null, "https://www.googleapis.com/auth/gmail.readonly", "CONNECTED_DEMO"));
        conn.setStatus("CONNECTED_DEMO");
        conn.setAccessToken(null);
        conn.setRefreshToken(null);
        conn.setLastErrorCode(null);
        conn.setLastErrorMessage(null);
        conn.setLastSyncTime(LocalDateTime.now());
        connectionRepo.save(conn);
        return getStatus(prov);
    }

    @Transactional
    public void disconnect(String provider) { disconnect(provider, null, false); }

    public void disconnect(String provider, String connectionId, boolean purgeData) {
        List<MailboxConnection> targets = connectionId != null && !connectionId.isBlank()
                ? connectionRepo.findById(connectionId).map(List::of).orElse(List.of())
                : connectionRepo.findAllByProviderOrderByCreatedAtDesc(provider.toUpperCase(Locale.ROOT));
        for (MailboxConnection conn : targets) {
            oauthClient.revokeBestEffort(
                    conn.getRefreshToken() != null ? conn.getRefreshToken() : conn.getAccessToken());
            markDisconnectedAndPurge(conn, purgeData);
        }
    }

    @Transactional
    protected void markDisconnectedAndPurge(MailboxConnection conn, boolean purgeData) {
        conn.setStatus("DISCONNECTED");
        conn.setAccessToken(null);
        conn.setRefreshToken(null);
        conn.setLastErrorCode(null);
        conn.setLastErrorMessage(null);
        connectionRepo.save(conn);
        if (purgeData) {
            for (FinancialSourceDocument doc : documentRepo.findByConnectionId(conn.getId())) {
                if (cleanup != null) cleanup.clearSourceDocumentRefs(doc.getId());
                indexingService.deleteDocumentChunks(doc.getId());
                documentRepo.delete(doc);
            }
        }
    }

    public Map<String, Object> sync(String provider) { return sync(provider, null, false); }

    public Map<String, Object> sync(String provider, String connectionId) { return sync(provider, connectionId, false); }

    public Map<String, Object> sync(String provider, String connectionId, boolean forceFull) {
        String prov = provider.toUpperCase(Locale.ROOT);
        MailboxConnection conn = (connectionId != null && !connectionId.isBlank()
                ? connectionRepo.findById(connectionId)
                : connectionRepo.findAllByProviderOrderByCreatedAtDesc(prov).stream().findFirst())
                .orElseThrow(() -> new IllegalStateException("Mailbox is not connected for provider: " + prov));

        if (!"CONNECTED".equals(conn.getStatus()) && !"CONNECTED_DEMO".equals(conn.getStatus())) {
            throw new IllegalStateException("Mailbox is not connected for provider: " + prov);
        }
        if ("CONNECTED_DEMO".equals(conn.getStatus())) {
            conn.setLastSyncTime(LocalDateTime.now());
            connectionRepo.save(conn);
            return gmailSyncService.performSimulationSync(conn.getId());
        }
        if (conn.getAccessToken() == null || conn.getAccessToken().isBlank()) {
            markError(conn, "NEEDS_REAUTH", "MISSING_TOKEN", "OAuth token unavailable. Please reconnect Gmail.");
            throw new IllegalStateException("Gmail authorization missing. Please reconnect Gmail.");
        }
        if (syncCoordinator == null) {
            throw new IllegalStateException("GmailSyncCoordinator is not initialized.");
        }
        try {
            return syncCoordinator.runSync(conn, gmailQuery, clientId, clientSecret, forceFull);
        } catch (IllegalStateException e) {
            boolean authErr = e.getMessage() != null && e.getMessage().toLowerCase(Locale.ROOT).contains("expired");
            markError(conn, authErr ? "NEEDS_REAUTH" : "SYNC_FAILED",
                    authErr ? "TOKEN_REVOKED" : "SYNC_ERROR", e.getMessage());
            throw e;
        } catch (Exception e) {
            markError(conn, "SYNC_FAILED", "SYNC_ERROR", e.getMessage());
            throw new IllegalStateException("Gmail sync failed: " + e.getMessage(), e);
        }
    }

    public Map<String, Object> setPaused(String provider, boolean paused) {
        String prov = (provider == null || provider.isBlank()) ? "GMAIL" : provider.toUpperCase(Locale.ROOT);
        MailboxConnection conn = connectionRepo.findAllByProviderOrderByCreatedAtDesc(prov).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Gmail connection not found."));
        conn.setSyncPaused(paused);
        conn.setUpdatedAt(LocalDateTime.now());
        connectionRepo.save(conn);
        return toStatusMap(conn);
    }

    public Map<String, Object> retryFailed(String provider) {
        String prov = (provider == null || provider.isBlank()) ? "GMAIL" : provider.toUpperCase(Locale.ROOT);
        MailboxConnection conn = connectionRepo.findAllByProviderOrderByCreatedAtDesc(prov).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Gmail connection not found."));
        return syncCoordinator.retryFailed(conn, clientId, clientSecret);
    }

    @Transactional(readOnly = true)
    public String findConnectionId(String provider) {
        String prov = (provider == null || provider.isBlank()) ? "GMAIL" : provider.toUpperCase(Locale.ROOT);
        return connectionRepo.findAllByProviderOrderByCreatedAtDesc(prov).stream()
                .findFirst().map(MailboxConnection::getId).orElse(null);
    }

    @Transactional(readOnly = true)
    public List<DtoMapper.SourceDocumentView> listDocuments() {
        return documentRepo.findAllByOrderByCreatedAtDesc().stream().map(DtoMapper::toView).toList();
    }

    private void markError(MailboxConnection conn, String status, String code, String msg) {
        conn.setStatus(status);
        conn.setLastErrorCode(code);
        conn.setLastErrorMessage(msg);
        connectionRepo.save(conn);
    }

    private Map<String, Object> toStatusMap(MailboxConnection conn) {
        boolean tokenMissing = "CONNECTED".equals(conn.getStatus())
                && (conn.getAccessToken() == null || conn.getAccessToken().isBlank());
        String effectiveStatus = tokenMissing ? "NEEDS_REAUTH" : conn.getStatus();
        boolean isConn = "CONNECTED".equals(effectiveStatus) || "CONNECTED_DEMO".equals(effectiveStatus);
        String errCode = tokenMissing ? "TOKEN_UNAVAILABLE"
                : (conn.getLastErrorCode() != null ? conn.getLastErrorCode() : "");
        String errMsg = tokenMissing
                ? "Stored OAuth token could not be decrypted with active key or expired. Reconnect Gmail."
                : (conn.getLastErrorMessage() != null ? conn.getLastErrorMessage() : "");

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", conn.getId());
        m.put("connected", isConn);
        m.put("demoMode", "CONNECTED_DEMO".equals(effectiveStatus));
        m.put("provider", conn.getProvider());
        m.put("providerAccountId", conn.getProviderAccountId() != null ? conn.getProviderAccountId() : "");
        m.put("personId", conn.getPersonId() != null ? conn.getPersonId() : "");
        m.put("status", effectiveStatus);
        m.put("lastSyncTime", conn.getLastSyncTime() != null ? conn.getLastSyncTime().toString() : "");
        m.put("historyId", conn.getHistoryId() != null ? conn.getHistoryId() : "");
        m.put("syncPaused", conn.isSyncPaused());
        m.put("totalSyncedMessages", conn.getTotalSyncedMessages());
        m.put("lastCheckpointAt", conn.getLastCheckpointAt() != null ? conn.getLastCheckpointAt().toString() : "");
        m.put("lastErrorCode", errCode);
        m.put("lastErrorMessage", errMsg);
        return m;
    }
}
