package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.entity.SecurityAuditEvent;
import com.financetracker.ai.repository.jpa.SecurityAuditEventRepository;
import com.financetracker.ai.service.ExportService.ImportResult;
import com.financetracker.ai.service.settings.BackupAndDiagnosticsService;
import com.financetracker.ai.service.settings.BackupAndDiagnosticsService.RestorePreviewResult;
import com.financetracker.ai.service.settings.SettingsOverviewService;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** REST controller for manifested backup/restore, storage cleanup, AI/RAG actions, security audit, and diagnostics. */
@RestController
@RequestMapping("/api/v1/settings-center")
public class SettingsDataController {

    private final BackupAndDiagnosticsService backupDiag;
    private final SettingsOverviewService overviewService;
    private final SecurityAuditEventRepository auditRepo;

    public SettingsDataController(
            BackupAndDiagnosticsService backupDiag,
            SettingsOverviewService overviewService,
            SecurityAuditEventRepository auditRepo) {
        this.backupDiag = backupDiag;
        this.overviewService = overviewService;
        this.auditRepo = auditRepo;
    }

    @GetMapping("/backup/export")
    public ResponseEntity<Map<String, Object>> exportBackup(
            @RequestParam(required = false) List<String> modules) {
        return ResponseEntity.ok(backupDiag.exportWithManifest(modules));
    }

    @PostMapping("/backup/preview")
    public ResponseEntity<RestorePreviewResult> previewRestore(@RequestBody Map<String, Object> payload) {
        return ResponseEntity.ok(backupDiag.dryRunRestore(payload));
    }

    @PostMapping("/backup/restore")
    public ResponseEntity<ImportResult> restoreBackup(
            @RequestBody Map<String, Object> payload,
            @RequestParam(defaultValue = "MERGE") String mode) {
        return ResponseEntity.ok(backupDiag.executeValidatedRestore(payload, mode));
    }

    @GetMapping("/storage")
    public ResponseEntity<Map<String, Object>> storageOverview() {
        return ResponseEntity.ok(backupDiag.storageOverview());
    }

    @PostMapping("/storage/purge-attachments")
    public ResponseEntity<Map<String, Object>> purgeOldAttachments(
            @RequestParam(defaultValue = "365") int olderThanDays) {
        int removed = backupDiag.purgeOldEmailAttachments(olderThanDays);
        return ResponseEntity.ok(Map.of("removed", removed, "olderThanDays", olderThanDays));
    }

    @PostMapping("/rag/reindex")
    public ResponseEntity<Map<String, Object>> reindexRag() {
        int chunks = overviewService.reindexAllRagDocuments();
        return ResponseEntity.ok(Map.of("chunksIndexed", chunks));
    }

    @PostMapping("/rag/clear")
    public ResponseEntity<Map<String, Object>> clearRag() {
        overviewService.clearAllRagChunks();
        return ResponseEntity.ok(Map.of("cleared", true));
    }

    @GetMapping("/diagnostics")
    public ResponseEntity<Map<String, Object>> diagnostics() {
        return ResponseEntity.ok(backupDiag.sanitizedDiagnostics());
    }

    @GetMapping("/security-events")
    public ResponseEntity<List<SecurityAuditEvent>> securityEvents() {
        return ResponseEntity.ok(auditRepo.findTop50ByOrderByCreatedAtDesc());
    }
}
