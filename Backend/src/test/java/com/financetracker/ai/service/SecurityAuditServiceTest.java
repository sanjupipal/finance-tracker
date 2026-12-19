package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.financetracker.ai.domain.entity.SecurityAuditEvent;
import com.financetracker.ai.repository.jpa.SecurityAuditEventRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SecurityAuditServiceTest {

  @Mock private SecurityAuditEventRepository repo;
  @InjectMocks private SecurityAuditService service;

  @Test
  void recentEventsDelegatesToNewestFirstQueryUnchanged() {
    List<SecurityAuditEvent> events = List.of();
    when(repo.findTop50ByOrderByCreatedAtDesc()).thenReturn(events);

    assertThat(service.recentEvents()).isSameAs(events);
    verify(repo).findTop50ByOrderByCreatedAtDesc();
  }

  @Test
  void recordSwallowsPersistenceFailuresSoCallersAreNotBroken() {
    when(repo.save(any())).thenThrow(new IllegalStateException("db down"));

    service.record("LOGIN_FAILED", null, "USER", "u1", "FAILURE", "details");

    verify(repo).save(any());
    verify(repo, never()).findTop50ByOrderByCreatedAtDesc();
  }
}
