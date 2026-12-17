package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.GmailSyncJob;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GmailSyncJobRepository extends JpaRepository<GmailSyncJob, String> {
    List<GmailSyncJob> findTop15ByConnectionIdOrderByStartedAtDesc(String connectionId);
    List<GmailSyncJob> findTop20ByOrderByStartedAtDesc();
    Optional<GmailSyncJob> findFirstByConnectionIdAndStatusOrderByStartedAtDesc(String connectionId, String status);
}
