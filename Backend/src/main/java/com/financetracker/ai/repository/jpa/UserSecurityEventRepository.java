package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.UserSecurityEvent;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface UserSecurityEventRepository extends JpaRepository<UserSecurityEvent, String> {
    List<UserSecurityEvent> findByUserIdOrderByCreatedAtDesc(String userId, Pageable pageable);

    @Transactional
    @Modifying
    @Query("DELETE FROM UserSecurityEvent e WHERE e.userId = :userId AND e.createdAt < :cutoff")
    int deleteByUserIdOlderThan(@Param("userId") String userId, @Param("cutoff") LocalDateTime cutoff);
}
