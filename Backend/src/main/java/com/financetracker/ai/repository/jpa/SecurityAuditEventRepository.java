package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.SecurityAuditEvent;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SecurityAuditEventRepository extends JpaRepository<SecurityAuditEvent, String> {
    List<SecurityAuditEvent> findTop50ByOrderByCreatedAtDesc();
}
