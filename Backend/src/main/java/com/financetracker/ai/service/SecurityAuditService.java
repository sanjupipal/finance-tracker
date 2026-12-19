package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.SecurityAuditEvent;
import com.financetracker.ai.repository.jpa.SecurityAuditEventRepository;
import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Records security-relevant vault, OAuth, ownership, and decryption events without storing secrets. */
@Slf4j
@Service
public class SecurityAuditService {

    private final SecurityAuditEventRepository repo;

    public SecurityAuditService(SecurityAuditEventRepository repo) {
        this.repo = repo;
    }

    /** Newest-first security events, capped at 50 for the admin audit screen. */
    @Transactional(readOnly = true)
    public List<SecurityAuditEvent> recentEvents() {
        return repo.findTop50ByOrderByCreatedAtDesc();
    }

    public void record(String eventType, String actorScope, String resourceType,
                       String resourceId, String outcome, String details) {
        try {
            String safeDetails = details == null ? "" : (details.length() > 480 ? details.substring(0, 480) : details);
            repo.save(new SecurityAuditEvent(
                    UUID.randomUUID().toString(),
                    eventType,
                    actorScope != null ? actorScope : "HOUSEHOLD",
                    resourceType,
                    resourceId,
                    outcome,
                    safeDetails));
        } catch (Exception e) {
            log.warn("Unable to persist security audit event {}: {}", eventType, e.getMessage());
        }
    }
}
