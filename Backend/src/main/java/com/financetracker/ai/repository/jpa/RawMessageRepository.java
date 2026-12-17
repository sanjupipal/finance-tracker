package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.RawMessage;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RawMessageRepository extends JpaRepository<RawMessage, String> {
    Optional<RawMessage> findByMessageHash(String messageHash);
}
