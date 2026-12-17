package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.MailboxConnection;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MailboxConnectionRepository extends JpaRepository<MailboxConnection, String> {
    List<MailboxConnection> findAllByProviderOrderByCreatedAtDesc(String provider);
    Optional<MailboxConnection> findByProviderAndProviderAccountId(String provider, String providerAccountId);
    long countByStatusIn(Collection<String> statuses);
}
