package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.MailboxConnection;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MailboxConnectionRepository extends JpaRepository<MailboxConnection, String> {
    Optional<MailboxConnection> findByProvider(String provider);
}
