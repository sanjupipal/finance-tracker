package com.financetracker.ai.service;

import com.financetracker.ai.domain.entity.EmailAttachment;
import com.financetracker.ai.domain.entity.EmailMessage;
import com.financetracker.ai.domain.entity.GmailSyncJob;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.repository.jpa.EmailAttachmentRepository;
import com.financetracker.ai.repository.jpa.EmailMessageRepository;
import com.financetracker.ai.repository.jpa.GmailSyncJobRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import com.financetracker.ai.service.GmailApiTransport.StaleHistoryException;
import com.financetracker.ai.service.GmailApiTransport.UnauthorizedGmailException;
import com.financetracker.ai.service.GmailSyncService.FullListResult;
import com.financetracker.ai.service.GmailSyncService.HistorySyncResult;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Coordinates durable full & historyId incremental Gmail synchronization, chunked checkpoints,
 * HTTP 404 stale cursor recovery, token refresh, pause/resume, and targeted failure retries.
 */
@Slf4j
@Service
public class GmailSyncCoordinator {

    private final MailboxConnectionRepository connRepo;
    private final GmailSyncJobRepository jobRepo;
    private final EmailMessageRepository emailRepo;
    private final EmailAttachmentRepository attRepo;
    private final GmailSyncService gmailSync;
    private final GmailMessageProcessor messageProcessor;
    private final SecurityAuditService audit;

    public GmailSyncCoordinator(
            MailboxConnectionRepository connRepo,
            GmailSyncJobRepository jobRepo,
            EmailMessageRepository emailRepo,
            EmailAttachmentRepository attRepo,
            GmailSyncService gmailSync,
            GmailMessageProcessor messageProcessor,
            SecurityAuditService audit) {
        this.connRepo = connRepo;
        this.jobRepo = jobRepo;
        this.emailRepo = emailRepo;
        this.attRepo = attRepo;
        this.gmailSync = gmailSync;
        this.messageProcessor = messageProcessor;
        this.audit = audit;
    }

    public Map<String, Object> runSync(
            MailboxConnection conn, String query, String clientId, String clientSecret, boolean forceFull) {
        if (conn.isSyncPaused()) {
            return Map.of("status", "PAUSED", "fetched", 0, "imported", 0,
                    "message", "Sync is paused. Resume sync to fetch new messages.");
        }
        String accessToken = resolveToken(conn, clientId, clientSecret);
        if (accessToken == null || accessToken.isBlank()) {
            markAuthExpired(conn, "OAuth credentials expired. Reconnect Gmail.");
            throw new IllegalStateException("Gmail credentials expired. Please reconnect Gmail.");
        }

        boolean canIncremental = !forceFull && conn.getHistoryId() != null && !conn.getHistoryId().isBlank();
        GmailSyncJob job = new GmailSyncJob(
                UUID.randomUUID().toString(), conn.getId(), conn.getPersonId(),
                conn.getProviderAccountId(), canIncremental ? "INCREMENTAL" : "FULL");
        job.setStartHistoryId(conn.getHistoryId());
        jobRepo.save(job);

        List<String> targetIds;
        String nextHistoryId = conn.getHistoryId();
        try {
            if (canIncremental) {
                try {
                    HistorySyncResult hist = gmailSync.listHistoryChanges(accessToken, conn.getHistoryId());
                    targetIds = new ArrayList<>(hist.addedMessageIds());
                    job.setPagesFetched(hist.pagesFetched());
                    nextHistoryId = hist.latestHistoryId();
                    markDeletedMessages(conn.getId(), hist.deletedMessageIds());
                } catch (StaleHistoryException stale) {
                    log.info("Gmail historyId stale for connection {}, falling back to full sync", conn.getId());
                    job.setSyncType("STALE_RECOVERY");
                    FullListResult full = gmailSync.listAllMessages(accessToken, query);
                    targetIds = full.messageIds();
                    job.setPagesFetched(full.pagesFetched());
                    nextHistoryId = full.baselineHistoryId();
                }
            } else {
                FullListResult full = gmailSync.listAllMessages(accessToken, query);
                targetIds = full.messageIds();
                job.setPagesFetched(full.pagesFetched());
                nextHistoryId = full.baselineHistoryId();
            }

            job.setMessagesDiscovered(targetIds.size());
            jobRepo.save(job);

            processBatches(conn, accessToken, targetIds, job, clientId, clientSecret);

            conn.setHistoryId(nextHistoryId);
            conn.setLastSyncTime(LocalDateTime.now());
            conn.setLastCheckpointAt(LocalDateTime.now());
            conn.setTotalSyncedMessages(conn.getTotalSyncedMessages() + job.getMessagesProcessed());
            conn.setStatus("CONNECTED");
            conn.setLastErrorCode(null);
            conn.setLastErrorMessage(null);
            connRepo.save(conn);

            job.setEndHistoryId(nextHistoryId);
            job.setFinishedAt(LocalDateTime.now());
            job.setStatus(job.getFailedCount() > 0 && job.getMessagesProcessed() == 0 ? "FAILED"
                    : (job.getFailedCount() > 0 ? "PARTIAL_FAILED" : "COMPLETED"));
            jobRepo.save(job);
            audit.record("GMAIL_SYNC_" + job.getSyncType(), conn.getPersonId(), "MAILBOX_CONNECTION",
                    conn.getId(), "SUCCESS", "processed=" + job.getMessagesProcessed()
                            + ", created=" + job.getTransactionsCreated() + ", failed=" + job.getFailedCount());
            return toSummaryMap(job, conn);
        } catch (UnauthorizedGmailException unauth) {
            markAuthExpired(conn, "Gmail OAuth token rejected. Please reconnect Gmail.");
            job.setStatus("FAILED");
            job.setFinishedAt(LocalDateTime.now());
            job.setErrorSummary("OAuth token rejected (401).");
            jobRepo.save(job);
            throw new IllegalStateException("Gmail OAuth expired. Please reconnect Gmail.");
        } catch (Exception ex) {
            log.warn("Gmail sync error for conn {}: {}", conn.getId(), ex.getMessage());
            job.setStatus("FAILED");
            job.setFinishedAt(LocalDateTime.now());
            job.setErrorSummary(ex.getMessage());
            jobRepo.save(job);
            throw ex;
        }
    }

    public Map<String, Object> retryFailed(
            MailboxConnection conn, String clientId, String clientSecret) {
        String accessToken = resolveToken(conn, clientId, clientSecret);
        if (accessToken == null || accessToken.isBlank()) {
            throw new IllegalStateException("Gmail credentials expired. Please reconnect Gmail.");
        }
        List<EmailMessage> failedMsgs = emailRepo.findByConnectionIdAndProcessingStatus(conn.getId(), "FAILED");
        List<EmailAttachment> blockedAtts = attRepo.findByConnectionIdAndStatusIn(
                conn.getId(), List.of("PASSWORD_REQUIRED", "PASSWORD_FAILED", "FAILED"));

        Set<String> msgIds = new java.util.LinkedHashSet<>();
        for (EmailMessage m : failedMsgs) msgIds.add(m.getGmailMessageId());
        for (EmailAttachment a : blockedAtts) msgIds.add(a.getGmailMessageId());

        GmailSyncJob job = new GmailSyncJob(
                UUID.randomUUID().toString(), conn.getId(), conn.getPersonId(),
                conn.getProviderAccountId(), "RETRY_FAILED");
        job.setMessagesDiscovered(msgIds.size());
        jobRepo.save(job);

        processBatches(conn, accessToken, new ArrayList<>(msgIds), job, clientId, clientSecret);
        job.setFinishedAt(LocalDateTime.now());
        job.setStatus(job.getFailedCount() > 0 ? "PARTIAL_FAILED" : "COMPLETED");
        jobRepo.save(job);
        return toSummaryMap(job, conn);
    }

    private void processBatches(
            MailboxConnection conn,
            String initialToken,
            List<String> targetIds,
            GmailSyncJob job,
            String clientId,
            String clientSecret) {
        String token = initialToken;
        int batchLimit = GmailSyncService.SAFE_BATCH_SIZE;
        for (int i = 0; i < targetIds.size(); i++) {
            String msgId = targetIds.get(i);
            try {
                messageProcessor.process(conn, token, msgId, job);
            } catch (UnauthorizedGmailException unauth) {
                String refreshed = tryRefresh(conn, clientId, clientSecret);
                if (refreshed == null) throw unauth;
                token = refreshed;
                messageProcessor.process(conn, token, msgId, job);
            } catch (Exception msgErr) {
                log.warn("Message {} failed during sync: {}", msgId, msgErr.getMessage());
                recordFailedMessage(conn.getId(), job.getId(), msgId, msgErr.getMessage());
                job.setFailedCount(job.getFailedCount() + 1);
            }
            if ((i + 1) % batchLimit == 0 || i + 1 == targetIds.size()) {
                conn.setSyncCheckpoint(msgId);
                conn.setLastCheckpointAt(LocalDateTime.now());
                connRepo.save(conn);
                jobRepo.save(job);
            }
        }
    }

    public List<GmailSyncJob> listJobs(String connId) {
        return jobRepo.findTop15ByConnectionIdOrderByStartedAtDesc(connId);
    }

    public List<EmailMessage> listEmails(String connId) {
        return emailRepo.findTop50ByConnectionIdOrderByReceivedAtDesc(connId);
    }

    public List<EmailAttachment> listAttachments(String connId) {
        return attRepo.findByConnectionIdOrderByCreatedAtDesc(connId);
    }

    private void markDeletedMessages(String connId, Set<String> deletedIds) {
        if (deletedIds == null || deletedIds.isEmpty()) return;
        for (String id : deletedIds) {
            emailRepo.findByConnectionIdAndGmailMessageId(connId, id).ifPresent(e -> {
                e.setProcessingStatus("DELETED");
                emailRepo.save(e);
            });
        }
    }

    private void recordFailedMessage(String connId, String jobId, String msgId, String msg) {
        EmailMessage email = emailRepo.findByConnectionIdAndGmailMessageId(connId, msgId)
                .orElseGet(() -> new EmailMessage(UUID.randomUUID().toString(), connId, msgId, "FAILED"));
        email.setSyncJobId(jobId);
        email.setProcessingStatus("FAILED");
        email.setErrorCode("SYNC_MSG_ERROR");
        email.setErrorMessage(msg != null && msg.length() > 400 ? msg.substring(0, 400) : msg);
        email.setRetryCount(email.getRetryCount() + 1);
        emailRepo.save(email);
    }

    private void markAuthExpired(MailboxConnection conn, String msg) {
        conn.setStatus("NEEDS_REAUTH");
        conn.setLastErrorCode("AUTH_EXPIRED");
        conn.setLastErrorMessage(msg);
        connRepo.save(conn);
    }

    private String resolveToken(MailboxConnection conn, String clientId, String clientSecret) {
        String access = conn.getAccessToken();
        if (access != null && !access.isBlank()) return access;
        return tryRefresh(conn, clientId, clientSecret);
    }

    private String tryRefresh(MailboxConnection conn, String clientId, String clientSecret) {
        String refresh = conn.getRefreshToken();
        if (refresh == null || refresh.isBlank() || clientId == null || clientId.isBlank()) return null;
        String fresh = gmailSync.refreshAccessToken(refresh, clientId, clientSecret);
        if (fresh != null && !fresh.isBlank()) {
            conn.setAccessToken(fresh); // Encrypted by JPA EncryptedTokenConverter on flush
            connRepo.save(conn);
        }
        return fresh;
    }

    private static Map<String, Object> toSummaryMap(GmailSyncJob j, MailboxConnection c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", j.getId());
        m.put("syncType", j.getSyncType());
        m.put("status", c.getStatus());
        m.put("jobStatus", j.getStatus());
        m.put("pagesFetched", j.getPagesFetched());
        m.put("fetched", j.getMessagesProcessed());
        m.put("messagesDiscovered", j.getMessagesDiscovered());
        m.put("messagesProcessed", j.getMessagesProcessed());
        m.put("messagesSkipped", j.getSkippedCount());
        m.put("financialDetected", j.getFinancialEmailsDetected());
        m.put("attachmentsDetected", j.getAttachmentsDetected());
        m.put("attachmentsImported", j.getAttachmentsImported());
        m.put("statementsProcessed", j.getAttachmentsImported());
        m.put("imported", j.getTransactionsCreated());
        m.put("duplicates", j.getDuplicateCount());
        m.put("failed", j.getFailedCount());
        m.put("historyId", c.getHistoryId());
        return m;
    }
}
