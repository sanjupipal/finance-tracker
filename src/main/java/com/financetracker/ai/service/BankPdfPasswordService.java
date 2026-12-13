package com.financetracker.ai.service;

import com.financetracker.ai.config.DocumentPasswordCryptoService;
import com.financetracker.ai.domain.entity.BankPdfPasswordConfig;
import com.financetracker.ai.exception.ResourceNotFoundException;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.repository.jpa.BankPdfPasswordConfigRepository;
import com.financetracker.ai.service.BankPdfPasswordDtos.BankPasswordView;
import com.financetracker.ai.service.BankPdfPasswordDtos.SavePasswordRequest;
import com.financetracker.ai.service.BankPdfPasswordDtos.TemplateCatalogItem;
import com.financetracker.ai.service.BankPdfPasswordDtos.UpdatePasswordRequest;
import com.financetracker.ai.service.BankPdfPasswordDtos.VaultStatusDto;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Manages AES-256-GCM encrypted bank & credit card PDF statement passwords, key-version rotation,
 * failed-attempt lockouts, and zero-plaintext API views.
 */
@Service
public class BankPdfPasswordService {

    private final BankPdfPasswordConfigRepository repo;
    private final DocumentPasswordCryptoService crypto;
    private final OwnershipGuard ownershipGuard;
    private final SecurityAuditService audit;

    public BankPdfPasswordService(
            BankPdfPasswordConfigRepository repo,
            DocumentPasswordCryptoService crypto,
            OwnershipGuard ownershipGuard,
            SecurityAuditService audit) {
        this.repo = repo;
        this.crypto = crypto;
        this.ownershipGuard = ownershipGuard;
        this.audit = audit;
    }

    public VaultStatusDto status() {
        List<BankPdfPasswordConfig> all = repo.findAllByOrderByUpdatedAtDesc();
        LocalDateTime now = LocalDateTime.now();
        long locked = all.stream().filter(c -> isCurrentlyLocked(c, now)).count();
        return new VaultStatusDto(crypto.isConfigured(), crypto.activeKeyVersion(), all.size(), locked);
    }

    public List<BankPasswordView> list(String personId) {
        List<BankPdfPasswordConfig> items = (personId == null || personId.isBlank())
                ? repo.findAllByOrderByUpdatedAtDesc()
                : repo.findByPersonIdOrderByUpdatedAtDesc(personId);
        return items.stream().map(BankPdfPasswordService::toView).toList();
    }

    public List<TemplateCatalogItem> templateCatalog() {
        return BankPdfPasswordDtos.templateCatalog();
    }

    @Transactional
    public BankPasswordView create(SavePasswordRequest req) {
        var enc = crypto.encryptWithMeta(req.secretPassword());
        BankPdfPasswordConfig cfg = new BankPdfPasswordConfig(
                UUID.randomUUID().toString(),
                BankProfileRegistry.canonicalBankKey(req.bankKey()),
                req.bankDisplayName().trim(),
                normalizeKind(req.statementKind()),
                normalizeMode(req.passwordMode()),
                enc.ciphertext());
        cfg.setPersonId(req.personId());
        cfg.setAccountLast4(normalizeLast4(req.accountLast4()));
        cfg.setTemplateCode(req.templateCode());
        cfg.setKeyVersion(enc.keyVersion());
        cfg.setMaskedHint(enc.maskedHint());
        cfg.setMaxAttempts(req.maxAttempts() != null ? Math.max(1, Math.min(20, req.maxAttempts())) : 5);
        cfg.setLastStatus("CONFIGURED");
        repo.save(cfg);
        audit.record("VAULT_PASSWORD_CREATED", req.personId(), "BANK_PDF_PASSWORD", cfg.getId(),
                "SUCCESS", "Created encrypted rule for " + cfg.getBankKey() + " (" + cfg.getStatementKind() + ")");
        return toView(cfg);
    }

    @Transactional
    public BankPasswordView update(String id, UpdatePasswordRequest req, String actorPersonId) {
        BankPdfPasswordConfig cfg = repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Password configuration not found: " + id));
        ownershipGuard.assertPersonOwnership(actorPersonId, cfg.getPersonId(), "BANK_PDF_PASSWORD", id);
        if (req.statementKind() != null) cfg.setStatementKind(normalizeKind(req.statementKind()));
        if (req.accountLast4() != null) cfg.setAccountLast4(normalizeLast4(req.accountLast4()));
        if (req.passwordMode() != null) cfg.setPasswordMode(normalizeMode(req.passwordMode()));
        if (req.templateCode() != null) cfg.setTemplateCode(req.templateCode());
        if (req.enabled() != null) cfg.setEnabled(req.enabled());
        if (Boolean.TRUE.equals(req.resetLock())) {
            cfg.setFailedAttempts(0);
            cfg.setLockedUntil(null);
            cfg.setLastStatus("UNLOCKED_RESET");
        }
        if (req.secretPassword() != null && !req.secretPassword().isBlank()) {
            var enc = crypto.encryptWithMeta(req.secretPassword());
            cfg.setEncryptedSecret(enc.ciphertext());
            cfg.setKeyVersion(enc.keyVersion());
            cfg.setMaskedHint(enc.maskedHint());
            cfg.setFailedAttempts(0);
            cfg.setLockedUntil(null);
            cfg.setLastStatus("SECRET_UPDATED");
        }
        cfg.setUpdatedAt(LocalDateTime.now());
        repo.save(cfg);
        audit.record("VAULT_PASSWORD_UPDATED", actorPersonId, "BANK_PDF_PASSWORD", id,
                "SUCCESS", "Updated encrypted rule for " + cfg.getBankKey());
        return toView(cfg);
    }

    @Transactional
    public void delete(String id, String actorPersonId) {
        BankPdfPasswordConfig cfg = repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Password configuration not found: " + id));
        ownershipGuard.assertPersonOwnership(actorPersonId, cfg.getPersonId(), "BANK_PDF_PASSWORD", id);
        repo.delete(cfg);
        audit.record("VAULT_PASSWORD_DELETED", actorPersonId, "BANK_PDF_PASSWORD", id,
                "SUCCESS", "Deleted encrypted rule for " + cfg.getBankKey());
    }

    @Transactional
    public int rotateKeys(String actorPersonId) {
        if (!crypto.isConfigured()) {
            throw new IllegalStateException("APP_DOCUMENT_PASSWORD_KEY must be configured before key rotation.");
        }
        int rotated = 0;
        for (BankPdfPasswordConfig cfg : repo.findAllByOrderByUpdatedAtDesc()) {
            if (cfg.getKeyVersion() < crypto.activeKeyVersion()) {
                String plain = crypto.decrypt(cfg.getEncryptedSecret());
                var reenc = crypto.encryptWithMeta(plain);
                cfg.setEncryptedSecret(reenc.ciphertext());
                cfg.setKeyVersion(reenc.keyVersion());
                cfg.setMaskedHint(reenc.maskedHint());
                cfg.setUpdatedAt(LocalDateTime.now());
                repo.save(cfg);
                rotated++;
            }
        }
        audit.record("VAULT_KEY_ROTATION", actorPersonId, "BANK_PDF_PASSWORD", "ALL",
                "SUCCESS", "Rotated " + rotated + " rule(s) to keyVersion=" + crypto.activeKeyVersion());
        return rotated;
    }

    public List<BankPdfPasswordConfig> findCandidates(
            String bankName, String statementKind, String accountLast4, String personId) {
        String targetBank = BankProfileRegistry.canonicalBankKey(bankName);
        String targetKind = normalizeKind(statementKind);
        String targetLast4 = normalizeLast4(accountLast4);
        LocalDateTime now = LocalDateTime.now();

        return repo.findByEnabledTrueOrderByUpdatedAtDesc().stream()
                .filter(c -> !isCurrentlyLocked(c, now))
                .filter(c -> personId == null || personId.isBlank()
                        || c.getPersonId() == null || c.getPersonId().isBlank()
                        || personId.equals(c.getPersonId()))
                .filter(c -> "GENERIC".equals(targetBank) || "GENERIC".equals(c.getBankKey())
                        || c.getBankKey().equalsIgnoreCase(targetBank))
                .filter(c -> "ALL".equals(c.getStatementKind()) || c.getStatementKind().equalsIgnoreCase(targetKind))
                .sorted(Comparator.<BankPdfPasswordConfig>comparingInt(c -> {
                    int score = 0;
                    if (c.getBankKey().equalsIgnoreCase(targetBank)) score += 4;
                    if (c.getStatementKind().equalsIgnoreCase(targetKind)) score += 2;
                    if (targetLast4 != null && targetLast4.equals(c.getAccountLast4())) score += 8;
                    return -score;
                }))
                .toList();
    }

    public String decryptForExecution(BankPdfPasswordConfig cfg) {
        return crypto.decrypt(cfg.getEncryptedSecret());
    }

    @Transactional
    public void recordAttempt(String configId, boolean success) {
        repo.findById(configId).ifPresent(cfg -> {
            cfg.setLastUsedAt(LocalDateTime.now());
            cfg.setUpdatedAt(LocalDateTime.now());
            if (success) {
                cfg.setFailedAttempts(0);
                cfg.setLockedUntil(null);
                cfg.setLastStatus("UNLOCK_SUCCEEDED");
            } else {
                int fails = cfg.getFailedAttempts() + 1;
                cfg.setFailedAttempts(fails);
                if (fails >= cfg.getMaxAttempts()) {
                    cfg.setLockedUntil(LocalDateTime.now().plusHours(24));
                    cfg.setLastStatus("LOCKED_MAX_ATTEMPTS");
                    audit.record("VAULT_UNLOCK_LOCKOUT", cfg.getPersonId(), "BANK_PDF_PASSWORD", cfg.getId(),
                            "FAILED", "Locked rule after " + fails + " failed PDF decryption attempts");
                } else {
                    cfg.setLastStatus("UNLOCK_FAILED");
                }
            }
            repo.save(cfg);
        });
    }

    private static boolean isCurrentlyLocked(BankPdfPasswordConfig cfg, LocalDateTime now) {
        return cfg.getLockedUntil() != null && now.isBefore(cfg.getLockedUntil());
    }

    private static BankPasswordView toView(BankPdfPasswordConfig c) {
        boolean locked = isCurrentlyLocked(c, LocalDateTime.now());
        return new BankPasswordView(
                c.getId(), c.getPersonId(), c.getBankKey(), c.getBankDisplayName(),
                c.getStatementKind(), c.getAccountLast4(), c.getPasswordMode(), c.getTemplateCode(),
                c.getMaskedHint(), c.getKeyVersion(), c.isEnabled(), c.getFailedAttempts(), c.getMaxAttempts(),
                locked, c.getLockedUntil() != null ? c.getLockedUntil().toString() : null,
                c.getLastUsedAt() != null ? c.getLastUsedAt().toString() : null, c.getLastStatus());
    }

    private static String normalizeKind(String kind) {
        if (kind == null || kind.isBlank()) return "BANK";
        String up = kind.trim().toUpperCase(Locale.ROOT);
        return ("CREDIT_CARD".equals(up) || "ALL".equals(up)) ? up : "BANK";
    }

    private static String normalizeMode(String mode) {
        if (mode == null || mode.isBlank()) return "MANUAL";
        String up = mode.trim().toUpperCase(Locale.ROOT);
        if ("DOCUMENTED_TEMPLATE".equals(up) || "EMAIL_HINT".equals(up)) return up;
        return "MANUAL";
    }

    private static String normalizeLast4(String last4) {
        if (last4 == null || last4.isBlank()) return null;
        String digits = last4.replaceAll("[^0-9A-Za-z]", "");
        return digits.length() > 8 ? digits.substring(digits.length() - 8) : (digits.isBlank() ? null : digits);
    }
}
