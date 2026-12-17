package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.repository.jpa.DuplicateCandidateRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Computes actionable inbox badge counts using indexed SQL COUNT queries. */
@Service
public class InboxService {

    public record InboxSummary(
            long needsReviewCount,
            long pendingDuplicatesCount,
            long totalActionable,
            long mailboxAttentionCount
    ) {}

    private final JpaTransactionRepository txRepo;
    private final DuplicateCandidateRepository dupRepo;
    private final MailboxConnectionRepository mailboxRepo;

    public InboxService(
            JpaTransactionRepository txRepo,
            DuplicateCandidateRepository dupRepo,
            MailboxConnectionRepository mailboxRepo) {
        this.txRepo = txRepo;
        this.dupRepo = dupRepo;
        this.mailboxRepo = mailboxRepo;
    }

    @Transactional(readOnly = true)
    public InboxSummary getSummary() {
        long needsReview = txRepo.countByStatusAndOwnerUserId("NEEDS_REVIEW", CurrentUser.requireUserId());
        long pendingDups = dupRepo.countByStatusForOwner("PENDING", CurrentUser.requireUserId());
        // Mailboxes are administrator-managed shared integrations, so only admins see their health.
        long mailboxAttention = CurrentUser.require().isAdmin()
                ? mailboxRepo.countByStatusIn(List.of("NEEDS_REAUTH", "SYNC_FAILED")) : 0L;
        return new InboxSummary(needsReview, pendingDups, needsReview + pendingDups, mailboxAttention);
    }
}
