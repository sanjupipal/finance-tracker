package com.financetracker.ai.controller.api;

import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.service.MailboxService;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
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

    public MailboxController(MailboxService mailboxService) {
        this.mailboxService = mailboxService;
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus(@RequestParam(defaultValue = "GMAIL") String provider) {
        return ResponseEntity.ok(mailboxService.getStatus(provider));
    }

    @GetMapping("/auth-url")
    public ResponseEntity<Map<String, String>> getAuthUrl() {
        String authUrl = mailboxService.getGoogleAuthUrl();
        return ResponseEntity.ok(Map.of("authUrl", authUrl));
    }

    @PostMapping("/connect")
    public ResponseEntity<Map<String, Object>> connect(@RequestBody Map<String, String> body) {
        String provider = body.getOrDefault("provider", "GMAIL");
        String authCode = body.get("authCode");
        String email = body.get("email");
        return ResponseEntity.ok(mailboxService.connect(provider, authCode, email));
    }

    @PostMapping("/disconnect")
    public ResponseEntity<Map<String, Object>> disconnect(@RequestBody Map<String, String> body) {
        String provider = body.getOrDefault("provider", "GMAIL");
        mailboxService.disconnect(provider);
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "provider", provider));
    }

    @PostMapping("/sync")
    public ResponseEntity<Map<String, Object>> sync(@RequestBody Map<String, String> body) {
        String provider = body.getOrDefault("provider", "GMAIL");
        return ResponseEntity.ok(mailboxService.sync(provider));
    }

    @GetMapping("/documents")
    public ResponseEntity<List<FinancialSourceDocument>> listDocuments() {
        return ResponseEntity.ok(mailboxService.listDocuments());
    }
}
