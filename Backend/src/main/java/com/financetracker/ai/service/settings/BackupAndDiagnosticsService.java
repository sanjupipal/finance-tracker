package com.financetracker.ai.service.settings;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.config.DocumentPasswordCryptoService;
import com.financetracker.ai.config.TokenCryptoService;
import com.financetracker.ai.repository.jpa.HouseholdPreferenceRepository;
import com.financetracker.ai.service.ExportService;
import com.financetracker.ai.service.ReferenceService;
import com.financetracker.ai.service.TransactionIngestionWriter;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides manifested selective JSON backup exports, dry-run validation before restore,
 * storage/orphan inspection, and sanitized non-secret system diagnostics.
 */
@Service
public class BackupAndDiagnosticsService {

    private static final String SCHEMA_VERSION = "V20";
    private static final String APP_VERSION = "2.0.0";
    private static final Set<String> SUPPORTED_SCHEMA_VERSIONS = Set.of("V18", "V19", "V20");

    public record RestorePreviewResult(
            boolean valid,
            String schemaVersion,
            int transactionsTotal,
            int transactionsReadyToImport,
            int duplicateOrExisting,
            int invalidRows,
            List<String> errors) {}

    private final JdbcTemplate jdbc;
    private final ExportService exportService;
    private final ObjectMapper mapper;
    private final HouseholdPreferenceRepository householdPrefRepo;
    private final ReferenceService refService;
    private final TokenCryptoService tokenCrypto;
    private final DocumentPasswordCryptoService docPwdCrypto;
    private final String aiProvider;
    private final String authMode;
    private final String tesseractCmd;

    public BackupAndDiagnosticsService(
            JdbcTemplate jdbc,
            ExportService exportService,
            ObjectMapper mapper,
            HouseholdPreferenceRepository householdPrefRepo,
            ReferenceService refService,
            TokenCryptoService tokenCrypto,
            DocumentPasswordCryptoService docPwdCrypto,
            @Value("${app.ai.provider:none}") String aiProvider,
            @Value("${app.auth.mode:none}") String authMode,
            @Value("${app.statement.ocr.command:tesseract}") String tesseractCmd) {
        this.jdbc = jdbc;
        this.exportService = exportService;
        this.mapper = mapper;
        this.householdPrefRepo = householdPrefRepo;
        this.refService = refService;
        this.tokenCrypto = tokenCrypto;
        this.docPwdCrypto = docPwdCrypto;
        this.aiProvider = aiProvider;
        this.authMode = authMode;
        this.tesseractCmd = tesseractCmd;
    }

    @Transactional
    public Map<String, Object> exportWithManifest(List<String> requestedModules) {
        Map<String, Object> all = exportService.exportAllMap();
        Map<String, Object> selected = new LinkedHashMap<>();
        Set<String> filter = (requestedModules == null || requestedModules.isEmpty())
                ? null : Set.copyOf(requestedModules);

        Map<String, Integer> counts = new LinkedHashMap<>();
        for (var entry : all.entrySet()) {
            if (filter != null && !filter.contains(entry.getKey())) continue;
            selected.put(entry.getKey(), entry.getValue());
            counts.put(entry.getKey(), entry.getValue() instanceof List<?> l ? l.size() : 0);
        }

        String checksum = computeChecksum(selected);
        Map<String, Object> manifest = new LinkedHashMap<>();
        manifest.put("backupId", UUID.randomUUID().toString());
        manifest.put("createdAt", Instant.now().toString());
        manifest.put("applicationVersion", APP_VERSION);
        manifest.put("schemaVersion", SCHEMA_VERSION);
        manifest.put("encrypted", false);
        manifest.put("excludesSecretsNote", "Excludes OAuth tokens, bank PDF password vault, and audit logs.");
        manifest.put("includedModules", List.copyOf(selected.keySet()));
        manifest.put("recordCounts", counts);
        manifest.put("checksumSha256", checksum);

        householdPrefRepo.findById("DEFAULT").ifPresent(pref -> {
            pref.setLastBackupAt(LocalDateTime.now());
            pref.setLastBackupChecksum(checksum);
            householdPrefRepo.save(pref);
        });

        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("manifest", manifest);
        envelope.putAll(selected);
        return envelope;
    }

    @SuppressWarnings("unchecked")
    public RestorePreviewResult dryRunRestore(Map<String, Object> payload) {
        if (payload == null) {
            return new RestorePreviewResult(false, "UNKNOWN", 0, 0, 0, 0, List.of("Backup payload is empty."));
        }
        List<String> errors = new java.util.ArrayList<>();
        String schema = SCHEMA_VERSION;
        Object rawManifest = payload.get("manifest");
        if (rawManifest instanceof Map<?, ?> m) {
            Object sv = m.get("schemaVersion");
            schema = sv != null ? String.valueOf(sv) : SCHEMA_VERSION;
            if (!SUPPORTED_SCHEMA_VERSIONS.contains(schema)) {
                errors.add("Unsupported backup schemaVersion: " + schema);
            }
        }
        Object rawTxs = payload.get("transactions");
        if (rawTxs == null || !(rawTxs instanceof List<?>)) {
            errors.add("Missing or invalid 'transactions' array in backup.");
            return new RestorePreviewResult(false, schema, 0, 0, 0, 0, errors);
        }

        List<Map<String, Object>> txs = (List<Map<String, Object>>) rawTxs;
        int ready = 0, existing = 0, invalid = 0;
        for (Map<String, Object> row : txs) {
            Object idObj = row.get("id");
            if (idObj == null || String.valueOf(idObj).isBlank() || row.get("amount") == null) {
                invalid++;
                continue;
            }
            Integer cnt = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM transactions WHERE id=?", Integer.class, String.valueOf(idObj));
            if (cnt != null && cnt > 0) existing++;
            else ready++;
        }
        return new RestorePreviewResult(errors.isEmpty() && invalid == 0, schema,
                txs.size(), ready, existing, invalid, errors);
    }

    @Transactional
    public ExportService.ImportResult executeValidatedRestore(Map<String, Object> payload, String mode) {
        RestorePreviewResult preview = dryRunRestore(payload);
        if (!preview.errors().isEmpty()) {
            throw new IllegalArgumentException(String.join("; ", preview.errors()));
        }
        return exportService.importAll(payload);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> storageOverview() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("transactions", countTable("transactions"));
        out.put("sourceDocuments", countTable("financial_source_documents"));
        out.put("documentChunks", countTable("document_chunks"));
        out.put("emailMessages", countTable("email_messages"));
        out.put("emailAttachments", countTable("email_attachments"));
        out.put("failedStatements", countQuery("SELECT COUNT(*) FROM statement_imports WHERE status='FAILED'"));
        out.put("archivedMembers", countQuery("SELECT COUNT(*) FROM persons WHERE active = FALSE"));
        out.put("orphanDocuments", countQuery(
                "SELECT COUNT(*) FROM financial_source_documents d WHERE NOT EXISTS "
                        + "(SELECT 1 FROM transactions t WHERE t.source_document_id = d.id)"));
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> sanitizedDiagnostics() {
        Map<String, Object> diag = new LinkedHashMap<>();
        diag.put("applicationVersion", APP_VERSION);
        diag.put("schemaVersion", SCHEMA_VERSION);
        diag.put("databaseHealthy", refService.isDatabaseHealthy());
        diag.put("flywayMigrationsApplied",
                countQuery("SELECT COUNT(*) FROM flyway_schema_history WHERE success = TRUE"));
        diag.put("authMode", authMode);
        diag.put("aiProviderConfigured", !"none".equalsIgnoreCase(aiProvider));
        diag.put("aiProviderType", aiProvider);
        diag.put("ocrBinaryCommand", tesseractCmd);
        diag.put("ocrBinaryAvailable", isOcrAvailable());
        diag.put("oauthKeyConfigured", tokenCrypto.isConfigured());
        diag.put("pdfVaultKeyConfigured", docPwdCrypto.isConfigured());
        diag.put("pdfVaultKeyVersion", docPwdCrypto.activeKeyVersion());
        diag.put("ragChunksIndexed", countTable("document_chunks"));
        var pref = householdPrefRepo.findById("DEFAULT").orElse(null);
        diag.put("lastBackupAt", pref != null && pref.getLastBackupAt() != null
                ? pref.getLastBackupAt().toString() : "Never");
        diag.put("recentSecurityEvents", countTable("security_audit_events"));
        return diag;
    }

    @Transactional
    public int purgeOldEmailAttachments(int olderThanDays) {
        if (olderThanDays < 30) {
            throw new IllegalArgumentException("Retention purge requires at least 30 days safeguard.");
        }
        return jdbc.update(
                "DELETE FROM email_attachments WHERE created_at < (CURRENT_TIMESTAMP - (? * INTERVAL '1 day'))",
                olderThanDays);
    }

    private long countTable(String table) {
        Integer c = jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
        return c != null ? c : 0L;
    }

    private long countQuery(String sql) {
        Integer c = jdbc.queryForObject(sql, Integer.class);
        return c != null ? c : 0L;
    }

    private boolean isOcrAvailable() {
        try {
            Process p = new ProcessBuilder(tesseractCmd, "--version").start();
            return p.waitFor() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    private String computeChecksum(Map<String, Object> data) {
        try {
            byte[] raw = mapper.writeValueAsString(data).getBytes(StandardCharsets.UTF_8);
            return TransactionIngestionWriter.sha256(new String(raw, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return "";
        }
    }
}
