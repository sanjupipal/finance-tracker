package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.entity.EmailAttachment;
import com.financetracker.ai.domain.entity.EmailMessage;
import com.financetracker.ai.domain.entity.GmailSyncJob;
import com.financetracker.ai.dto.DtoMapper;
import com.financetracker.ai.service.GmailSyncCoordinator;
import com.financetracker.ai.service.MailboxService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/v1/mailbox")
public class MailboxController {
    private final MailboxService mailboxService;
    private GmailSyncCoordinator syncCoordinator;

    @Autowired
    public MailboxController(MailboxService mailboxService, GmailSyncCoordinator syncCoordinator) {
        this.mailboxService = mailboxService;
        this.syncCoordinator = syncCoordinator;
    }

    public MailboxController(MailboxService mailboxService) {
        this.mailboxService = mailboxService;
    }

    public record MailboxActionRequest(
            @Size(max = 30) String provider,
            @Size(max = 64) String connectionId,
            @Size(max = 150) String email,
            Boolean purgeData,
            Boolean forceFull,
            Boolean paused) {}

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus(
            @RequestParam(defaultValue = "GMAIL") String provider) {
        return ResponseEntity.ok(mailboxService.getStatus(provider));
    }

    @GetMapping("/auth-url")
    public ResponseEntity<Map<String, String>> getAuthUrl(
            @RequestParam(required = false) String personId) {
        String authUrl = mailboxService.getGoogleAuthUrl(personId);
        return ResponseEntity.ok(Map.of("authUrl", authUrl));
    }

    /** Explicit opt-in demo connection endpoint for testing/sandbox evaluation. */
    @PostMapping("/connect")
    public ResponseEntity<Map<String, Object>> connect(
            @Valid @RequestBody(required = false) MailboxActionRequest body) {
        String provider = body != null && body.provider() != null ? body.provider() : "GMAIL";
        String email = body != null ? body.email() : null;
        return ResponseEntity.ok(mailboxService.connect(provider, null, email));
    }

    @PostMapping("/disconnect")
    public ResponseEntity<Map<String, Object>> disconnect(
            @Valid @RequestBody(required = false) MailboxActionRequest body) {
        String provider = body != null && body.provider() != null ? body.provider() : "GMAIL";
        String connId = body != null ? body.connectionId() : null;
        boolean purge = body != null && Boolean.TRUE.equals(body.purgeData());
        mailboxService.disconnect(provider, connId, purge);
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "provider", provider, "purged", purge));
    }

    @PostMapping("/sync")
    public ResponseEntity<Map<String, Object>> sync(
            @Valid @RequestBody(required = false) MailboxActionRequest body) {
        String provider = body != null && body.provider() != null ? body.provider() : "GMAIL";
        String connId = body != null ? body.connectionId() : null;
        boolean forceFull = body != null && Boolean.TRUE.equals(body.forceFull());
        return ResponseEntity.ok(mailboxService.sync(provider, connId, forceFull));
    }

    @PostMapping("/pause")
    public ResponseEntity<Map<String, Object>> pause(
            @Valid @RequestBody(required = false) MailboxActionRequest body) {
        String provider = body != null && body.provider() != null ? body.provider() : "GMAIL";
        boolean paused = body != null && Boolean.TRUE.equals(body.paused());
        return ResponseEntity.ok(mailboxService.setPaused(provider, paused));
    }

    @PostMapping("/retry-failed")
    public ResponseEntity<Map<String, Object>> retryFailed(
            @RequestParam(defaultValue = "GMAIL") String provider) {
        return ResponseEntity.ok(mailboxService.retryFailed(provider));
    }

    @GetMapping("/jobs")
    public ResponseEntity<List<GmailSyncJob>> listJobs(
            @RequestParam(defaultValue = "GMAIL") String provider) {
        String connId = mailboxService.findConnectionId(provider);
        return ResponseEntity.ok(connId != null && syncCoordinator != null
                ? syncCoordinator.listJobs(connId) : List.of());
    }

    @GetMapping("/emails")
    public ResponseEntity<List<EmailMessage>> listEmails(
            @RequestParam(defaultValue = "GMAIL") String provider) {
        String connId = mailboxService.findConnectionId(provider);
        return ResponseEntity.ok(connId != null && syncCoordinator != null
                ? syncCoordinator.listEmails(connId) : List.of());
    }

    @GetMapping("/attachments")
    public ResponseEntity<List<EmailAttachment>> listAttachments(
            @RequestParam(defaultValue = "GMAIL") String provider) {
        String connId = mailboxService.findConnectionId(provider);
        return ResponseEntity.ok(connId != null && syncCoordinator != null
                ? syncCoordinator.listAttachments(connId) : List.of());
    }

    @GetMapping("/documents")
    public ResponseEntity<List<DtoMapper.SourceDocumentView>> listDocuments() {
        return ResponseEntity.ok(mailboxService.listDocuments());
    }
}
