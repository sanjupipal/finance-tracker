package com.financetracker.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.rag.DocumentIndexingService;
import com.financetracker.ai.domain.entity.EmailMessage;
import com.financetracker.ai.domain.entity.FinancialSourceDocument;
import com.financetracker.ai.domain.entity.GmailSyncJob;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.ingestion.EmailAlertAndBillParser;
import com.financetracker.ai.ingestion.ParsedTransactionCandidate;
import com.financetracker.ai.ingestion.email.FinancialEmailIntelligenceEngine;
import com.financetracker.ai.ingestion.email.FinancialEmailIntelligenceEngine.AnalyzedEmail;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor.GmailAttachmentRef;
import com.financetracker.ai.repository.jpa.EmailMessageRepository;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.service.GmailSyncService.GmailMessageData;
import com.financetracker.ai.service.TransactionIngestionWriter.CanonicalProvenance;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Processes an individual Gmail message through FinancialEmailIntelligenceEngine, bill detection,
 * RAG indexing, canonical transaction persistence, and statement attachment ingestion.
 */
@Slf4j
@Service
public class GmailMessageProcessor {

    private final EmailMessageRepository emailRepo;
    private final FinancialSourceDocumentRepository docRepo;
    private final FinancialEmailIntelligenceEngine emailEngine;
    private final TransactionIngestionWriter writer;
    private final GmailAttachmentIngestionService attachmentService;
    private final EmailAlertAndBillParser billParser;
    private final BillService billService;
    private final DocumentIndexingService indexingService;
    private final GmailSyncService gmailSync;
    private final ObjectMapper objectMapper;

    public GmailMessageProcessor(
            EmailMessageRepository emailRepo,
            FinancialSourceDocumentRepository docRepo,
            FinancialEmailIntelligenceEngine emailEngine,
            TransactionIngestionWriter writer,
            GmailAttachmentIngestionService attachmentService,
            EmailAlertAndBillParser billParser,
            BillService billService,
            DocumentIndexingService indexingService,
            GmailSyncService gmailSync,
            ObjectMapper objectMapper) {
        this.emailRepo = emailRepo;
        this.docRepo = docRepo;
        this.emailEngine = emailEngine;
        this.writer = writer;
        this.attachmentService = attachmentService;
        this.billParser = billParser;
        this.billService = billService;
        this.indexingService = indexingService;
        this.gmailSync = gmailSync;
        this.objectMapper = objectMapper;
    }

    public void process(MailboxConnection conn, String accessToken, String msgId, GmailSyncJob job) {
        GmailMessageData data = gmailSync.getMessageDetail(accessToken, msgId);
        if (data == null) {
            job.setSkippedCount(job.getSkippedCount() + 1);
            return;
        }
        job.setMessagesProcessed(job.getMessagesProcessed() + 1);

        EmailMessage email = emailRepo.findByConnectionIdAndGmailMessageId(conn.getId(), msgId)
                .orElseGet(() -> new EmailMessage(UUID.randomUUID().toString(), conn.getId(), msgId, "PENDING"));
        email.setSyncJobId(job.getId());
        email.setGmailThreadId(data.threadId());
        email.setHistoryId(data.historyId());
        email.setSubject(truncate(data.subject(), 480));
        email.setSenderAddress(truncate(data.from(), 250));
        email.setReceivedAt(data.internalDate());

        String cleanBody = billParser.sanitizeEmailText(
                data.subject(), data.from(), data.snippet(), data.body());
        AnalyzedEmail analyzed = emailEngine.analyze(
                data.from(), data.subject(), cleanBody, data.internalDate());

        email.setSenderDomain(analyzed.senderDomain());
        email.setNotificationType(analyzed.notificationType().name());
        email.setFlowDirection(analyzed.flowDirection().name());
        email.setEconomicClass(analyzed.economicClass().name());
        email.setConfidenceTier(analyzed.confidenceTier());
        email.setConfidenceScore(analyzed.confidenceScore());
        email.setExtractedAmount(analyzed.amount());
        email.setCurrency(analyzed.currency());
        email.setEvidenceJson(analyzed.evidenceJson());

        FinancialSourceDocument doc = persistAndIndexDoc(
                conn.getId(), msgId, data.subject(), data.from(), cleanBody, data.internalDate());
        maybeDiscoverBill(data.subject(), cleanBody);

        if ("IGNORED".equals(analyzed.confidenceTier()) || "LOW".equals(analyzed.confidenceTier())
                || analyzed.amount() == null) {
            email.setProcessingStatus("IGNORED");
            email.setLinkedTransactionId(null);
            emailRepo.save(email);
            job.setSkippedCount(job.getSkippedCount() + 1);
        } else {
            job.setFinancialEmailsDetected(job.getFinancialEmailsDetected() + 1);
            emailRepo.save(email);
            persistEmailTransaction(conn, email, analyzed, doc, cleanBody, job);
        }

        for (GmailAttachmentRef attRef : data.attachmentRefs()) {
            job.setAttachmentsDetected(job.getAttachmentsDetected() + 1);
            byte[] bytes = gmailSync.fetchAttachmentBytes(accessToken, msgId, attRef);
            var out = attachmentService.ingestAttachment(conn, email, attRef, bytes);
            if (out.imported()) {
                job.setAttachmentsImported(job.getAttachmentsImported() + 1);
                job.setTransactionsCreated(job.getTransactionsCreated() + out.transactionsCreated());
            }
        }
    }

    private void persistEmailTransaction(
            MailboxConnection conn,
            EmailMessage email,
            AnalyzedEmail a,
            FinancialSourceDocument doc,
            String cleanBody,
            GmailSyncJob job) {
        String legacyType = a.economicClass().toLegacyType();
        BigDecimal conf = "MEDIUM".equals(a.confidenceTier())
                ? a.confidenceScore().min(BigDecimal.valueOf(0.80))
                : a.confidenceScore();
        ParsedTransactionCandidate candidate = new ParsedTransactionCandidate(
                a.txDate(), a.datePrecision(), a.amount(), a.currency(),
                legacyType, a.notificationType().name(), a.merchant(),
                a.paymentMethod(), a.referenceId(), a.accountHint(), a.institution(),
                a.accountType(), conf, cleanBody, "Gmail " + a.notificationType().name());

        String txHash = TransactionIngestionWriter.sha256(
                "GMAIL_MSG|" + conn.getId() + "|" + email.getGmailMessageId());
        CanonicalProvenance prov = new CanonicalProvenance(
                a.flowDirection(), a.economicClass(), "GMAIL_ALERT",
                email.getId(), email.getGmailMessageId(), email.getGmailThreadId(),
                null, null, cleanBody.length() > 280 ? cleanBody.substring(0, 280) : cleanBody,
                a.amount().toPlainString(), "gmail-sync-2.0.0",
                FinancialEmailIntelligenceEngine.CLASSIFICATION_VERSION, a.evidenceJson());

        var wr = writer.persistCanonicalCandidate(
                "GMAIL_SYNC:GMAIL", candidate, null, doc.getId(), txHash, a.txDate(), false, prov);
        if ("DUPLICATE".equals(wr.outcome())) {
            email.setProcessingStatus("DUPLICATE");
            email.setLinkedTransactionId(wr.transactionId());
            job.setDuplicateCount(job.getDuplicateCount() + 1);
        } else if ("CONFIRMED".equals(wr.outcome()) || "REVIEW".equals(wr.outcome())) {
            email.setProcessingStatus("REVIEW".equals(wr.outcome()) ? "NEEDS_REVIEW" : "PROCESSED");
            email.setLinkedTransactionId(wr.transactionId());
            job.setTransactionsCreated(job.getTransactionsCreated() + 1);
        } else {
            email.setProcessingStatus("FAILED");
            job.setFailedCount(job.getFailedCount() + 1);
        }
        email.setErrorCode(null);
        email.setErrorMessage(null);
        emailRepo.save(email);
    }

    private FinancialSourceDocument persistAndIndexDoc(
            String connId, String msgId, String subject, String from, String cleanBody, LocalDateTime date) {
        return docRepo.findBySourceProviderAndProviderMessageId("GMAIL", msgId).orElseGet(() -> {
            String metaJson = buildMetaJson(subject, from);
            String period = date != null ? date.toLocalDate().toString().substring(0, 7) : "CURRENT";
            FinancialSourceDocument d = new FinancialSourceDocument(
                    UUID.randomUUID().toString(), "GMAIL", msgId, "EMAIL_ALERT", period,
                    "PROCESSED", metaJson, null);
            d.setConnectionId(connId);
            d.setExtractedText(cleanBody);
            d.setContentHash(TransactionIngestionWriter.sha256(cleanBody));
            d.setDocDate(date);
            FinancialSourceDocument saved = docRepo.save(d);
            indexingService.indexDocument(saved.getId(), cleanBody, date, null, metaJson);
            return saved;
        });
    }

    private void maybeDiscoverBill(String subject, String cleanBody) {
        billParser.extractBillHint(subject, cleanBody).ifPresent(hint -> {
            try {
                boolean dup = billService.listAll().stream().anyMatch(b ->
                        b.name().equalsIgnoreCase(hint.name()) && hint.dueDate().equals(b.nextDueDate()));
                if (!dup) {
                    billService.create(new BillService.CreateBillRequest(
                            hint.name(), hint.merchantPattern(), hint.amount(), false, "MONTHLY",
                            hint.dueDate().getDayOfMonth(), hint.dueDate(), "N02", null, false, 3,
                            "Auto-discovered from Gmail"));
                }
            } catch (Exception e) {
                log.debug("Bill auto-discovery skipped: {}", e.getMessage());
            }
        });
    }

    private String buildMetaJson(String subject, String from) {
        try {
            return objectMapper.writeValueAsString(Map.of(
                    "subject", subject != null ? subject : "",
                    "from", from != null ? from : ""));
        } catch (Exception e) {
            return "{}";
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() > max ? s.substring(0, max) : s;
    }
}
