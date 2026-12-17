package com.financetracker.ai.service;

import org.springframework.stereotype.Component;

/**
 * Enforces object-level ownership scoping (OWASP API1 BOLA protection) when a caller provides a
 * {@code personId} owner context or operates on household-scoped resources like encrypted PDF
 * password rules, mailbox connections, or staged financial statements.
 */
@Component
public class OwnershipGuard {

    private final SecurityAuditService audit;

    public OwnershipGuard(SecurityAuditService audit) {
        this.audit = audit;
    }

    public void assertPersonOwnership(
            String requestedPersonId,
            String resourcePersonId,
            String resourceType,
            String resourceId) {
        if (requestedPersonId == null || requestedPersonId.isBlank()
                || resourcePersonId == null || resourcePersonId.isBlank()) {
            return;
        }
        if (!requestedPersonId.trim().equals(resourcePersonId.trim())) {
            audit.record("BOLA_OWNERSHIP_DENIED", requestedPersonId, resourceType, resourceId,
                    "DENIED", "Cross-owner access attempt rejected");
            throw new IllegalStateException("Access denied: resource belongs to another household profile.");
        }
    }

    /** Neutralizes Excel/CSV formula injection prefixes (=, +, -, @, tab, CR). */
    public static String sanitizeCsvCell(String value) {
        if (value == null || value.isEmpty()) return "";
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            return "'" + value;
        }
        return value;
    }
}
