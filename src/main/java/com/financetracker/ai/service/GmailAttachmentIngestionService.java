package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.BankPdfPasswordConfig;
import com.financetracker.ai.domain.entity.EmailAttachment;
import com.financetracker.ai.domain.entity.EmailMessage;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.exception.PdfPasswordException;
import com.financetracker.ai.ingestion.email.EmailSenderClassifier;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor.GmailAttachmentRef;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementDetailDto;
import com.financetracker.ai.ingestion.service.StatementImportService;
import com.financetracker.ai.repository.jpa.EmailAttachmentRepository;
import com.financetracker.ai.repository.jpa.StatementImportRepository;
import com.financetracker.ai.rules.SmsPatterns;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Downloads, validates, decrypts (in-memory using BankPdfPasswordService), stages, and commits
 * financial statement attachments arriving via Gmail synchronization.
 */
@Slf4j
@Service
public class GmailAttachmentIngestionService {

    public record AttachmentProcessOutcome(
            EmailAttachment attachment,
            boolean imported,
            int transactionsCreated) {}

    private final EmailAttachmentRepository attRepo;
    private final StatementImportRepository stmtRepo;
    private final StatementImportService statementService;
    private final BankPdfPasswordService passwordService;
    private final FileValidationService fileValidation;
    private final SecurityAuditService audit;

    public GmailAttachmentIngestionService(
            EmailAttachmentRepository attRepo,
            StatementImportRepository stmtRepo,
            StatementImportService statementService,
            BankPdfPasswordService passwordService,
            FileValidationService fileValidation,
            SecurityAuditService audit) {
        this.attRepo = attRepo;
        this.stmtRepo = stmtRepo;
        this.statementService = statementService;
        this.passwordService = passwordService;
        this.fileValidation = fileValidation;
        this.audit = audit;
    }

    public AttachmentProcessOutcome ingestAttachment(
            MailboxConnection conn,
            EmailMessage emailMsg,
            GmailAttachmentRef ref,
            byte[] rawBytes) {
        String safeName = FileValidationService.sanitizeFileName(ref.fileName());
        Optional<EmailAttachment> existingOpt = attRepo.findFirstByConnectionIdAndGmailMessageIdAndFileName(
                conn.getId(), emailMsg.getGmailMessageId(), safeName);
        EmailAttachment att = existingOpt.orElseGet(() -> new EmailAttachment(
                UUID.randomUUID().toString(),
                emailMsg.getId(),
                conn.getId(),
                emailMsg.getGmailMessageId(),
                ref.attachmentId(),
                safeName,
                "PENDING"));
        att.setMimeType(ref.mimeType());
        att.setSizeBytes(rawBytes != null ? rawBytes.length : ref.sizeBytes());

        if (rawBytes == null || rawBytes.length == 0) {
            att.setStatus("FAILED");
            att.setErrorCode("EMPTY_ATTACHMENT");
            att.setErrorMessage("Empty attachment payload downloaded from Gmail.");
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        }

        String sha256;
        try {
            var valid = fileValidation.validate(safeName, rawBytes);
            sha256 = valid.sha256();
            att.setDetectedFormat(valid.format().name());
            att.setSha256Hash(sha256);
        } catch (IllegalArgumentException badFile) {
            att.setStatus("UNSUPPORTED");
            att.setErrorCode("UNSUPPORTED_FILE");
            att.setErrorMessage(badFile.getMessage());
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        }

        // SHA-256 idempotency against previously imported statements or email attachments
        if (!stmtRepo.findByFileSha256OrderByCreatedAtDesc(sha256).isEmpty()
                || (existingOpt.isEmpty() && attRepo.findFirstByConnectionIdAndSha256Hash(conn.getId(), sha256).isPresent())) {
            att.setStatus("DUPLICATE_FILE");
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        }

        String bankHint = inferBankHint(emailMsg, safeName);
        String kindHint = inferKindHint(emailMsg, safeName);
        String last4Hint = SmsPatterns.extractCardHint(emailMsg.getSubject() + " " + safeName)
                .or(() -> SmsPatterns.extractAccountHint(emailMsg.getSubject() + " " + safeName))
                .orElse(null);
        att.setDetectedBank(bankHint);
        att.setStatementKind(kindHint);

        return stageWithPasswordVault(conn, att, rawBytes, safeName, bankHint, kindHint, last4Hint);
    }

    private AttachmentProcessOutcome stageWithPasswordVault(
            MailboxConnection conn,
            EmailAttachment att,
            byte[] rawBytes,
            String safeName,
            String bankHint,
            String kindHint,
            String last4Hint) {
        try {
            StatementDetailDto staged = statementService.stageBytes(
                    safeName, rawBytes, null, bankHint, kindHint, null, true, false);
            return commitStagedAttachment(att, staged, null);
        } catch (PdfPasswordException firstLock) {
            List<BankPdfPasswordConfig> candidates = passwordService.findCandidates(
                    bankHint, kindHint, last4Hint, conn.getPersonId());
            if (candidates.isEmpty()) {
                att.setStatus("PASSWORD_REQUIRED");
                att.setErrorCode("PDF_PASSWORD_REQUIRED");
                att.setErrorMessage("Configure password for " + (bankHint != null ? bankHint : "bank") + " in Settings.");
                attRepo.save(att);
                return new AttachmentProcessOutcome(att, false, 0);
            }
            for (BankPdfPasswordConfig cfg : candidates) {
                try {
                    String decrypted = passwordService.decryptForExecution(cfg);
                    StatementDetailDto staged = statementService.stageBytes(
                            safeName, rawBytes, decrypted, bankHint, kindHint, null, true, false);
                    passwordService.recordAttempt(cfg.getId(), true);
                    audit.record("GMAIL_PDF_UNLOCKED", conn.getPersonId(), "EMAIL_ATTACHMENT", att.getId(),
                            "SUCCESS", "Unlocked attachment using vault rule " + cfg.getId());
                    return commitStagedAttachment(att, staged, cfg.getId());
                } catch (PdfPasswordException wrongPwd) {
                    passwordService.recordAttempt(cfg.getId(), false);
                    att.setFailedAttempts(att.getFailedAttempts() + 1);
                    att.setPasswordConfigId(cfg.getId());
                } catch (Exception ex) {
                    att.setStatus("FAILED");
                    att.setErrorCode("PARSE_FAILED");
                    att.setErrorMessage("Unable to extract transactions from PDF attachment.");
                    attRepo.save(att);
                    return new AttachmentProcessOutcome(att, false, 0);
                }
            }
            att.setStatus("PASSWORD_FAILED");
            att.setErrorCode("PDF_PASSWORD_INCORRECT");
            att.setErrorMessage("Saved vault password(s) failed to unlock PDF attachment.");
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        } catch (Exception ex) {
            log.warn("Attachment {} staging failed: {}", att.getId(), ex.getMessage());
            att.setStatus("FAILED");
            att.setErrorCode("ATTACHMENT_PARSE_ERROR");
            att.setErrorMessage("Unable to parse financial attachment safely.");
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        }
    }

    private AttachmentProcessOutcome commitStagedAttachment(
            EmailAttachment att, StatementDetailDto staged, String passwordConfigId) {
        att.setStatementImportId(staged.statement().id());
        att.setPasswordConfigId(passwordConfigId);
        att.setDetectedBank(staged.statement().detectedBank());
        att.setStatementKind(staged.statement().statementCategory());

        var report = staged.statement().validation();
        boolean reconcileFailed = report != null && "FAILED".equalsIgnoreCase(report.status());
        if (reconcileFailed) {
            att.setStatus("STAGED_REVIEW");
            attRepo.save(att);
            return new AttachmentProcessOutcome(att, false, 0);
        }

        var confirm = statementService.confirm(
                staged.statement().id(),
                new ConfirmStatementRequest(
                        staged.statement().targetAccountId(),
                        staged.statement().targetPersonId(),
                        true, true, true));
        att.setStatus("IMPORTED");
        att.setErrorCode(null);
        att.setErrorMessage(null);
        attRepo.save(att);
        return new AttachmentProcessOutcome(att, true, confirm.importedConfirmed() + confirm.importedReview());
    }

    private static String inferBankHint(EmailMessage emailMsg, String fileName) {
        String combined = (emailMsg.getSenderDomain() != null ? emailMsg.getSenderDomain() + " " : "")
                + (emailMsg.getSubject() != null ? emailMsg.getSubject() + " " : "") + fileName;
        var sender = EmailSenderClassifier.classify(emailMsg.getSenderAddress(), emailMsg.getSubject(), fileName);
        if (sender.institution() != null) return BankProfileRegistry.canonicalBankKey(sender.institution());
        String upper = combined.toUpperCase(Locale.ROOT);
        for (String token : List.of("HDFC", "ICICI", "SBI", "AXIS", "KOTAK", "PNB", "BARODA",
                "CANARA", "UNION", "IDFC", "INDUSIND", "YES", "FEDERAL", "INDIAN")) {
            if (upper.contains(token)) return token;
        }
        return null;
    }

    private static String inferKindHint(EmailMessage emailMsg, String fileName) {
        String text = ((emailMsg.getSubject() != null ? emailMsg.getSubject() : "") + " " + fileName)
                .toLowerCase(Locale.ROOT);
        if (text.contains("credit card") || text.contains("card statement") || text.contains("cc_")) {
            return "CREDIT_CARD";
        }
        return "BANK";
    }
}
